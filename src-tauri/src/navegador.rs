//! Janela, barra e as telas do site: uma por conta, cada uma com o próprio perfil do WebView2.
use crate::{banco::Conta, imagem::url_picsart, App};
use tauri::{
    webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder},
    AppHandle, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl, Window,
};

pub const ALTURA_BARRA: f64 = 60.0;
const PAINEL_MINIMO: f64 = 360.0;
/// Abaixo disto o site troca para o desenho de celular.
const SITE_MINIMO: f64 = 640.0;
const INICIO: &str = "https://picsart.com/ai-playground/app";

pub fn rotulo(id: i64) -> String {
    format!("conta-{id}")
}

pub fn janela(app: &AppHandle) -> Option<Window> {
    app.get_window("principal")
}

/// Janela sem moldura do sistema: a barra do app faz esse papel.
pub fn criar_janela(app: &AppHandle) -> tauri::Result<()> {
    let j = tauri::window::WindowBuilder::new(app, "principal")
        .title(app.package_info().name.clone())
        .inner_size(1280.0, 820.0)
        .min_inner_size(860.0, 560.0)
        .center()
        .decorations(false)
        .shadow(true)
        .build()?;
    let barra = WebviewBuilder::new("barra", WebviewUrl::App("index.html".into()))
        .data_directory(app.state::<App>().dados.join("navegador"))
        .disable_drag_drop_handler();
    j.add_child(barra, LogicalPosition::new(0.0, 0.0), LogicalSize::new(1280.0, ALTURA_BARRA))?;
    arrumar(app);
    Ok(())
}

/// Tamanho de dentro da janela. Nada quando ela está minimizada.
pub fn tamanho(j: &Window) -> Option<LogicalSize<f64>> {
    let t = j.inner_size().ok()?;
    (t.width > 0 && t.height > 0).then_some(t.to_logical(j.scale_factor().ok()?))
}

/// Largura do painel: a parte da janela que a pessoa escolheu ou, sem escolha, pouco mais de um quinto dela.
pub fn largura_painel(janela: f64, parte: Option<f64>) -> f64 {
    let quer = parte.map_or((janela * 0.21).min(720.0), |p| janela * p);
    quer.clamp(PAINEL_MINIMO, (janela - SITE_MINIMO).max(PAINEL_MINIMO)).round()
}

/// Reposiciona tudo. Com um painel aberto, a barra ocupa a janela e o site fica escondido.
pub fn arrumar(app: &AppHandle) {
    let Some(j) = janela(app) else { return };
    let Some(t) = tamanho(&j) else { return };
    let crate::Tela { ativa, modal, lateral, abrindo, parte } = app.state::<App>().tela.lock().unwrap().clone();
    // Com um painel aberto, ou a conta ainda abrindo, a barra ocupa a janela inteira.
    let modal = modal || abrindo.contains(&rotulo(ativa));
    let altura = (t.height - ALTURA_BARRA).max(1.0);
    let painel = largura_painel(t.width, parte);
    let largura = if lateral { t.width - painel } else { t.width };
    for w in j.webviews() {
        if w.label() == "barra" {
            let _ = w.set_size(LogicalSize::new(t.width, if modal { t.height } else { ALTURA_BARRA }));
            continue;
        }
        if w.label() == "painel" {
            let _ = w.set_position(LogicalPosition::new(largura, ALTURA_BARRA));
            let _ = w.set_size(LogicalSize::new(painel, altura));
            let _ = if lateral && !modal { w.show() } else { w.hide() };
            continue;
        }
        if w.label() == rotulo(ativa) && !modal {
            let _ = w.set_position(LogicalPosition::new(0.0, ALTURA_BARRA));
            let _ = w.set_size(LogicalSize::new(largura, altura));
            let _ = w.show();
            memoria(&w, false);
        } else {
            let _ = w.hide();
            memoria(&w, w.label() != rotulo(ativa));
        }
    }
}

/// Mostra uma janela local do app por cima do site. O lugar já foi reservado em `reservar_modal`.
pub fn mostrar_modal(app: &AppHandle, funcao: &str) -> Result<(), &'static str> {
    arrumar(app);
    let b = app.get_webview("barra").ok_or("interno")?;
    b.set_focus().and_then(|_| b.eval(format!("window.{funcao}?.()"))).map_err(crate::comandos::falha)
}

