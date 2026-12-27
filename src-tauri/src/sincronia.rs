//! Sincronização com o app do celular, direto pela rede local, sem passar pela internet. Desligada de fábrica.
//!
//! O PC só responde; quem procura, compara e junta os dois lados é o celular. Toda a conversa vai em TLS 1.3 com um
//! certificado criado aqui. Para parear, o PC mostra um código de uso único: os dois provam que o conhecem, e que veem o
//! mesmo certificado, sem nunca enviar o código. Depois disso o celular entra com uma chave só dele, e o PC guarda
//! apenas o resumo dela. O login do PicsArt não passa por aqui.
use crate::{
    banco, biblioteca as bib,
    comandos::{avisar_barra, falha, R},
    fabrica,
    geracao::{ler, mudar},
    tudo::{self, Tudo},
    App,
};
use base64::{prelude::BASE64_STANDARD, Engine};
use ring::{digest, hmac};
use rusqlite::{params, Connection};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    io::{Read, Write},
    net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream, UdpSocket},
    sync::{
        atomic::{AtomicBool, AtomicUsize, Ordering::SeqCst},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager, State};

// Nos testes, outra faixa: o app da pessoa pode estar aberto e ouvindo nesta.
const PORTA: u16 = if cfg!(test) { 47753 } else { 47653 };
/// O código diz qual destas portas o PC conseguiu.
const PORTAS: u16 = 16;
const VALE: Duration = Duration::from_secs(300);
const FALHAS: u8 = 5;
const LETRAS: &[u8; 32] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_CONVERSAS: usize = 4;
const MAX_APARELHOS: i64 = 10;
const PERGUNTA: &[u8] = b"MPS?";
const RESPOSTA: &[u8] = b"MPS!";

#[derive(Default)]
pub struct Sincronia {
    servidor: Mutex<Option<Servidor>>,
    convite: Mutex<Option<Convite>>,
    conversas: AtomicUsize,
}
struct Servidor {
    parar: Arc<AtomicBool>,
    porta: u16,
}
struct Convite {
    segredo: [u8; 8],
    ate: Instant,
    falhas: u8,
}

fn resumo(b: &[u8]) -> [u8; 32] {
    digest::digest(&digest::SHA256, b).as_ref().try_into().expect("SHA-256 tem 32 bytes")
}
fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}
fn sorteio<const N: usize>() -> R<[u8; N]> {
    let mut b = [0; N];
    getrandom::fill(&mut b).map_err(falha)?;
    Ok(b)
}
/// Reconhece uma conta sem mostrar o nome da pasta da sessão.
pub fn marca(perfil: &str) -> String {
    hex(&resumo(perfil.as_bytes())[..8])
}

// ---------- Código ----------
/// 100 bits em 20 letras sem O, 0, I e 1: endereço do PC (32), segredo (64) e porta (4).
fn codigo(ip: Ipv4Addr, segredo: &[u8; 8], porta: u16) -> String {
    let n = (u128::from(u32::from(ip)) << 68) | (u128::from(u64::from_be_bytes(*segredo)) << 4) | u128::from((porta - PORTA) % PORTAS);
    (0..20).rev().map(|i| LETRAS[(n >> (i * 5)) as usize & 31] as char).collect()
}

// ---------- Mensagens ----------
fn receber(c: &mut impl Read, max: u64) -> Option<Vec<u8>> {
    let mut t = [0; 4];
    c.read_exact(&mut t).ok()?;
    let n = u32::from_be_bytes(t) as u64;
    if n > max {
        return None;
    }
    // Cresce conforme chega: o tamanho anunciado não reserva memória sozinho.
    let mut b = vec![];
    (c.take(n).read_to_end(&mut b).ok()? as u64 == n).then_some(b)
}
fn enviar(c: &mut impl Write, v: &[u8]) -> Option<()> {
    c.write_all(&(v.len() as u32).to_be_bytes()).ok()?;
    c.write_all(v).ok()?;
    c.flush().ok()
}

#[derive(Deserialize)]
#[serde(tag = "tipo", rename_all = "lowercase")]
enum Pedido {
    Parear { nonce: String, nome: String },
    Provar { prova: String },
    Entrar { chave: String },
    Ler { revisao: Option<String> },
    Gravar { revisao: String, tudo: Box<Tudo> },
}
fn pedido(c: &mut impl Read, max: u64) -> Option<Pedido> {
    serde_json::from_slice(&receber(c, max)?).ok()
}

