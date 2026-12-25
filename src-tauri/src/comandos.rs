//! Comandos chamados pelas telas. As permissões ficam em `capabilities/`: a barra e o site têm listas separadas.
//! Erros são códigos curtos, traduzidos na tela.
use crate::{area, banco, biblioteca, entregas::Entregas, imagem::Original, navegador, App};
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::{AppHandle, Manager, State, Webview};

pub type R<T> = Result<T, &'static str>;
const FALHA: &str = "interno";

pub fn falha<E: std::fmt::Display>(e: E) -> &'static str {
    eprintln!("erro: {e}");
    FALHA
}

/// Manda para a barra a situação atual das contas.
fn avisar_barra(app: &AppHandle) {
    if let (Some(b), Ok(v)) = (app.get_webview("barra"), estado(app.state())) {
        let _ = b.eval(format!("window.atualizar?.({v})"));
    }
    crate::geracao::avisar_painel(app);
}

// ---------- Barra ----------

#[tauri::command]
pub fn estado(s: State<App>) -> R<Value> {
    let contas = banco::contas(&s.banco.lock().unwrap()).map_err(falha)?;
    let ativa = s.tela.lock().unwrap().ativa;
    Ok(json!({
        "contas": contas, "ativa": ativa, "max": banco::MAX_CONTAS,
        "tema": s.preferencia("tema"), "fonte": s.preferencia("fonte"), "idioma": s.preferencia("idioma"),
    }))
}

pub fn ir_para(app: &AppHandle, id: i64) -> R<()> {
    let s = app.state::<App>();
    let conta = {
        let b = s.banco.lock().unwrap();
        let c = banco::contas(&b).map_err(falha)?.into_iter().find(|c| c.id == id).ok_or("conta")?;
        banco::definir(&b, "ativa", &id.to_string()).map_err(falha)?;
        c
    };
    let mudou = std::mem::replace(&mut s.tela.lock().unwrap().ativa, id) != id;
    navegador::abrir_conta(app, &conta).map_err(falha)?;
    navegador::arrumar(app);
    avisar_barra(app);
    if let Some(w) = app.get_webview(&navegador::rotulo(id)) {
        let _ = w.set_focus();
        if mudou {
            let nome = conta.apelido.or(conta.nome).unwrap_or_default();
            let _ = w.eval(format!("window.__multiPicsart?.voceEsta({},{id})", json!(nome)));
        }
    }
    Ok(())
}

// Comandos que criam telas são assíncronos: no Windows, criar uma dentro de um comando comum trava o app.
#[tauri::command]
pub async fn trocar(app: AppHandle, id: i64) -> R<()> {
    ir_para(&app, id)
}

#[tauri::command]
pub async fn adicionar(app: AppHandle) -> R<()> {
    let perfil = crate::novo_perfil().map_err(falha)?;
    let id = banco::adicionar(&mut app.state::<App>().banco.lock().unwrap(), &perfil).map_err(falha)?.ok_or("limite")?;
    ir_para(&app, id)
}

#[tauri::command]
pub fn renomear(app: AppHandle, s: State<App>, id: i64, apelido: String) -> R<()> {
    let limpo: String = apelido.chars().filter(|c| !c.is_control()).take(40).collect();
    let limpo = limpo.trim();
    banco::renomear(&s.banco.lock().unwrap(), id, (!limpo.is_empty()).then_some(limpo)).map_err(falha)?;
    avisar_barra(&app);
    Ok(())
}

