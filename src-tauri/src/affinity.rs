//! Aplicar no Affinity: lê a forma selecionada, mostra a prévia e põe a imagem dentro dela.
//! O site só pergunta se há uma forma e pede para abrir a janela; quem aplica é a tela local do app.
use crate::{
    banco,
    comandos::{conta_de, falha, original, reservar_modal, tela_ativa, R},
    formatos::Formato,
    imagem::{self, Original},
    mcp::{Cliente, Erro},
    navegador, App,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use image::{metadata::Orientation, ImageFormat};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    io::{Cursor, Write},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{AppHandle, Manager, State, Webview};

const MARCA: &str = "@@MP@@";
const TEMPORARIO: &str = "multi-picsart-temp-";
const LADO_PREVIA: u32 = 2000;
/// Lado maior da seleção enviada como referência, em pixels: do mínimo ao máximo.
const REFERENCIA: (u32, u32) = (1024, 2048);

/// O que a pessoa fez no editor. São só números: quem recorta, gira e posiciona é o Affinity.
#[derive(Deserialize, Serialize, Clone)]
pub struct Edicao {
    /// Posição feita à mão, em partes da caixa da forma: centro x, centro y, largura e altura.
    livre: Option<[f64; 4]>,
    /// Parte da imagem que fica: x, y, largura e altura, de 0 a 1.
    corte: [f64; 4],
    /// Giro da imagem em relação à forma, em radianos.
    giro: f64,
    espelho: [bool; 2],
}
impl Edicao {
    fn valida(&self) -> bool {
        let livre = |[x, y, w, h]: [f64; 4]| x.abs() <= 1e4 && y.abs() <= 1e4 && w > 0.0 && w <= 1e4 && h > 0.0 && h <= 1e4;
        let [x, y, w, h] = self.corte;
        const FOLGA: f64 = 1.0 + 1e-9;
        self.livre.is_none_or(livre) && x >= 0.0 && y >= 0.0 && w > 0.0 && h > 0.0 && x + w <= FOLGA && y + h <= FOLGA && self.giro.abs() <= 7.0
    }
}

/// Imagem à espera na janela de ajuste, e a forma que a prévia mostrou.
struct Pedido {
    original: Arc<Original>,
    conta: i64,
    forma: Value,
}

#[derive(Default)]
pub struct Affinity {
    cliente: Cliente,
    pedido: Mutex<Option<Pedido>>,
    /// Imagens que o app pôs em formas nesta execução: só estas podem ser trocadas.
    nossas: Mutex<Vec<String>>,
}

impl Affinity {
    pub fn esquecer(&self) {
        *self.pedido.lock().unwrap() = None;
    }

    fn rodar(&self, corpo: &str, dados: &Value, limite: u64) -> Result<Value, &'static str> {
        let saida = self.cliente.executar(&montar(corpo, dados), Duration::from_secs(limite)).map_err(|e| match e {
            Erro::Fechado => "affinity_fechado",
            Erro::SemResposta => "affinity_tempo",
            Erro::Servidor(m) => codigo(&m),
        })?;
        interpretar(&saida)
    }

    fn ler(&self, completo: bool) -> Result<Value, &'static str> {
        let nossas = self.nossas.lock().unwrap().clone();
        self.rodar(include_str!("../affinity/ler.js"), &json!({ "completo": completo, "nossas": nossas }), 10)
    }
}

/// Os dados vão em base64: nada que venha da imagem ou do documento vira código.
fn montar(corpo: &str, dados: &Value) -> String {
    let dados = STANDARD.encode(dados.to_string().encode_utf16().flat_map(u16::to_le_bytes).collect::<Vec<_>>());
    let encaixe = include_str!("../../ui/encaixe.js").replace("export function", "function");
    let comum = include_str!("../affinity/comum.js");
    format!(
        "(() => {{\n'use strict';\ntry {{\nconst DADOS = JSON.parse(lerDados('{dados}'));\n{encaixe}\n{comum}\nconst r = (() => {{\n{corpo}\n}})();\nconsole.log('{MARCA}' + JSON.stringify({{ ok: r }}));\n}} catch (e) {{ console.log('{MARCA}' + JSON.stringify({{ erro: String((e && e.message) || e), onde: String((e && e.stack) || '') }})); }}\n{LER_DADOS}\n}})();"
    )
}

/// O Affinity não tem `atob`.
const LER_DADOS: &str = r"function lerDados(t) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let bits = 0, n = 0, s = '', baixo = -1;
  for (const c of t) {
    if (c === '=') break;
    bits = ((bits << 6) | abc.indexOf(c)) & 0xffff; n += 6;
    if (n < 8) continue;
    n -= 8;
    const b = (bits >> n) & 255;
    if (baixo < 0) baixo = b; else { s += String.fromCharCode(baixo | (b << 8)); baixo = -1; }
  }
  return s;
}";

