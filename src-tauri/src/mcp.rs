//! Cliente do servidor MCP que o Affinity abre neste PC (SSE e JSON-RPC). Só fala com a própria máquina.
//! Uma chamada por vez, e uma que falhou nunca é repetida sozinha: ela pode já ter mexido no documento.
use serde_json::{json, Value};
use std::{
    io::{self, BufRead, BufReader, Read, Write},
    net::{Ipv4Addr, Ipv6Addr, Shutdown, SocketAddr, TcpStream},
    sync::{mpsc, Mutex},
    time::{Duration, Instant},
};

const PORTA: u16 = 6767;
const PROTOCOLO: &str = "2025-11-25";
const MAX_LINHA: u64 = 16_000_000;
const CURTO: Duration = Duration::from_secs(10);

#[derive(Debug, PartialEq)]
pub enum Erro {
    /// Affinity fechado ou MCP desligado: nada foi enviado.
    Fechado,
    /// Sem resposta: não dá para saber se o script terminou.
    SemResposta,
    Servidor(String),
}

enum Evento {
    Destino(String),
    Resposta(Value),
}

struct Sessao {
    fluxo: TcpStream,
    endereco: SocketAddr,
    destino: String,
    eventos: mpsc::Receiver<Evento>,
    proximo: u64,
}

impl Drop for Sessao {
    fn drop(&mut self) {
        // Acorda e encerra a tarefa que lê os eventos.
        let _ = self.fluxo.shutdown(Shutdown::Both);
    }
}

/// Junta os pedaços de uma resposta `Transfer-Encoding: chunked`.
struct Pedacos<R> {
    de: R,
    resta: u64,
}
impl<R: BufRead> Read for Pedacos<R> {
    fn read(&mut self, saida: &mut [u8]) -> io::Result<usize> {
        while self.resta == 0 {
            let l = linha(&mut self.de)?.ok_or(io::ErrorKind::UnexpectedEof)?;
            if l.is_empty() {
                continue; // fim do pedaço anterior
            }
            let n = l.split(';').next().unwrap_or("").trim();
            self.resta = u64::from_str_radix(n, 16).map_err(|_| io::ErrorKind::InvalidData)?;
            if self.resta == 0 {
                return Ok(0);
            }
        }
        let n = (&mut self.de).take(self.resta).read(saida)?;
        self.resta -= n as u64;
        Ok(n)
    }
}

/// Uma linha sem o fim dela, ou `None` quando acabou. Linha gigante é erro.
fn linha(r: &mut impl BufRead) -> io::Result<Option<String>> {
    let mut b = Vec::new();
    if r.take(MAX_LINHA).read_until(b'\n', &mut b)? == 0 {
        return Ok(None);
    }
    if b.pop() != Some(b'\n') {
        return Err(io::ErrorKind::InvalidData.into());
    }
    if b.last() == Some(&b'\r') {
        b.pop();
    }
    Ok(Some(String::from_utf8_lossy(&b).into_owned()))
}

/// Lê o começo de uma resposta HTTP. Devolve se ela vem em pedaços.
fn cabecalho(r: &mut impl BufRead) -> io::Result<bool> {
    let l = linha(r)?.unwrap_or_default();
    if !l.split(' ').nth(1).is_some_and(|c| c.starts_with('2')) {
        return Err(io::Error::other(l));
    }
    let mut pedacos = false;
    while let Some(l) = linha(r)?.filter(|l| !l.is_empty()) {
        let l = l.to_lowercase();
        pedacos |= l.starts_with("transfer-encoding:") && l.contains("chunked");
    }
    Ok(pedacos)
}

fn ler_eventos(mut r: impl BufRead, para: &mpsc::Sender<Evento>) -> io::Result<()> {
    let (mut nome, mut dados) = (String::new(), String::new());
    while let Some(l) = linha(&mut r)? {
        if let Some(v) = l.strip_prefix("event:") {
            nome = v.trim().into();
        } else if let Some(v) = l.strip_prefix("data:") {
            if !dados.is_empty() {
                dados.push('\n');
            }
            dados.push_str(v.strip_prefix(' ').unwrap_or(v));
        } else if l.is_empty() {
            let d = std::mem::take(&mut dados);
            let e = match std::mem::take(&mut nome).as_str() {
                "endpoint" => Some(Evento::Destino(d)),
                _ => serde_json::from_str(&d).ok().map(Evento::Resposta),
            };
            if e.is_some_and(|e| para.send(e).is_err()) {
                break;
            }
        }
        if dados.len() as u64 > MAX_LINHA {
            break;
        }
    }
    Ok(())
}

