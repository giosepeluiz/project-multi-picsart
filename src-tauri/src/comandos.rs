//! Comandos chamados pelas telas. As permissões ficam em `capabilities/`: a barra e o site têm listas separadas.
//! Erros são códigos curtos, traduzidos na tela.
use crate::{
    area, banco, biblioteca,
    entregas::Entregas,
    fabrica,
    formatos::{Aviso, Formato},
    fotos, geracao,
    imagem::Original,
    memoria, navegador,
    reducao::{medidas, Reducao},
    tudo, App,
};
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
pub fn avisar_barra(app: &AppHandle) {
    if let (Some(b), Ok(v)) = (app.get_webview("barra"), estado(app.clone(), app.state())) {
        let _ = b.eval(format!("window.atualizar?.({v})"));
    }
    crate::geracao::avisar_painel(app);
}

// ---------- Barra ----------

#[tauri::command]
pub fn estado(app: AppHandle, s: State<App>) -> R<Value> {
    let contas = banco::contas(&s.banco.lock().unwrap()).map_err(falha)?;
    let ativa = s.tela.lock().unwrap().ativa;
    Ok(json!({
        "contas": contas, "ativa": ativa, "max": banco::MAX_CONTAS,
        "geracoes": *s.geracoes.lock().unwrap(), "abertas": memoria::abertas(&app), "formato": s.preferencia("formato"), "memoria": s.preferencia("memoria"),
        "tema": s.preferencia("tema"), "fonte": s.preferencia("fonte"), "idioma": s.preferencia("idioma"),
        "foco": s.preferencia("foco") == "sim", "atualizacao": crate::atualizacao::ver(&s), "atualizar": s.preferencia("atualizar"),
    }))
}