fn interpretar(saida: &str) -> Result<Value, &'static str> {
    let v = saida.lines().find_map(|l| l.trim().strip_prefix(MARCA)).and_then(|j| serde_json::from_str::<Value>(j).ok());
    match v {
        Some(v) if v["ok"].is_object() => Ok(v["ok"].clone()),
        Some(v) => {
            eprintln!("affinity: {}", v["onde"].as_str().unwrap_or_default());
            Err(codigo(v["erro"].as_str().unwrap_or_default()))
        }
        None => Err(codigo(saida)),
    }
}

/// Mensagem do script para código curto, traduzido na tela.
fn codigo(m: &str) -> &'static str {
    eprintln!("affinity: {}", m.chars().take(300).collect::<String>());
    match m {
        m if m.contains("DOCUMENTO_MUDOU") => "affinity_documento",
        m if m.contains("FORMA_") => "affinity_forma",
        m if m.contains("SEM_SELECAO") => "affinity_selecao",
        m if m.contains("PERMISSION_DENIED") || m.contains("NOT_ALLOWED") => "affinity_permissao",
        _ => "affinity_falha",
    }
}

// ---------- Site ----------

/// Só diz se há uma forma pronta: nada sobre o documento vai para a página.
#[tauri::command(async)]
pub fn affinity_ver(w: Webview, s: State<App>) -> R<&'static str> {
    if conta_de(&w)? != s.tela.lock().unwrap().ativa {
        return Ok("nada");
    }
    Ok(match s.affinity.ler(false) {
        Ok(v) if v["motivo"] == "" => ["por", "trocar"][usize::from(v["troca"] == true)],
        _ => "nada",
    })
}

// ---------- Seleção como referência ----------
// Só a barra chama estes dois: a página não pode pedir o que está aberto no Affinity.

/// Há algo selecionado? `None` quando a pessoa está em outro programa: aí o app não pergunta nada ao Affinity.
#[tauri::command(async)]
pub fn affinity_selecionado(app: AppHandle, s: State<App>, agora: bool) -> Option<bool> {
    if !agora && !navegador::janela(&app).is_some_and(|j| j.is_focused().unwrap_or(false)) {
        return None;
    }
    Some(s.affinity.ler(false).is_ok_and(|v| v["selecao"] == true))
}

/// Leva a seleção ao campo de geração da conta na tela, com o clique da pessoa na barra.
#[tauri::command(async)]
pub fn affinity_enviar(app: AppHandle, s: State<App>) -> R<()> {
    let w = tela_ativa(&app)?;
    let pagina = |chamada: String| w.eval(format!("window.__multiPicsart?.{chamada}")).map_err(falha);
    pagina("aviso('trazendo','espera')".into())?;
    match exportar(&app, &s) {
        Ok(jpeg) => pagina(format!("receber('{}')", STANDARD.encode(jpeg))),
        Err(e) => pagina(format!("falhou('{e}')")),
    }
}

/// JPEG de alta qualidade com fundo branco: transparência vira preto em alguns modelos.
fn exportar(app: &AppHandle, s: &State<App>) -> R<Vec<u8>> {
    let arquivo = Temporario::novo(&app.path().desktop_dir().map_err(falha)?, "png")?;
    let dados = json!({ "caminho": arquivo.0, "minimo": REFERENCIA.0, "maximo": REFERENCIA.1, "nossas": [] });
    s.affinity.rodar(include_str!("../affinity/exportar.js"), &dados, 60).map_err(|e| match e {
        "affinity_tempo" | "affinity_falha" => "affinity_exportar",
        e => e,
    })?;
    let png = std::fs::read(&arquivo.0).map_err(|_| "affinity_exportar")?;
    let o = imagem::conferir("affinity".into(), "affinity", png, None)?;
    let (jpeg, _) = Formato::JpegAlta.converter(&o, None)?.ok_or("converter")?;
    Ok(jpeg)
}

#[tauri::command(async)]
pub fn affinity_abrir(app: AppHandle, w: Webview, s: State<App>, url: String) -> R<()> {
    let conta = conta_de(&w)?;
    let original = original(&w, &s, &url)?;
    reservar_modal(&s, conta)?;
    *s.affinity.pedido.lock().unwrap() = Some(Pedido { original, conta, forma: Value::Null });
    navegador::mostrar_modal(&app, "abrirAffinity")
}

// ---------- Janela de ajuste ----------