/// Tira a conta do app e apaga a sessão dela deste PC. A confirmação é feita na tela.
/// Com `copiar_para`, os perfis e prompts vão antes para outra conta.
#[tauri::command]
pub async fn remover(app: AppHandle, id: i64, copiar_para: Option<i64>) -> R<()> {
    let s = app.state::<App>();
    let (conta, resto) = {
        let mut b = s.banco.lock().unwrap();
        let todas = banco::contas(&b).map_err(falha)?;
        let conta = todas.iter().find(|c| c.id == id).cloned().ok_or("conta")?;
        if let Some(para) = copiar_para.filter(|p| *p != id && todas.iter().any(|c| c.id == *p)) {
            let p = biblioteca::pacote(&b, id).map_err(falha)?;
            biblioteca::juntar(&mut b, para, &p).map_err(falha)?;
        }
        banco::remover(&b, id).map_err(falha)?;
        if todas.len() == 1 {
            banco::adicionar(&mut b, &crate::novo_perfil().map_err(falha)?).map_err(falha)?;
        }
        (conta, banco::contas(&b).map_err(falha)?)
    };
    let nome = navegador::rotulo(id);
    s.entregas.lock().unwrap().esquecer(&nome);
    if let Some(w) = app.get_webview(&nome) {
        w.close().map_err(falha)?;
    }
    // O fechamento é assíncrono: espera a tela sumir antes de reusar o lugar e apagar o perfil.
    for _ in 0..40 {
        if app.get_webview(&nome).is_none() {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
    let ativa = s.tela.lock().unwrap().ativa;
    let destino = if ativa != id { ativa } else { resto[0].id };
    ir_para(&app, destino)?;
    let perfil = crate::perfil_bytes(&conta.perfil).ok_or(FALHA)?;
    for _ in 0..5 {
        if app.remove_profile(perfil).await.is_ok() {
            return Ok(());
        }
        std::thread::sleep(std::time::Duration::from_millis(300));
    }
    Err("sessao")
}

pub fn tela_ativa(app: &AppHandle) -> R<Webview> {
    let id = app.state::<App>().tela.lock().unwrap().ativa;
    app.get_webview(&navegador::rotulo(id)).ok_or("conta")
}

#[tauri::command]
pub fn navegar(app: AppHandle, acao: String) -> R<()> {
    let w = tela_ativa(&app)?;
    match acao.as_str() {
        "voltar" => w.eval("history.back()"),
        "avancar" => w.eval("history.forward()"),
        "recarregar" => w.reload(),
        _ => return Err("acao"),
    }
    .map_err(falha)
}

#[tauri::command]
pub fn modal(app: AppHandle, s: State<App>, aberto: bool) {
    s.tela.lock().unwrap().modal = aberto;
    navegador::arrumar(&app);
}

#[tauri::command]
pub fn definir(app: AppHandle, s: State<App>, chave: String, valor: String) -> R<()> {
    let aceitos: &[&str] = match chave.as_str() {
        "tema" => &["sistema", "claro", "escuro"],
        "fonte" => &["pequeno", "medio", "grande", "muito-grande"],
        "idioma" => &["sistema", "pt-BR", "pt-PT", "en", "es"],
        _ => return Err("acao"),
    };
    if !aceitos.contains(&valor.as_str()) {
        return Err("acao");
    }
    banco::definir(&s.banco.lock().unwrap(), &chave, &valor).map_err(falha)?;
    if chave == "idioma" {
        for w in app.webviews().values().filter(|w| w.label().starts_with("conta-")) {
            let _ = w.eval(navegador::script_textos(&valor));
        }
    }
    avisar_barra(&app);
    Ok(())
}

/// Só abre endereços desta lista: a tela manda o nome, nunca o endereço.
#[tauri::command]
pub fn abrir_link(qual: String) -> R<()> {
    let u = match qual.as_str() {
        "instagram" => "https://www.instagram.com/giosepeluiz",
        "github" => "https://github.com/giosepeluiz",
        "facebook" => "https://www.facebook.com/giosepeluiz",
        "email" => "mailto:contato@arqueirover.de",
        _ => return Err("acao"),
    };
    webbrowser::open(u).map_err(falha)
}

#[tauri::command]
pub fn janela(app: AppHandle, acao: String) -> R<()> {
    let j = navegador::janela(&app).ok_or(FALHA)?;
    match acao.as_str() {
        "minimizar" => j.minimize(),
        "maximizar" if j.is_maximized().unwrap_or(false) => j.unmaximize(),
        "maximizar" => j.maximize(),
        "fechar" => j.close(),
        _ => return Err("acao"),
    }
    .map_err(falha)
}

#[tauri::command]
pub fn tecnicas(app: AppHandle, s: State<App>) -> Value {
    json!({
        "versao": app.package_info().version.to_string(),
        "portatil": s.portatil,
        "tauri": tauri::VERSION,
        "webview": tauri::webview_version().unwrap_or_default(),
    })
}

// ---------- Site ----------

/// Confere que o pedido veio da tela de uma conta e devolve o número dela.
pub fn conta_de(w: &Webview) -> R<i64> {
    w.label().strip_prefix("conta-").and_then(|n| n.parse().ok()).ok_or("conta")
}

/// `@nome` do site: letras, números, ponto, hífen e sublinhado.
fn nome_valido(n: &str) -> bool {
    n.strip_prefix('@').is_some_and(|r| {
        (1..=60).contains(&r.chars().count()) && r.chars().all(|c| c.is_alphanumeric() || "._-".contains(c))
    })
}

#[tauri::command]
pub fn identidade(app: AppHandle, w: Webview, s: State<App>, nome: String, foto: Option<String>) -> R<()> {
    let id = conta_de(&w)?;
    if !nome_valido(&nome) {
        return Err("nome");
    }
    let antes = banco::contas(&s.banco.lock().unwrap()).map_err(falha)?.into_iter().find(|c| c.id == id).and_then(|c| c.nome);
    if antes.is_some_and(|a| a != nome) {
        let _ = w.eval(format!("window.__multiPicsart?.aviso('outraPessoa','ok',{})", json!({ "nome": nome })));
    }
    let foto = foto.filter(|f| crate::imagem::validar_url(f).is_ok());
    let mudou = banco::identidade(&s.banco.lock().unwrap(), id, &nome, foto.as_deref()).map_err(falha)?;
    if mudou {
        avisar_barra(&app);
    }
    Ok(())
}

#[tauri::command]
pub async fn atalho_conta(app: AppHandle, w: Webview, id: i64) -> R<()> {
    conta_de(&w)?;
    ir_para(&app, id)
}

fn com_entregas<T>(w: &Webview, s: &State<App>, f: impl FnOnce(&mut Entregas, &str) -> R<T>) -> R<T> {
    conta_de(w)?;
    f(&mut s.entregas.lock().unwrap(), w.label())
}

#[tauri::command]
pub fn entrega_inicio(w: Webview, s: State<App>, url: String, nome: String, bytes: Option<u64>) -> R<Option<u32>> {
    com_entregas(&w, &s, |e, dono| e.iniciar(dono, &url, &nome, bytes))
}

#[tauri::command(async)]
pub fn entrega_parte(w: Webview, s: State<App>, id: u32, dados: String) -> R<()> {
    com_entregas(&w, &s, |e, dono| e.parte(dono, id, &dados))
}

#[derive(Serialize)]
pub struct Medidas {
    largura: u32,
    altura: u32,
}
impl From<&Original> for Medidas {
    fn from(o: &Original) -> Self {
        Medidas { largura: o.largura, altura: o.altura }
    }
}

#[tauri::command(async)]
pub fn entrega_fim(w: Webview, s: State<App>, id: u32) -> R<Medidas> {
    com_entregas(&w, &s, |e, dono| e.terminar(dono, id).map(|o| Medidas::from(&*o)))
}

#[tauri::command]
pub fn entrega_cancelar(w: Webview, s: State<App>, id: u32) -> R<()> {
    com_entregas(&w, &s, |e, dono| {
        e.cancelar(dono, id);
        Ok(())
    })
}

fn original(w: &Webview, s: &State<App>, url: &str) -> R<Arc<Original>> {
    com_entregas(w, s, |e, dono| e.pronto(dono, url).ok_or("entrega"))
}

#[tauri::command(async)]
pub fn copiar(app: AppHandle, w: Webview, s: State<App>, url: String) -> R<Medidas> {
    let o = original(&w, &s, &url)?;
    let dono = navegador::janela(&app).and_then(|j| j.hwnd().ok()).ok_or(FALHA)?;
    area::copiar(&o, dono.0 as isize)?;
    Ok(Medidas::from(&*o))
}

/// Grava os mesmos bytes do servidor onde a pessoa escolher. `false` quando ela cancela.
#[tauri::command]
pub async fn baixar(app: AppHandle, w: Webview, s: State<'_, App>, url: String) -> R<bool> {
    let o = original(&w, &s, &url)?;
    let ext = crate::imagem::extensao(o.formato);
    let mut d = rfd::AsyncFileDialog::new().set_file_name(&o.nome).add_filter(ext.to_uppercase(), &[ext]);
    if let Some(j) = navegador::janela(&app) {
        d = d.set_parent(&j);
    }
    let Some(destino) = d.save_file().await else { return Ok(false) };
    gravar(destino.path(), &o.bytes).map_err(|e| {
        falha(e);
        "gravar"
    })?;
    Ok(true)
}

/// Escreve num arquivo ao lado e só então troca: falha no meio não estraga o que já existia.
pub fn gravar(destino: &std::path::Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut parcial = destino.as_os_str().to_owned();
    parcial.push(".parcial");
    let r = std::fs::write(&parcial, bytes).and_then(|_| std::fs::rename(&parcial, destino));
    if r.is_err() {
        let _ = std::fs::remove_file(&parcial);
    }
    r
}

/// Entrega o arquivo original a outro programa. O temporário some ao abrir e ao fechar o app.
#[tauri::command(async)]
pub fn arrastar(app: AppHandle, w: Webview, s: State<App>, url: String) -> R<()> {
    let o = original(&w, &s, &url)?;
    let pasta = s.temp().join(crate::novo_perfil().map_err(falha)?);
    std::fs::create_dir_all(&pasta).map_err(|_| "gravar")?;
    let arquivo = pasta.join(&o.nome);
    std::fs::write(&arquivo, &o.bytes).map_err(|_| "gravar")?;
    let j = navegador::janela(&app).ok_or(FALHA)?;
    let icone = drag::Image::Raw(include_bytes!("../icons/arrastar.png").to_vec());
    app.run_on_main_thread(move || {
        // Soltou o botão enquanto o arquivo era gravado: iniciar agora largaria a imagem em qualquer lugar.
        if !botao_apertado() {
            return;
        }
        let r = drag::start_drag(&j, drag::DragItem::Files(vec![arquivo]), icone, |_, _| {}, Default::default());
        if let Err(e) = r {
            falha(e);
        }
    })
    .map_err(falha)
}

fn botao_apertado() -> bool {
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
    // SAFETY: só consulta o estado do botão do mouse.
    unsafe { GetAsyncKeyState(VK_LBUTTON.0 as i32) < 0 }
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn nome_da_conta() {
        assert!(nome_valido("@conta_um.2-é"));
        for m in ["", "@", "conta", "@<img src=x>", "@a b", "@a\n"] {
            assert!(!nome_valido(m), "{m}");
        }
        assert!(!nome_valido(&format!("@{}", "a".repeat(1_000_000))));
    }
    #[test]
    fn gravar_troca_inteiro_e_nao_deixa_sobra() {
        let d = std::env::temp_dir().join(format!("mpa-g-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let f = d.join("ação.png");
        gravar(&f, b"um").unwrap();
        gravar(&f, b"dois").unwrap();
        assert_eq!(std::fs::read(&f).unwrap(), b"dois");
        assert_eq!(std::fs::read_dir(&d).unwrap().count(), 1);
        assert!(gravar(&d.join("nao/existe.png"), b"x").is_err());
        std::fs::remove_dir_all(&d).unwrap();
    }
}