/// Mostra o painel ao lado do site, na aba pedida. Ele só existe depois do primeiro uso.
pub fn abrir_painel(app: &AppHandle, aba: &str) -> tauri::Result<()> {
    let Some(j) = janela(app) else { return Ok(()) };
    if let Some(w) = app.get_webview("painel") {
        w.eval(format!("window.abrirAba?.('{aba}')"))?;
    } else {
        let b = WebviewBuilder::new("painel", WebviewUrl::App(format!("painel.html#{aba}").into()))
            .data_directory(app.state::<App>().dados.join("navegador"))
            .disable_drag_drop_handler();
        j.add_child(b, LogicalPosition::new(0.0, ALTURA_BARRA), LogicalSize::new(PAINEL_MINIMO, 600.0))?;
    }
    arrumar(app);
    if let Some(w) = app.get_webview("painel") {
        w.set_focus()?;
    }
    Ok(())
}

/// Conta parada devolve memória, mas a página segue rodando: uma geração em andamento termina.
fn memoria(w: &Webview, baixa: bool) {
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use windows_core::Interface;
    let _ = w.with_webview(move |p| {
        let nivel = if baixa { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
        // SAFETY: chamada COM na linha principal, com o controlador vivo dado pelo Tauri.
        unsafe {
            if let Ok(w19) = p.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_19>()) {
                let _ = w19.SetMemoryUsageTargetLevel(nivel);
            }
        }
    });
}

/// Formato do botão Download e o último usado, para a página mostrar.
pub fn script_formatos(s: &App) -> String {
    let j = |c| serde_json::Value::from(s.preferencia(c));
    let padrao = if s.preferencia("formato") == "ultimo" { j("ultimoFormato") } else { j("formato") };
    format!("window.__multiPicsart?.formatos({padrao},{});", j("ultimoFormato"))
}

/// Modo foco ligado ou não.
pub fn script_foco(s: &App) -> String {
    format!("window.__multiPicsart?.foco({});", s.preferencia("foco") == "sim")
}

/// Texto que ajusta a página ao idioma escolhido.
pub fn script_textos(idioma: &str) -> String {
    format!(
        "window.__multiPicsart?.textos({},{});",
        include_str!("../../ui/textos.json"),
        serde_json::to_string(idioma).unwrap_or_else(|_| "\"sistema\"".into())
    )
}

/// Idioma que o site lê ao abrir: o mesmo do app.
fn script_lingua(idioma: &str) -> String {
    format!("window.__multiPicsart?.lingua({});", serde_json::to_string(idioma).unwrap_or_else(|_| "\"sistema\"".into()))
}

/// Código que roda dentro do site: o desenho do carregamento e os textos já vão junto, para nada aparecer sem frase.
fn script_pagina(idioma: &str) -> String {
    let estrelas = include_str!("../../ui/estrelas.js").replace("export function", "function");
    let blocos = include_str!("../../ui/blocos.js").replace("export function", "function");
    let pagina = include_str!("../pagina.js").replace("/* ESTRELAS */", &estrelas).replace("/* BLOCOS */", &blocos);
    format!("{pagina}\nif (window.top === window) {{ {} }}", script_textos(idioma))
}

/// A página começou a chegar (ou demorou demais): sai o carregamento da barra e entra a tela da conta.
fn revelar(app: &AppHandle, nome: &str) {
    let ativa = {
        let s = app.state::<App>();
        let mut t = s.tela.lock().unwrap();
        let antes = t.abrindo.len();
        t.abrindo.retain(|n| n != nome);
        if t.abrindo.len() == antes {
            return;
        }
        rotulo(t.ativa) == nome && !t.modal
    };
    arrumar(app);
    if let Some(w) = app.get_webview(nome).filter(|_| ativa) {
        let _ = w.set_focus();
    }
}