/// O que a sincronização precisa do app. Nos testes, um banco solto faz esse papel.
trait Dono: Clone + Send + Sync + 'static {
    fn banco(&self) -> &Mutex<Connection>;
    fn sincronia(&self) -> &Sincronia;
    /// Chegaram dados do celular. `preferencias` traz só as que mudaram.
    fn chegou(&self, preferencias: &BTreeMap<String, String>);
    /// A lista de aparelhos mudou ou, com `fase` (`andando`, `certa` ou `erro`), uma troca de dados com o aparelho `nome`.
    fn mudou(&self, fase: &str, nome: &str, recebeu: bool);
}
impl Dono for AppHandle {
    fn banco(&self) -> &Mutex<Connection> {
        &self.state::<App>().inner().banco
    }
    fn sincronia(&self) -> &Sincronia {
        &self.state::<App>().inner().sincronia
    }
    fn chegou(&self, preferencias: &BTreeMap<String, String>) {
        let _ = tudo::mostrar(self, self.state::<App>().inner(), preferencias);
    }
    fn mudou(&self, fase: &str, nome: &str, recebeu: bool) {
        if let Some(b) = self.get_webview("barra") {
            let _ = b.eval(format!("window.sincroniaMudou?.({})", json!({ "fase": fase, "nome": nome })));
        }
        // Só avisa por cima do site quando algo mudou aqui. O resto, o ícone da barra mostra.
        let ativa = self.state::<App>().tela.lock().unwrap().ativa;
        if let Some(w) = self.get_webview(&format!("conta-{ativa}")).filter(|_| recebeu) {
            let _ = w.eval(format!("window.__multiPicsart?.aviso('sincronizado','ok',{})", json!({ "nome": nome })));
        }
    }
}