#[tauri::command(async)]
pub fn affinity_forma(s: State<App>) -> R<Value> {
    let mut v = s.affinity.ler(true)?;
    let mut p = s.affinity.pedido.lock().unwrap();
    let p = p.as_mut().ok_or("entrega")?;
    p.forma = v.clone();
    if let Some(o) = v.as_object_mut() {
        o.remove("documento");
        o.remove("id");
        o.insert("imagem".into(), json!({ "w": p.original.largura, "h": p.original.altura }));
        o.insert("ajuste".into(), json!(s.preferencia("ajuste")));
    }
    Ok(v)
}

fn do_pedido<T>(s: &State<App>, f: impl FnOnce(&Pedido) -> T) -> R<T> {
    s.affinity.pedido.lock().unwrap().as_ref().map(f).ok_or("entrega")
}

/// Miniatura para a prévia, feita do original.
#[tauri::command(async)]
pub fn affinity_previa(s: State<App>) -> R<String> {
    let o = do_pedido(&s, |p| p.original.clone())?;
    let mut b = Vec::new();
    let (img, _) = imagem::decodificar(&o)?;
    let mini = if img.width().max(img.height()) > LADO_PREVIA { img.thumbnail(LADO_PREVIA, LADO_PREVIA) } else { img };
    // Sem transparência, JPEG: a miniatura chega bem mais rápido à tela.
    let tipo = if mini.color().has_alpha() {
        mini.to_rgba8().write_to(&mut Cursor::new(&mut b), ImageFormat::Png).map(|_| "png")
    } else {
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut b, 90).encode_image(&mini.to_rgb8()).map(|_| "jpeg")
    }
    .map_err(falha)?;
    Ok(format!("data:image/{tipo};base64,{}", STANDARD.encode(b)))
}

#[tauri::command(async)]
pub fn affinity_aplicar(app: AppHandle, s: State<App>, ajuste: String, edicao: Edicao) -> R<()> {
    if !edicao.valida() || !["preencher", "caber", "esticar"].contains(&ajuste.as_str()) {
        return Err("acao");
    }
    let (o, conta, forma) = do_pedido(&s, |p| (p.original.clone(), p.conta, p.forma.clone()))?;
    if !forma["id"].is_string() {
        return Err("affinity_forma");
    }
    let mesa = app.path().desktop_dir().map_err(falha)?;
    let arquivo = Temporario::gravar(&mesa, &o)?;
    let nome = o.nome.rsplit_once('.').map_or(o.nome.as_str(), |(n, _)| n);
    let r = s.affinity.rodar(
        include_str!("../affinity/colocar.js"),
        &json!({
            "documento": forma["documento"], "forma": forma["id"], "ajuste": ajuste, "edicao": edicao, "nome": nome,
            "caminho": arquivo.0, "nossas": *s.affinity.nossas.lock().unwrap(),
        }),
        180,
    )?;
    s.affinity.nossas.lock().unwrap().extend(r["imagem"].as_str().map(String::from));
    banco::definir(&s.banco.lock().unwrap(), "ajuste", &ajuste).map_err(falha)?;
    if let Some(w) = app.get_webview(&navegador::rotulo(conta)) {
        let _ = w.eval(format!("window.__multiPicsart?.noAffinity({})", r["trocada"] == true));
    }
    Ok(())
}

/// Os scripts do Affinity só leem arquivos da Área de Trabalho, e nunca os ocultos. Este some assim que a imagem entra.
struct Temporario(PathBuf);
impl Drop for Temporario {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

impl Temporario {
    fn novo(mesa: &Path, ext: &str) -> R<Self> {
        Ok(Self(mesa.join(format!("{TEMPORARIO}{}.{ext}", crate::novo_perfil().map_err(falha)?))))
    }

    fn gravar(mesa: &Path, o: &Original) -> R<Self> {
        // O Affinity pode não seguir a rotação EXIF: nesse caso entrega os pixels já girados.
        let girada = imagem::orientacao(&o.bytes, o.formato) != Orientation::NoTransforms;
        let png = if girada { Formato::Png.converter(o, None)?.map(|(b, _)| b) } else { None };
        let ext = if png.is_some() { "png" } else { imagem::extensao(o.formato) };
        let t = Self::novo(mesa, ext)?;
        let gravou = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&t.0)
            .and_then(|mut f| f.write_all(png.as_ref().unwrap_or(&o.bytes)));
        gravou.map(|_| t).map_err(|_| "gravar")
    }
}

/// Uma aplicação leva segundos: com mais tempo que isto, ninguém usa mais o arquivo.
const SOBRA: Duration = Duration::from_secs(600);