/// Abre a tela da conta, se ainda não existir. Conta nunca clicada não gasta memória.
pub fn abrir_conta(app: &AppHandle, conta: &Conta) -> tauri::Result<()> {
    let nome = rotulo(conta.id);
    let Some(j) = janela(app) else { return Ok(()) };
    if app.get_webview(&nome).is_some() {
        return Ok(());
    }
    let perfil: [u8; 16] = crate::perfil_bytes(&conta.perfil).ok_or(tauri::Error::WebviewNotFound)?;
    app.state::<App>().tela.lock().unwrap().abrindo.push(nome.clone());
    let (app2, nome3) = (app.clone(), nome.clone());
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(20));
        revelar(&app2, &nome3);
    });
    let (a1, a2) = (app.clone(), app.clone());
    let nome2 = nome.clone();
    let b = WebviewBuilder::new(&nome, WebviewUrl::External(INICIO.parse().expect("endereço fixo")))
        .data_directory(app.state::<App>().dados.join("navegador"))
        .profile_identifier(perfil)
        .disable_drag_drop_handler()
        .initialization_script(script_pagina(&app.state::<App>().preferencia("idioma")))
        .on_navigation(move |u| {
            if url_picsart(u) || u.as_str() == "about:blank" {
                return true;
            }
            abrir_fora(&a1, &nome2, u);
            false
        })
        .on_new_window(move |u, _| {
            if url_picsart(&u) {
                if let Some(w) = a2.get_webview(&nome) {
                    let _ = w.navigate(u);
                }
            } else {
                abrir_fora(&a2, &nome, &u);
            }
            NewWindowResponse::Deny
        })
        .on_page_load(|w, p| {
            let app = w.app_handle();
            let s = app.state::<App>();
            if p.event() == PageLoadEvent::Started {
                s.entregas.lock().unwrap().abandonar(w.label());
                // Fora desta chamada: mexer nas telas de dentro dela pode travar no Windows.
                let (app, nome) = (app.clone(), w.label().to_string());
                std::thread::spawn(move || revelar(&app, &nome));
                // Antes de o site desenhar os menus.
                let _ = w.eval(script_lingua(&s.preferencia("idioma")));
                let _ = w.eval(script_foco(&s));
            } else {
                let _ = w.eval(script_textos(&s.preferencia("idioma")));
                let _ = w.eval(script_formatos(&s));
                let _ = w.eval(script_foco(&s));
            }
        });
    j.add_child(b, LogicalPosition::new(0.0, ALTURA_BARRA), LogicalSize::new(800.0, 600.0))?;
    Ok(())
}

/// Entrada com Google e afins não funciona em navegador embutido: avisa. Outro site abre no navegador do PC.
fn abrir_fora(app: &AppHandle, conta: &str, u: &Url) {
    let host = u.host_str().unwrap_or("");
    let login = ["accounts.google.com", "appleid.apple.com", "www.facebook.com", "m.facebook.com"].contains(&host)
        && ["oauth", "auth", "dialog", "signin", "login"].iter().any(|p| u.path().to_lowercase().contains(p));
    if login {
        if let Some(w) = app.get_webview(conta) {
            let _ = w.eval("window.__multiPicsart?.aviso('loginExterno','erro')");
        }
    } else if u.scheme() == "https" {
        let _ = webbrowser::open(u.as_str());
    }
}

#[cfg(test)]
mod testes {
    #[test]
    fn painel_cresce_com_a_janela_e_deixa_lugar_para_o_site() {
        let l = super::largura_painel;
        assert_eq!([l(860.0, None), l(1280.0, None), l(2800.0, None), l(5120.0, None)], [360.0, 360.0, 588.0, 720.0]);
        assert_eq!([l(1280.0, Some(0.9)), l(5120.0, Some(0.3)), l(2000.0, Some(0.01))], [640.0, 1536.0, 360.0]);
    }
    #[test]
    fn a_pagina_leva_as_estrelas_e_os_textos() {
        let s = super::script_pagina("pt-BR");
        assert!(s.contains("function estrelas(mini = false)") && s.contains("function trocarBloco(") && !s.contains("ESTRELAS */") && !s.contains("BLOCOS */") && !s.contains("export function"));
        assert!(s.contains("window.__multiPicsart?.textos("));
    }
}