// ---------- Conversa ----------
fn atender(dono: &impl Dono, tcp: TcpStream, tls: Arc<rustls::ServerConfig>, impressao: &[u8; 32]) -> Option<()> {
    tcp.set_read_timeout(Some(Duration::from_secs(10))).ok()?;
    tcp.set_write_timeout(Some(Duration::from_secs(20))).ok()?;
    let _ = tcp.set_nodelay(true);
    let mut c = rustls::StreamOwned::new(rustls::ServerConnection::new(tls).ok()?, tcp);
    // Antes de se identificar, só mensagens pequenas.
    let chave = match pedido(&mut c, 4096)? {
        Pedido::Parear { nonce, nome } => return parear(dono, &mut c, impressao, &nonce, &nome),
        Pedido::Entrar { chave } => resumo(&BASE64_STANDARD.decode(chave).ok()?),
        _ => return None,
    };
    let nome = dono.banco().lock().unwrap().query_row("UPDATE aparelhos SET visto_em=?2 WHERE chave=?1 RETURNING nome", params![chave, bib::agora()], |r| r.get::<_, String>(0));
    let Ok(nome) = nome else {
        return enviar(&mut c, br#"{"erro":"aparelho"}"#);
    };
    enviar(&mut c, br#"{"ok":true}"#)?;
    let (mut trocando, mut recebeu) = (false, false);
    let fim = conversar(dono, &mut c, &nome, &mut trocando, &mut recebeu);
    if trocando {
        dono.mudou(if fim.is_some() { "certa" } else { "erro" }, &nome, recebeu);
    }
    fim
}
/// Depois de identificado: lê e grava até o celular desligar. A consulta de rotina, sem nada novo, não aparece na tela.
fn conversar<S: Read + Write>(dono: &impl Dono, c: &mut S, nome: &str, trocando: &mut bool, recebeu: &mut bool) -> Option<()> {
    while let Some(p) = pedido(c, tudo::MAX_BYTES) {
        match p {
            Pedido::Ler { revisao } => {
                let atual = situacao(&dono.banco().lock().unwrap()).ok()?;
                let nova = hex(&resumo(&atual));
                let corpo = if revisao.as_ref() == Some(&nova) { b"null".to_vec() } else { atual };
                if corpo.len() > 4 && !std::mem::replace(trocando, true) {
                    dono.mudou("andando", nome, false);
                }
                enviar(c, &[format!(r#"{{"revisao":"{nova}","tudo":"#).as_bytes(), &corpo, b"}"].concat())?;
            }
            Pedido::Gravar { revisao, tudo } => {
                let r = receber_dados(dono, &revisao, *tudo);
                *recebeu |= r.is_ok();
                enviar(c, r.as_ref().map_or_else(|e| json!({ "erro": e }), |(v, _)| v.clone()).to_string().as_bytes())?;
                if let Ok((_, preferencias)) = r {
                    dono.chegou(&preferencias);
                }
            }
            _ => return None,
        }
    }
    Some(())
}
fn situacao(c: &Connection) -> rusqlite::Result<Vec<u8>> {
    Ok(serde_json::to_vec(&tudo::reunir(c, None, true)?).expect("os dados do banco viram JSON"))
}
/// Grava se nada mudou aqui desde que o celular leu. Se mudou, ele lê de novo e junta outra vez.
fn receber_dados(dono: &impl Dono, revisao: &str, dados: Tudo) -> R<(Value, BTreeMap<String, String>)> {
    let t = tudo::conferir(dados).ok_or("arquivo")?;
    let mut b = dono.banco().lock().unwrap();
    if hex(&resumo(&situacao(&b).map_err(falha)?)) != revisao {
        return Err("mudou");
    }
    let mudaram = tudo::diferentes(&b, &t.preferencias).map_err(falha)?;
    let novos = tudo::substituir(&mut b, &t).map_err(falha)?;
    for (k, v) in &mudaram {
        banco::definir(&b, k, v).map_err(falha)?;
    }
    if mudaram.contains_key("idioma") {
        fabrica::traduzir(&b).map_err(falha)?;
    }
    let nova = hex(&resumo(&situacao(&b).map_err(falha)?));
    // Também a marca de cada conta, inclusive das que acabaram de ser criadas.
    let marcas: BTreeMap<_, _> = banco::contas(&b).map_err(falha)?.iter().map(|c| (c.id, marca(&c.perfil))).collect();
    Ok((json!({ "revisao": nova, "novos": novos, "marcas": marcas }), mudaram))
}

/// Os dois lados provam que conhecem o código e que veem o mesmo certificado. Quem estiver no meio não passa.
fn parear<S: Read + Write>(dono: &impl Dono, c: &mut S, impressao: &[u8; 32], nonce_celular: &str, nome: &str) -> Option<()> {
    let nome = bib::limpar_nome(nome, 60).unwrap_or_else(|| "Android".into());
    let dele: [u8; 16] = BASE64_STANDARD.decode(nonce_celular).ok()?.try_into().ok()?;
    let meu = sorteio::<16>().ok()?;
    let Some(segredo) = convite(dono.sincronia()) else { return enviar(c, br#"{"erro":"codigo"}"#) };
    let chave = hmac::Key::new(hmac::HMAC_SHA256, &segredo);
    let texto = |quem: &[u8]| [quem, impressao, &dele, &meu].concat();
    let prova = hmac::sign(&chave, &texto(b"pc"));
    enviar(c, json!({ "nonce": BASE64_STANDARD.encode(meu), "prova": BASE64_STANDARD.encode(prova), "nome": nome_do_pc() }).to_string().as_bytes())?;
    let certa = match pedido(c, 4096) {
        Some(Pedido::Provar { prova }) => BASE64_STANDARD.decode(prova).is_ok_and(|p| hmac::verify(&chave, &texto(b"celular"), &p).is_ok()),
        _ => false,
    };
    {
        // O código serve uma vez. Cinco tentativas erradas também o encerram.
        let mut v = dono.sincronia().convite.lock().unwrap();
        let atual = v.as_mut().filter(|x| x.segredo == segredo);
        match atual {
            Some(_) if certa => *v = None,
            Some(x) => {
                x.falhas += 1;
                if x.falhas >= FALHAS {
                    *v = None;
                }
            }
            None => return enviar(c, br#"{"erro":"codigo"}"#),
        }
    }
    if !certa {
        dono.mudou("", "", false);
        return enviar(c, br#"{"erro":"codigo"}"#);
    }
    let nova = sorteio::<32>().ok()?;
    {
        let b = dono.banco().lock().unwrap();
        b.execute("INSERT INTO aparelhos (nome, chave, criado_em) VALUES (?1,?2,?3)", params![nome, resumo(&nova), bib::agora()]).ok()?;
        b.execute("DELETE FROM aparelhos WHERE id NOT IN (SELECT id FROM aparelhos ORDER BY coalesce(visto_em, criado_em) DESC LIMIT ?1)", [MAX_APARELHOS]).ok()?;
    }
    dono.mudou("", "", false);
    enviar(c, json!({ "chave": BASE64_STANDARD.encode(nova) }).to_string().as_bytes())
}
fn convite(s: &Sincronia) -> Option<[u8; 8]> {
    let mut v = s.convite.lock().unwrap();
    if v.as_ref().is_some_and(|x| x.ate <= Instant::now()) {
        *v = None;
    }
    v.as_ref().map(|x| x.segredo)
}
fn nome_do_pc() -> String {
    let nome = std::env::var("COMPUTERNAME").or_else(|_| std::fs::read_to_string("/etc/hostname")).unwrap_or_default();
    bib::limpar_nome(&nome, 60).unwrap_or_else(|| "PC".into())
}

// ---------- Rede ----------
/// Só conversa com quem está na mesma rede.
fn da_rede(ip: IpAddr) -> bool {
    match ip.to_canonical() {
        IpAddr::V4(v) => v.is_private() || v.is_loopback() || v.is_link_local(),
        IpAddr::V6(_) => false,
    }
}
/// Endereço deste PC na rede em uso. Escolher a rota não envia nada: 192.0.2.1 é um endereço reservado para exemplos.
/// Nos testes, só esta máquina alcança o app, e o Windows não pergunta do firewall.
const ONDE: Ipv4Addr = if cfg!(test) || option_env!("MP_TESTE").is_some() { Ipv4Addr::LOCALHOST } else { Ipv4Addr::UNSPECIFIED };

fn meu_ip() -> Option<Ipv4Addr> {
    if ONDE.is_loopback() {
        return Some(ONDE);
    }
    let s = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).ok()?;
    s.connect((Ipv4Addr::new(192, 0, 2, 1), 9)).ok()?;
    match s.local_addr().ok()? {
        SocketAddr::V4(a) if da_rede(IpAddr::V4(*a.ip())) && !a.ip().is_loopback() => Some(*a.ip()),
        _ => None,
    }
}

/// Certificado e chave deste PC, criados no primeiro uso.
fn certificado(c: &Connection) -> R<(Vec<u8>, Vec<u8>)> {
    if let Some(v) = banco::preferencia(c, "sincroniaCertificado").map_err(falha)? {
        let partes: Vec<_> = v.split(' ').filter_map(|p| BASE64_STANDARD.decode(p).ok()).collect();
        if let Ok([a, b]) = <[Vec<u8>; 2]>::try_from(partes) {
            return Ok((a, b));
        }
    }
    // P-256: é o que o Android 10 entende.
    let chave = rcgen::KeyPair::generate_for(&rcgen::PKCS_ECDSA_P256_SHA256).map_err(falha)?;
    let cert = rcgen::CertificateParams::new(["multi-picsart".to_string()]).and_then(|p| p.self_signed(&chave)).map_err(falha)?;
    let (a, b) = (cert.der().to_vec(), chave.serialize_der());
    banco::definir(c, "sincroniaCertificado", &format!("{} {}", BASE64_STANDARD.encode(&a), BASE64_STANDARD.encode(&b))).map_err(falha)?;
    Ok((a, b))
}

/// O provedor `ring` já vem com o app e compila em todos os sistemas. O aviso é por ele não ter troca de chaves
/// pós-quântica, que o Android também não oferece aqui.
#[allow(deprecated)]
fn cifras() -> Arc<rustls::crypto::CryptoProvider> {
    Arc::new(rustls::crypto::ring::default_provider())
}

fn ligar(dono: &impl Dono) -> R<u16> {
    let mut lugar = dono.sincronia().servidor.lock().unwrap();
    if let Some(s) = lugar.as_ref() {
        return Ok(s.porta);
    }
    let (cert, chave) = certificado(&dono.banco().lock().unwrap())?;
    let impressao = resumo(&cert);
    let tls = rustls::ServerConfig::builder_with_provider(cifras())
        .with_protocol_versions(&[&rustls::version::TLS13])
        .map_err(falha)?
        .with_no_client_auth()
        .with_single_cert(vec![cert.into()], rustls::pki_types::PrivatePkcs8KeyDer::from(chave).into())
        .map_err(falha)?;
    let tls = Arc::new(tls);
    let tcp = (PORTA..PORTA + PORTAS).find_map(|p| TcpListener::bind((ONDE, p)).ok()).ok_or("porta")?;
    let porta = tcp.local_addr().map_err(falha)?.port();
    let parar = Arc::new(AtomicBool::new(false));
    let (d, p) = (dono.clone(), parar.clone());
    std::thread::spawn(move || {
        for c in tcp.incoming() {
            if p.load(SeqCst) {
                return;
            }
            let Ok(c) = c else {
                std::thread::sleep(Duration::from_millis(200));
                continue;
            };
            if !c.peer_addr().is_ok_and(|a| da_rede(a.ip())) || d.sincronia().conversas.load(SeqCst) >= MAX_CONVERSAS {
                continue;
            }
            d.sincronia().conversas.fetch_add(1, SeqCst);
            let (d, tls) = (d.clone(), tls.clone());
            std::thread::spawn(move || {
                let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| atender(&d, c, tls, &impressao)));
                d.sincronia().conversas.fetch_sub(1, SeqCst);
            });
        }
    });
    if let Ok(udp) = UdpSocket::bind((ONDE, PORTA)) {
        let (d, p) = (dono.clone(), parar.clone());
        let _ = udp.set_read_timeout(Some(Duration::from_secs(1)));
        std::thread::spawn(move || {
            let mut b = [0; 128];
            while !p.load(SeqCst) {
                let Ok((n, de)) = udp.recv_from(&mut b) else { continue };
                if let Some(r) = da_rede(de.ip()).then(|| responder(&d, &b[..n], porta)).flatten() {
                    let _ = udp.send_to(&r, de);
                }
            }
        });
    }
    *lugar = Some(Servidor { parar, porta });
    Ok(porta)
}
fn desligar(s: &Sincronia) {
    *s.convite.lock().unwrap() = None;
    if let Some(v) = s.servidor.lock().unwrap().take() {
        v.parar.store(true, SeqCst);
        // Acorda quem espera uma conexão, para a porta fechar já.
        let _ = TcpStream::connect_timeout(&(Ipv4Addr::LOCALHOST, v.porta).into(), Duration::from_millis(300));
    }
}

/// "Qual destes endereços é o meu PC?" Só responde a quem tem o código ou a chave, e a pergunta muda a cada vez:
/// quem escuta a rede não descobre quem é quem.
fn responder(dono: &impl Dono, b: &[u8], porta: u16) -> Option<Vec<u8>> {
    let (nonce, prova) = b.strip_prefix(PERGUNTA)?.split_at_checked(16)?;
    let mut chaves: Vec<Vec<u8>> = {
        let c = dono.banco().lock().unwrap();
        let mut q = c.prepare_cached("SELECT chave FROM aparelhos").ok()?;
        let r = q.query_map([], |r| r.get(0)).ok()?.flatten().collect();
        r
    };
    chaves.extend(convite(dono.sincronia()).map(|s| s.to_vec()));
    let chave = chaves.iter().map(|k| hmac::Key::new(hmac::HMAC_SHA256, k)).find(|k| hmac::verify(k, nonce, prova).is_ok())?;
    let porta = porta.to_be_bytes();
    let minha = hmac::sign(&chave, &[RESPOSTA, nonce, &porta].concat());
    Some([RESPOSTA, &porta, minha.as_ref()].concat())
}

// ---------- Tela ----------
pub fn iniciar(app: &AppHandle) {
    if app.state::<App>().preferencia("sincronia") == "sim" {
        let _ = ligar(app);
    }
}

#[tauri::command]
pub fn sincronia_ver(s: State<App>) -> R<Value> {
    let aparelhos = ler(&s, |c| {
        c.prepare_cached("SELECT id, nome, visto_em FROM aparelhos ORDER BY coalesce(visto_em, criado_em) DESC")?
            .query_map([], |r| Ok(json!({ "id": r.get::<_, i64>(0)?, "nome": r.get::<_, String>(1)?, "visto_em": r.get::<_, Option<i64>>(2)? })))?
            .collect::<rusqlite::Result<Vec<_>>>()
    })?;
    let ligada = s.sincronia.servidor.lock().unwrap().is_some();
    Ok(json!({ "ligada": ligada, "querida": s.preferencia("sincronia") == "sim", "aparelhos": aparelhos, "convite": convite(&s.sincronia).is_some(), "nome": nome_do_pc() }))
}

/// No primeiro uso o Windows pergunta se o app pode receber conexões. A tela explica antes.
#[tauri::command]
pub async fn sincronia_ligar(app: AppHandle, ligada: bool) -> R<()> {
    let s = app.state::<App>();
    if ligada {
        ligar(&app)?;
    } else {
        desligar(&s.sincronia);
    }
    ler(&s, |c| banco::definir(c, "sincronia", if ligada { "sim" } else { "nao" }))
}

/// Código novo, para ler com a câmera ou digitar. O anterior deixa de valer.
#[tauri::command]
pub async fn sincronia_convidar(app: AppHandle) -> R<Value> {
    let s = app.state::<App>();
    let porta = ligar(&app)?;
    let ip = meu_ip().ok_or("rede")?;
    let segredo = sorteio::<8>()?;
    *s.sincronia.convite.lock().unwrap() = Some(Convite { segredo, ate: Instant::now() + VALE, falhas: 0 });
    let codigo = codigo(ip, &segredo, porta);
    let qr = qrcodegen::QrCode::encode_text(&format!("MULTIPICSART:{codigo}"), qrcodegen::QrCodeEcc::Medium).map_err(falha)?;
    let n = qr.size();
    let mut desenho = String::new();
    for y in 0..n {
        for x in (0..n).filter(|x| qr.get_module(*x, y)) {
            desenho += &format!("M{x} {y}h1v1h-1z");
        }
    }
    Ok(json!({ "codigo": codigo, "lado": n, "desenho": desenho, "segundos": VALE.as_secs() }))
}

#[tauri::command]
pub fn sincronia_cancelar(s: State<App>) {
    *s.sincronia.convite.lock().unwrap() = None;
}

/// O celular deixa de entrar. Os dados que já estão nele ficam lá.
#[tauri::command]
pub fn sincronia_esquecer(app: AppHandle, s: State<App>, id: i64) -> R<()> {
    mudar(&s, |c| c.execute("DELETE FROM aparelhos WHERE id=?1", [id]))?;
    avisar_barra(&app);
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;
    use rustls::{client::danger, pki_types as pki, DigitallySignedStruct, SignatureScheme};

    #[derive(Clone)]
    struct Falso(Arc<(Mutex<Connection>, Sincronia, Mutex<Vec<String>>)>);
    impl Dono for Falso {
        fn banco(&self) -> &Mutex<Connection> {
            &self.0 .0
        }
        fn sincronia(&self) -> &Sincronia {
            &self.0 .1
        }
        fn chegou(&self, p: &BTreeMap<String, String>) {
            self.0 .2.lock().unwrap().extend(p.keys().cloned());
        }
        fn mudou(&self, fase: &str, nome: &str, recebeu: bool) {
            self.0 .2.lock().unwrap().push(format!("{fase}:{nome}:{recebeu}"));
        }
    }
    fn novo() -> Falso {
        let mut c = banco::abrir(std::path::Path::new(":memory:")).unwrap();
        banco::adicionar(&mut c, "a").unwrap();
        Falso(Arc::new((Mutex::new(c), Default::default(), Default::default())))
    }

    /// Celular de mentira: aceita qualquer certificado, como o de verdade ao parear.
    #[derive(Debug)]
    struct Qualquer;
    impl danger::ServerCertVerifier for Qualquer {
        fn verify_server_cert(&self, _: &pki::CertificateDer, _: &[pki::CertificateDer], _: &pki::ServerName, _: &[u8], _: pki::UnixTime) -> Result<danger::ServerCertVerified, rustls::Error> {
            Ok(danger::ServerCertVerified::assertion())
        }
        fn verify_tls12_signature(&self, _: &[u8], _: &pki::CertificateDer, _: &DigitallySignedStruct) -> Result<danger::HandshakeSignatureValid, rustls::Error> {
            unreachable!("só TLS 1.3")
        }
        fn verify_tls13_signature(&self, _: &[u8], _: &pki::CertificateDer, _: &DigitallySignedStruct) -> Result<danger::HandshakeSignatureValid, rustls::Error> {
            Ok(danger::HandshakeSignatureValid::assertion())
        }
        fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
            vec![SignatureScheme::ECDSA_NISTP256_SHA256]
        }
    }
    struct Celular(rustls::StreamOwned<rustls::ClientConnection, TcpStream>);
    impl Celular {
        fn novo(porta: u16) -> Self {
            let cfg = rustls::ClientConfig::builder_with_provider(cifras())
                .with_protocol_versions(&[&rustls::version::TLS13])
                .unwrap()
                .dangerous()
                .with_custom_certificate_verifier(Arc::new(Qualquer))
                .with_no_client_auth();
            let c = rustls::ClientConnection::new(Arc::new(cfg), "multi-picsart".try_into().unwrap()).unwrap();
            Celular(rustls::StreamOwned::new(c, TcpStream::connect((Ipv4Addr::LOCALHOST, porta)).unwrap()))
        }
        fn diz(&mut self, v: Value) -> Value {
            self.0.write_all(&[]).unwrap();
            while self.0.conn.is_handshaking() {
                self.0.conn.complete_io(&mut self.0.sock).unwrap();
            }
            enviar(&mut self.0, v.to_string().as_bytes()).unwrap();
            receber(&mut self.0, tudo::MAX_BYTES).map_or(Value::Null, |b| serde_json::from_slice(&b).unwrap())
        }
        fn parear(&mut self, segredo: &[u8; 8]) -> Value {
            let (k, nonce) = (hmac::Key::new(hmac::HMAC_SHA256, segredo), [7u8; 16]);
            let r = self.diz(json!({ "tipo": "parear", "nonce": BASE64_STANDARD.encode(nonce), "nome": "Meu celular" }));
            let Some(n) = r["nonce"].as_str().map(|n| BASE64_STANDARD.decode(n).unwrap()) else { return r };
            let f = resumo(&self.0.conn.peer_certificates().unwrap()[0]);
            let texto = |quem: &[u8]| [quem, &f, &nonce, &n].concat();
            // Só confia no PC que prova conhecer o código.
            let certo = hmac::verify(&k, &texto(b"pc"), &BASE64_STANDARD.decode(r["prova"].as_str().unwrap()).unwrap()).is_ok();
            let r = self.diz(json!({ "tipo": "provar", "prova": BASE64_STANDARD.encode(hmac::sign(&k, &texto(b"celular"))) }));
            assert_eq!(certo, r["chave"].is_string());
            r
        }
    }
    fn convidar(d: &Falso, vale: Duration) -> [u8; 8] {
        let s = sorteio().unwrap();
        *d.0 .1.convite.lock().unwrap() = Some(Convite { segredo: s, ate: Instant::now() + vale, falhas: 0 });
        s
    }

    #[test]
    fn pareia_entra_le_e_grava() {
        let d = novo();
        let porta = ligar(&d).unwrap();
        assert_eq!(ligar(&d).unwrap(), porta);
        let segredo = convidar(&d, VALE);
        let chave = Celular::novo(porta).parear(&segredo)["chave"].clone();
        // O código só serve uma vez, e a chave nunca fica guardada no PC.
        assert_eq!(Celular::novo(porta).parear(&segredo)["erro"], "codigo");
        let guardada: Vec<u8> = d.banco().lock().unwrap().query_row("SELECT chave FROM aparelhos", [], |r| r.get(0)).unwrap();
        let bruta = BASE64_STANDARD.decode(chave.as_str().unwrap()).unwrap();
        assert_ne!(guardada, bruta);

        let mut c = Celular::novo(porta);
        assert_eq!(c.diz(json!({ "tipo": "entrar", "chave": chave }))["ok"], true);
        let v = c.diz(json!({ "tipo": "ler", "revisao": null }));
        assert_eq!(v["tudo"]["contas"][0]["perfis"].as_array().unwrap().len(), 4);
        assert!(!v.to_string().contains("ertificado"));
        assert_eq!(c.diz(json!({ "tipo": "ler", "revisao": v["revisao"] }))["tudo"], Value::Null);
        let mut t = v["tudo"].clone();
        t["contas"][0]["prompts"].as_array_mut().unwrap().push(json!({ "id": -1, "titulo": "Do celular", "texto": "um gato" }));
        t["preferencias"] = json!({ "tema": "escuro" });
        let r = c.diz(json!({ "tipo": "gravar", "revisao": v["revisao"], "tudo": t }));
        let id = r["novos"]["-1"].as_i64().unwrap();
        assert_eq!(c.diz(json!({ "tipo": "ler", "revisao": r["revisao"] }))["tudo"], Value::Null);
        assert!(bib::prompts(&d.banco().lock().unwrap(), 1).unwrap().iter().any(|p| p.id == Some(id) && p.titulo == "Do celular"));
        // A tela fica sabendo do aparelho novo, do começo da troca e das preferências que chegaram.
        assert_eq!(*d.0 .2.lock().unwrap(), ["::false", "andando:Meu celular:false", "tema"]);
        // Mudou no PC depois da leitura: recusa, e o celular lê de novo.
        assert_eq!(c.diz(json!({ "tipo": "gravar", "revisao": v["revisao"], "tudo": t }))["erro"], "mudou");
        t["contas"][0]["perfis"][0]["quantidade"] = json!(0);
        assert_eq!(c.diz(json!({ "tipo": "gravar", "revisao": r["revisao"], "tudo": t }))["erro"], "arquivo");

        // Pergunta pela rede: só quem tem a chave recebe resposta.
        let pergunta = |k: &[u8]| [PERGUNTA, &[9; 16], hmac::sign(&hmac::Key::new(hmac::HMAC_SHA256, k), &[9; 16]).as_ref()].concat();
        assert_eq!(responder(&d, &pergunta(&resumo(&bruta)), porta).unwrap()[4..6], porta.to_be_bytes());
        assert!(responder(&d, &pergunta(&[1; 32]), porta).is_none());

        drop(c);
        std::thread::sleep(Duration::from_millis(200));
        assert_eq!(d.0 .2.lock().unwrap().last().unwrap(), "certa:Meu celular:true");
        d.banco().lock().unwrap().execute("DELETE FROM aparelhos", []).unwrap();
        assert_eq!(Celular::novo(porta).diz(json!({ "tipo": "entrar", "chave": chave }))["erro"], "aparelho");
        desligar(d.sincronia());
        std::thread::sleep(Duration::from_millis(200));
        assert!(TcpStream::connect((Ipv4Addr::LOCALHOST, porta)).is_err());
    }

    #[test]
    fn codigo_errado_vencido_e_tentativas() {
        let d = novo();
        let porta = ligar(&d).unwrap();
        assert_eq!(Celular::novo(porta).parear(&[1; 8])["erro"], "codigo");
        convidar(&d, Duration::ZERO);
        assert!(convite(d.sincronia()).is_none());
        let certo = convidar(&d, VALE);
        for _ in 0..FALHAS {
            assert_eq!(Celular::novo(porta).parear(&[1; 8])["erro"], "codigo");
        }
        assert_eq!(Celular::novo(porta).parear(&certo)["erro"], "codigo");
        // Sem se identificar, ninguém lê nem manda mensagem grande.
        assert!(Celular::novo(porta).diz(json!({ "tipo": "ler", "revisao": null })).is_null());
        assert!(Celular::novo(porta).diz(json!({ "tipo": "entrar", "chave": "a".repeat(5000) })).is_null());
        desligar(d.sincronia());
    }

    #[test]
    fn codigo_leva_endereco_segredo_e_porta() {
        let segredo = [0xAB, 1, 2, 3, 4, 5, 6, 7];
        let c = codigo(Ipv4Addr::new(192, 168, 0, 12), &segredo, PORTA + 3);
        let n = c.bytes().fold(0u128, |n, l| (n << 5) | LETRAS.iter().position(|x| *x == l).unwrap() as u128);
        assert_eq!((c.len(), (n >> 68) as u32, ((n >> 4) as u64).to_be_bytes(), n as u8 & 15), (20, 0xC0A8_000C, segredo, 3));
        // O app do celular confere este mesmo exemplo.
        assert_eq!(c, "2CWAADFMAEBAGBAFA2DV");
        assert!(da_rede("192.168.1.9".parse().unwrap()) && da_rede("::ffff:10.0.0.1".parse().unwrap()));
        assert!(!da_rede("8.8.8.8".parse().unwrap()) && !da_rede("2001:db8::1".parse().unwrap()));
    }
}