pub fn ir_para(app: &AppHandle, id: i64) -> R<()> {
    let s = app.state::<App>();
    let _vez = s.troca.lock().unwrap();
    let conta = {
        let b = s.banco.lock().unwrap();
        let c = banco::contas(&b).map_err(falha)?.into_iter().find(|c| c.id == id).ok_or("conta")?;
        banco::definir(&b, "ativa", &id.to_string()).map_err(falha)?;
        c
    };
    let antes = std::mem::replace(&mut s.tela.lock().unwrap().ativa, id);
    let mudou = antes != id;
    // Quem chega na conta já vê o resultado: o sinal cumpriu o papel.
    if let Some(g) = s.geracoes.lock().unwrap().get_mut(&id) {
        g.pronta = false;
    }
    memoria::trocou(&s, antes, id);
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

/// Apaga contas, logins, prompts, histórico e preferências. O app reinicia e apaga antes de abrir qualquer tela.
#[tauri::command]
pub async fn apagar_tudo(app: AppHandle) -> R<()> {
    let s = app.state::<App>();
    crate::pastas::pedir_para_apagar(&s.dados).map_err(falha)?;
    s.atualizacao.esquecer();
    // No Mac as sessões ficam com o sistema, fora da pasta de dados.
    if cfg!(target_os = "macos") {
        let contas = banco::contas(&s.banco.lock().unwrap()).map_err(falha)?;
        for c in contas {
            memoria::fechar(&app, c.id).map_err(falha)?;
            navegador::apagar_sessao(&app, &c.perfil).await;
        }
    }
    app.request_restart();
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
    {
        let _vez = s.troca.lock().unwrap();
        memoria::fechar(&app, id).map_err(falha)?;
        s.saidas.lock().unwrap().remove(&id);
        s.geracoes.lock().unwrap().remove(&id);
        s.copias.lock().unwrap().esquecer(id);
    }
    let ativa = s.tela.lock().unwrap().ativa;
    let destino = if ativa != id { ativa } else { resto[0].id };
    ir_para(&app, destino)?;
    for _ in 0..5 {
        if navegador::apagar_sessao(&app, &conta.perfil).await {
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
    if !aberto {
        s.affinity.esquecer();
        s.visor.lock().unwrap().clear();
    }
    navegador::arrumar(&app);
}

/// Uma janela local por vez, e só a pedido da conta que está na tela.
pub fn reservar_modal(s: &App, conta: i64) -> R<()> {
    let mut t = s.tela.lock().unwrap();
    if t.ativa != conta || t.modal {
        return Err("ocupado");
    }
    t.modal = true;
    Ok(())
}

fn nas_contas(app: &AppHandle, script: &str) {
    for w in app.webviews().values().filter(|w| w.label().starts_with("conta-")) {
        let _ = w.eval(script);
    }
}

/// Fecha a página de uma conta para devolver memória. `false` pede confirmação.
#[tauri::command]
pub async fn liberar(app: AppHandle, id: i64, forcar: bool) -> R<bool> {
    let feito = memoria::liberar(&app, id, forcar)?;
    avisar_barra(&app);
    Ok(feito)
}

#[tauri::command]
pub fn definir(app: AppHandle, s: State<App>, chave: String, valor: String) -> R<()> {
    if !tudo::aceita(&chave, &valor) {
        return Err("acao");
    }
    aplicar_preferencia(&app, &s, &chave, &valor)?;
    avisar_barra(&app);
    Ok(())
}
/// Grava uma preferência já conferida e leva o efeito dela às páginas abertas.
pub fn aplicar_preferencia(app: &AppHandle, s: &App, chave: &str, valor: &str) -> R<()> {
    banco::definir(&s.banco.lock().unwrap(), chave, valor).map_err(falha)?;
    match chave {
        "idioma" => {
            // Os exemplos que vieram com o app acompanham o idioma. O que a pessoa mudou fica como está.
            let contas = {
                let b = s.banco.lock().unwrap();
                fabrica::traduzir(&b).and_then(|_| banco::contas(&b)).map_err(falha)?
            };
            contas.iter().for_each(|c| geracao::avisar(app, c.id));
            fotos::mudaram_etiquetas(app);
            app.webviews().values().filter(|w| w.label().starts_with("conta-")).for_each(|w| navegador::lembrar_lingua(s, w, valor));
            nas_contas(app, &format!("{}window.__multiPicsart?.linguaMudou();", navegador::script_textos(valor)));
        }
        "formato" => nas_contas(app, &navegador::script_formatos(s)),
        "blocosImagens" => geracao::avisar_painel(app),
        _ => {}
    }
    Ok(())
}

/// Modo foco: esconde os menus laterais do site em todas as contas. Vale para o botão da barra e o atalho na página.
#[tauri::command]
pub fn foco(app: AppHandle, s: State<App>, ligado: bool) -> R<()> {
    banco::definir(&s.banco.lock().unwrap(), "foco", if ligado { "sim" } else { "nao" }).map_err(falha)?;
    nas_contas(&app, &navegador::script_foco(&s));
    avisar_barra(&app);
    Ok(())
}

/// Largura do painel lateral, pela borda dele. Fica guardada como parte da janela, para crescer junto com ela.
/// Sem largura, volta à automática.
#[tauri::command]
pub fn painel_largura(app: AppHandle, s: State<App>, largura: Option<f64>, gravar: bool) -> R<()> {
    let total = navegador::janela(&app).and_then(|j| navegador::tamanho(&j)).ok_or("interno")?.width;
    let parte = largura.filter(|l| l.is_finite()).map(|l| navegador::largura_painel(total, Some(l / total)) / total);
    s.tela.lock().unwrap().parte = parte;
    if gravar {
        banco::definir(&s.banco.lock().unwrap(), "painel", &parte.map_or(String::new(), |p| format!("{p:.4}"))).map_err(falha)?;
    }
    navegador::arrumar(&app);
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
        "sistema": match std::env::consts::OS { "windows" => "Windows", "macos" => "macOS", _ => "Linux" },
        "tipo": if crate::atualizacao::instalada() { "instalado" } else if s.portatil { "portatil" } else { "local" },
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

/// Saldo de créditos que o próprio site acabou de mostrar.
#[tauri::command]
pub fn creditos(app: AppHandle, w: Webview, s: State<App>, saldo: i64, renova: Option<String>) -> R<()> {
    let id = conta_de(&w)?;
    if !(0..=1_000_000_000).contains(&saldo) {
        return Err("acao");
    }
    let renova = renova.filter(|r| r.len() <= 40 && r.chars().all(|c| c.is_ascii_alphanumeric() || "+-:. ".contains(c)));
    if banco::creditos(&s.banco.lock().unwrap(), id, saldo, renova.as_deref()).map_err(falha)? {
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

/// O número da entrega, ou as medidas quando o original já está guardado.
#[derive(Serialize)]
#[serde(untagged)]
pub enum Inicio {
    Entrega(u32),
    Pronto(Medidas),
}

#[tauri::command]
pub fn entrega_inicio(w: Webview, s: State<App>, url: String, nome: String, bytes: Option<u64>) -> R<Inicio> {
    com_entregas(&w, &s, |e, dono| match e.iniciar(dono, &url, &nome, bytes)? {
        Some(id) => Ok(Inicio::Entrega(id)),
        None => e.pronto(dono, &url).map(|o| Inicio::Pronto(medidas(&o, None).into())).ok_or("entrega"),
    })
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
impl From<(u32, u32)> for Medidas {
    fn from((largura, altura): (u32, u32)) -> Self {
        Medidas { largura, altura }
    }
}

#[tauri::command(async)]
pub fn entrega_fim(w: Webview, s: State<App>, id: u32) -> R<Medidas> {
    com_entregas(&w, &s, |e, dono| e.terminar(dono, id).map(|o| medidas(&o, None).into()))
}

#[tauri::command]
pub fn entrega_cancelar(w: Webview, s: State<App>, id: u32) -> R<()> {
    com_entregas(&w, &s, |e, dono| {
        e.cancelar(dono, id);
        Ok(())
    })
}

pub fn original(w: &Webview, s: &State<App>, url: &str) -> R<Arc<Original>> {
    com_entregas(w, s, |e, dono| e.pronto(dono, url).ok_or("entrega"))
}

#[tauri::command(async)]
pub fn copiar(app: AppHandle, w: Webview, s: State<App>, url: String, reducao: Option<Reducao>, previa: Option<String>) -> R<Medidas> {
    let conta = conta_de(&w)?;
    let o = original(&w, &s, &url)?;
    area::copiar(&app, &o, reducao)?;
    s.copias.lock().unwrap().guardar(conta, o.clone(), reducao, previa.filter(|p| crate::imagem::validar_url(p).is_ok()));
    crate::geracao::avisar_painel(&app);
    Ok(medidas(&o, reducao).into())
}

/// Grava onde a pessoa escolher, no formato pedido ou no preferido. `None` quando ela cancela;
/// senão, o nome do aviso a mostrar.
#[tauri::command]
pub async fn baixar(
    app: AppHandle, w: Webview, s: State<'_, App>, url: String, formato: Option<Formato>, reducao: Option<Reducao>,
) -> R<Option<&'static str>> {
    let o = original(&w, &s, &url)?;
    let preferido = || {
        let p = s.preferencia("formato");
        Formato::de(&if p == "ultimo" { s.preferencia("ultimoFormato") } else { p })
    };
    let f = formato.or_else(preferido).unwrap_or(Formato::Original);
    f.cabe(&o, reducao)?;
    let ext = f.extensao(&o);
    let mut nome = o.nome.rsplit_once('.').map_or(o.nome.as_str(), |(n, _)| n).to_owned();
    // A medida no nome evita gravar por cima do original.
    if reducao.is_some() {
        let (l, a) = medidas(&o, reducao);
        nome += &format!(" {l}x{a}");
    }
    let mut d = rfd::AsyncFileDialog::new().set_file_name(format!("{nome}.{ext}")).add_filter(ext.to_uppercase(), &[ext]);
    if let Some(j) = navegador::janela(&app) {
        d = d.set_parent(&j);
    }
    let Some(destino) = d.save_file().await else { return Ok(None) };
    let destino = destino.path().to_owned();
    if f != Formato::Original || reducao.is_some() {
        let frase = if reducao.is_some() { "reduzindo" } else { "convertendo" };
        let _ = w.eval(format!("window.__multiPicsart?.aviso('{frase}','espera')"));
    }
    let aviso = tauri::async_runtime::spawn_blocking(move || {
        let feito = f.converter(&o, reducao)?;
        let (bytes, aviso) = feito.as_ref().map_or((&o.bytes, Aviso::Nenhum), |(b, a)| (b, *a));
        gravar(&destino, bytes).map_err(|e| {
            falha(e);
            "gravar"
        })?;
        Ok::<_, &'static str>(aviso)
    })
    .await
    .map_err(falha)??;
    if reducao.is_none() {
        let usado = serde_json::to_value(f).map_err(falha)?;
        banco::definir(&s.banco.lock().unwrap(), "ultimoFormato", usado.as_str().unwrap_or_default()).map_err(falha)?;
        nas_contas(&app, &navegador::script_formatos(&s));
    }
    Ok(Some(match aviso {
        Aviso::Nenhum => "salvo",
        Aviso::FundoBranco => "salvoBranco",
        Aviso::OitoBits => "salvoOito",
    }))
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
        #[cfg(target_os = "linux")]
        let j = match j.gtk_window() {
            Ok(j) => j,
            Err(e) => {
                falha(e);
                return;
            }
        };
        let r = drag::start_drag(&j, drag::DragItem::Files(vec![arquivo]), icone, |_, _| {}, Default::default());
        if let Err(e) = r {
            falha(e);
        }
    })
    .map_err(falha)
}

/// Fora do Windows o próprio sistema cancela o arrasto que começa sem o botão apertado.
#[cfg(not(windows))]
fn botao_apertado() -> bool {
    true
}

#[cfg(windows)]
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