impl Sessao {
    fn abrir(endereco: SocketAddr) -> Result<Self, Erro> {
        let fechado = |_| Erro::Fechado;
        let mut fluxo = TcpStream::connect_timeout(&endereco, Duration::from_millis(400)).map_err(fechado)?;
        write!(fluxo, "GET /sse HTTP/1.1\r\nHost: {endereco}\r\nAccept: text/event-stream\r\n\r\n").map_err(fechado)?;
        let (para, eventos) = mpsc::channel();
        let leitura = fluxo.try_clone().map_err(fechado)?;
        std::thread::spawn(move || {
            let mut r = BufReader::new(leitura);
            let _ = cabecalho(&mut r).and_then(|pedacos| {
                if pedacos {
                    ler_eventos(BufReader::new(Pedacos { de: r, resta: 0 }), &para)
                } else {
                    ler_eventos(r, &para)
                }
            });
        });
        let mut s = Self { fluxo, endereco, destino: String::new(), eventos, proximo: 0 };
        match s.eventos.recv_timeout(Duration::from_secs(5)) {
            // Só um caminho do mesmo servidor: ele não pode mandar o app para outro endereço.
            Ok(Evento::Destino(d)) if d.starts_with('/') && d.bytes().all(|b| b.is_ascii_graphic()) => s.destino = d,
            _ => return Err(Erro::Fechado),
        }
        let apresentar = |v: &str| {
            json!({ "protocolVersion": v, "capabilities": {}, "clientInfo": { "name": "Multi PicsArt", "version": env!("CARGO_PKG_VERSION") } })
        };
        // O Affinity aceita uma versão do protocolo e diz qual: usa essa, para sobreviver às atualizações dele.
        let r = s.chamar("initialize", apresentar(PROTOCOLO), CURTO)?;
        if let Some(v) = r["error"]["data"]["supported"][0].as_str() {
            s.chamar("initialize", apresentar(v), CURTO)?;
        }
        s.enviar(&json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }), CURTO).map_err(fechado)?;
        // Sem ler este tópico na sessão, o Affinity recusa scripts.
        s.ferramenta("read_sdk_documentation_topic", json!({ "filename": "preamble" }), CURTO)?;
        Ok(s)
    }

    fn enviar(&self, corpo: &Value, limite: Duration) -> io::Result<()> {
        let corpo = corpo.to_string();
        let mut f = TcpStream::connect_timeout(&self.endereco, Duration::from_secs(2))?;
        f.set_read_timeout(Some(limite))?;
        write!(
            f,
            "POST {} HTTP/1.1\r\nHost: {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{corpo}",
            self.destino,
            self.endereco,
            corpo.len()
        )?;
        cabecalho(&mut BufReader::new(f)).map(|_| ())
    }

    fn chamar(&mut self, metodo: &str, params: Value, limite: Duration) -> Result<Value, Erro> {
        self.proximo += 1;
        let id = self.proximo;
        let fim = Instant::now() + limite;
        self.enviar(&json!({ "jsonrpc": "2.0", "id": id, "method": metodo, "params": params }), limite)
            .map_err(|_| Erro::SemResposta)?;
        loop {
            let resta = fim.saturating_duration_since(Instant::now());
            match self.eventos.recv_timeout(resta) {
                Ok(Evento::Resposta(v)) if v["id"] == id => return Ok(v),
                Ok(_) => {}
                Err(_) => return Err(Erro::SemResposta),
            }
        }
    }

    /// Chama uma ferramenta e devolve o texto dela.
    fn ferramenta(&mut self, nome: &str, args: Value, limite: Duration) -> Result<String, Erro> {
        let r = self.chamar("tools/call", json!({ "name": nome, "arguments": args }), limite)?;
        if let Some(m) = r["error"]["message"].as_str() {
            return Err(Erro::Servidor(m.into()));
        }
        let partes = r["result"]["content"].as_array().map(Vec::as_slice).unwrap_or_default();
        let texto = partes.iter().filter_map(|c| c["text"].as_str()).collect::<Vec<_>>().join("\n");
        if r["result"]["isError"] == true {
            return Err(Erro::Servidor(texto));
        }
        Ok(texto)
    }

    /// `false` quando o Affinity fechou a ligação.
    fn viva(&self) -> bool {
        loop {
            match self.eventos.try_recv() {
                Ok(_) => {}
                Err(e) => return e == mpsc::TryRecvError::Empty,
            }
        }
    }
}

pub struct Cliente {
    porta: u16,
    sessao: Mutex<Option<Sessao>>,
}

impl Default for Cliente {
    fn default() -> Self {
        Self { porta: PORTA, sessao: Mutex::new(None) }
    }
}