/// Sobra de um fechamento forçado no meio de uma aplicação. Só apaga nomes que o próprio app cria,
/// e nunca um recente: ele pode ser de outra cópia do app, trabalhando agora.
pub fn limpar_sobras(mesa: &Path) {
    for e in std::fs::read_dir(mesa).into_iter().flatten().flatten() {
        let nome = e.file_name().to_string_lossy().into_owned();
        let nosso = nome.strip_prefix(TEMPORARIO).and_then(|n| n.split_once('.'));
        let velho = || e.metadata().and_then(|m| m.modified()).is_ok_and(|t| t.elapsed().is_ok_and(|d| d > SOBRA));
        if nosso.is_some_and(|(id, ext)| crate::perfil_bytes(id).is_some() && ["png", "jpg", "webp"].contains(&ext)) && velho() {
            let _ = std::fs::remove_file(e.path());
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn dados_nunca_viram_codigo() {
        let mau = "'); app.alert('x'); (' `${7*7}` \\ \u{2029} \n 😀 ção";
        let s = montar("return DADOS", &json!({ "nome": mau }));
        let l = s.lines().find(|l| l.starts_with("const DADOS")).unwrap();
        assert!(l.is_ascii() && !l.contains("alert") && l.matches('\'').count() == 2);
    }

    #[test]
    fn edicao_fora_do_esperado_e_recusada() {
        let boa = Edicao { livre: Some([0.5, 0.5, 1.0, 2.0]), corte: [0.0, 0.25, 1.0, 0.75], giro: -1.5, espelho: [true, false] };
        assert!(boa.valida() && Edicao { livre: None, ..boa.clone() }.valida());
        for livre in [[f64::NAN, 0.0, 1.0, 1.0], [0.0, 0.0, 0.0, 1.0], [0.0, 0.0, 1.0, -1.0], [1e9, 0.0, 1.0, 1.0]] {
            assert!(!Edicao { livre: Some(livre), ..boa.clone() }.valida(), "{livre:?}");
        }
        for corte in [[0.5, 0.0, 0.6, 1.0], [-0.1, 0.0, 1.0, 1.0], [0.0, 0.0, 0.0, 1.0], [0.0, f64::NAN, 1.0, 1.0]] {
            assert!(!Edicao { corte, ..boa.clone() }.valida(), "{corte:?}");
        }
        assert!(!Edicao { giro: f64::INFINITY, ..boa }.valida());
    }

    #[test]
    fn le_a_resposta_do_script() {
        assert_eq!(interpretar("aviso\n@@MP@@{\"ok\":{\"motivo\":\"\"}}\r\n").unwrap()["motivo"], "");
        assert_eq!(interpretar("@@MP@@{\"erro\":\"DOCUMENTO_MUDOU\"}"), Err("affinity_documento"));
        assert_eq!(interpretar("@@MP@@{\"erro\":\"FORMA_ABERTA\"}"), Err("affinity_forma"));
        assert_eq!(interpretar("Error: PERMISSION_DENIED"), Err("affinity_permissao"));
        assert_eq!(interpretar("@@MP@@{\"erro\":\"SEM_SELECAO\"}"), Err("affinity_selecao"));
        for m in ["", "@@MP@@{cortado", "@@MP@@{\"ok\":null}"] {
            assert_eq!(interpretar(m), Err("affinity_falha"), "{m}");
        }
    }

    #[test]
    fn temporario_some_e_a_limpeza_so_apaga_o_que_e_do_app() {
        let d = std::env::temp_dir().join(format!("mpa-a-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let mut png = Vec::new();
        image::DynamicImage::new_rgb8(3, 2).write_to(&mut Cursor::new(&mut png), ImageFormat::Png).unwrap();
        let o = imagem::conferir("u".into(), "x", png.clone(), None).unwrap();
        let t = Temporario::gravar(&d, &o).unwrap();
        let caminho = t.0.clone();
        assert_eq!(std::fs::read(&caminho).unwrap(), png);
        std::fs::write(d.join("multi-picsart-temp-minhas fotos.png"), b"x").unwrap();
        std::fs::write(d.join("foto.png"), b"x").unwrap();
        limpar_sobras(&d);
        assert!(caminho.exists(), "recente: outra cópia do app pode estar usando");
        let f = std::fs::File::options().write(true).open(&caminho).unwrap();
        f.set_modified(std::time::SystemTime::now() - SOBRA * 2).unwrap();
        drop(f);
        limpar_sobras(&d);
        assert!(!caminho.exists());
        assert_eq!(std::fs::read_dir(&d).unwrap().count(), 2);
        drop(Temporario::gravar(&d, &o).unwrap());
        assert_eq!(std::fs::read_dir(&d).unwrap().count(), 2);
        std::fs::remove_dir_all(&d).unwrap();
    }
}