impl Cliente {
    /// Roda um script no Affinity e devolve o que ele escreveu.
    pub fn executar(&self, script: &str, limite: Duration) -> Result<String, Erro> {
        let mut vaga = self.sessao.lock().unwrap();
        if !vaga.as_ref().is_some_and(Sessao::viva) {
            // O Affinity 3.3 escuta só em IPv6; outra versão pode escutar em IPv4.
            let casa: [SocketAddr; 2] = [(Ipv6Addr::LOCALHOST, self.porta).into(), (Ipv4Addr::LOCALHOST, self.porta).into()];
            *vaga = Some(casa.into_iter().find_map(|e| Sessao::abrir(e).ok()).ok_or(Erro::Fechado)?);
        }
        let r = vaga.as_mut().expect("aberta acima").ferramenta("execute_script", json!({ "script": script }), limite);
        if r == Err(Erro::SemResposta) {
            *vaga = None;
        }
        r
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use std::{
        net::TcpListener,
        sync::{atomic::*, Arc},
    };

    /// Servidor MCP de mentira. Devolve o próprio script e conta as execuções.
    fn servidor() -> (Cliente, Arc<AtomicUsize>, Arc<AtomicUsize>) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let porta = l.local_addr().unwrap().port();
        let (ligacoes, execucoes) = (Arc::new(AtomicUsize::new(0)), Arc::new(AtomicUsize::new(0)));
        let (a, b) = (ligacoes.clone(), execucoes.clone());
        std::thread::spawn(move || {
            let mut sse: Option<TcpStream> = None;
            for c in l.incoming() {
                let mut c = c.unwrap();
                let mut r = BufReader::new(c.try_clone().unwrap());
                let primeira = linha(&mut r).unwrap().unwrap();
                let mut n = 0;
                while let Some(x) = linha(&mut r).unwrap().filter(|x| !x.is_empty()) {
                    if let Some(v) = x.strip_prefix("Content-Length: ") {
                        n = v.parse().unwrap();
                    }
                }
                if primeira.starts_with("GET") {
                    a.fetch_add(1, Ordering::SeqCst);
                    write!(c, "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n").unwrap();
                    pedacos(&mut c, "event: endpoint\r\ndata: /message?s=1\r\n\r\n");
                    sse = Some(c);
                    continue;
                }
                let mut corpo = vec![0; n];
                r.read_exact(&mut corpo).unwrap();
                write!(c, "HTTP/1.1 202 Accepted\r\nContent-Length: 0\r\n\r\n").unwrap();
                let v: Value = serde_json::from_slice(&corpo).unwrap();
                let texto = |t: &str, e: bool| json!({ "id": v["id"], "result": { "isError": e, "content": [{ "type": "text", "text": t }] } });
                let resposta = match v["params"]["name"].as_str() {
                    // Recusa a primeira versão, como o Affinity faz.
                    None if v["method"] == "initialize" && v["params"]["protocolVersion"] != "x" => {
                        json!({ "id": v["id"], "error": { "message": "versão", "data": { "supported": ["x"] } } })
                    }
                    None if v["id"].is_null() => continue,
                    None => json!({ "id": v["id"], "result": {} }),
                    Some("execute_script") => {
                        b.fetch_add(1, Ordering::SeqCst);
                        match v["params"]["arguments"]["script"].as_str().unwrap() {
                            "cortar" => {
                                sse.take().unwrap().shutdown(Shutdown::Both).unwrap();
                                continue;
                            }
                            "falha" => texto("deu errado", true),
                            s => texto(s, false),
                        }
                    }
                    Some(_) => texto("preâmbulo", false),
                };
                pedacos(sse.as_mut().unwrap(), &format!("event: message\ndata: {resposta}\n\n"));
            }
        });
        (Cliente { porta, ..Default::default() }, ligacoes, execucoes)
    }

    /// Pedaços de 7 bytes partem acentos ao meio.
    fn pedacos(c: &mut TcpStream, t: &str) {
        for p in t.as_bytes().chunks(7) {
            write!(c, "{:x}\r\n", p.len()).unwrap();
            c.write_all(p).unwrap();
            c.write_all(b"\r\n").unwrap();
        }
    }

    #[test]
    fn conversa_e_reaproveita_a_sessao() {
        let (c, ligacoes, _) = servidor();
        for s in ["ação 😀\u{2029}", "dois"] {
            assert_eq!(c.executar(s, CURTO).unwrap(), s);
        }
        assert_eq!(c.executar("falha", CURTO), Err(Erro::Servidor("deu errado".into())));
        assert_eq!(c.executar("três", CURTO).unwrap(), "três");
        assert_eq!(ligacoes.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn queda_no_meio_nao_repete_o_script() {
        let (c, ligacoes, execucoes) = servidor();
        assert_eq!(c.executar("cortar", CURTO), Err(Erro::SemResposta));
        assert_eq!(execucoes.load(Ordering::SeqCst), 1);
        assert_eq!(c.executar("volta", CURTO).unwrap(), "volta");
        assert_eq!(ligacoes.load(Ordering::SeqCst), 2);
    }

    #[test]
    fn affinity_fechado() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let porta = l.local_addr().unwrap().port();
        drop(l);
        assert_eq!(Cliente { porta, ..Default::default() }.executar("x", CURTO), Err(Erro::Fechado));
    }
}
