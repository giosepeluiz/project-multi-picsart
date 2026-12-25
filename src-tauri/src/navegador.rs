//! Janela, barra e as telas do site: uma por conta, cada uma com o próprio perfil do WebView2.
use crate::{banco::Conta, imagem::url_picsart, App};
use tauri::{
    webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder},
    AppHandle, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl, Window,
};

pub const ALTURA_BARRA: f64 = 60.0;
const LARGURA_PAINEL: f64 = 360.0;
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

/// Reposiciona tudo. Com um painel aberto, a barra ocupa a janela e o site fica escondido.
pub fn arrumar(app: &AppHandle) {
    let Some(j) = janela(app) else { return };
    let (Ok(t), Ok(escala)) = (j.inner_size(), j.scale_factor()) else { return };
    if t.width == 0 || t.height == 0 {
        return; // minimizada
    }
    let t = t.to_logical::<f64>(escala);
    let crate::Tela { ativa, modal, lateral } = app.state::<App>().tela.lock().unwrap().clone();
    let altura = (t.height - ALTURA_BARRA).max(1.0);
    let largura = if lateral { t.width - LARGURA_PAINEL } else { t.width };
    for w in j.webviews() {
        if w.label() == "barra" {
            let _ = w.set_size(LogicalSize::new(t.width, if modal { t.height } else { ALTURA_BARRA }));
            continue;
        }
        if w.label() == "painel" {
            let _ = w.set_position(LogicalPosition::new(largura, ALTURA_BARRA));
            let _ = w.set_size(LogicalSize::new(LARGURA_PAINEL, altura));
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

/// Mostra o painel ao lado do site, na aba pedida. Ele só existe depois do primeiro uso.
pub fn abrir_painel(app: &AppHandle, aba: &str) -> tauri::Result<()> {
    let Some(j) = janela(app) else { return Ok(()) };
    if let Some(w) = app.get_webview("painel") {
        w.eval(format!("window.abrirAba?.('{aba}')"))?;
    } else {
        let b = WebviewBuilder::new("painel", WebviewUrl::App(format!("painel.html#{aba}").into()))
            .data_directory(app.state::<App>().dados.join("navegador"))
            .disable_drag_drop_handler();
        j.add_child(b, LogicalPosition::new(0.0, ALTURA_BARRA), LogicalSize::new(LARGURA_PAINEL, 600.0))?;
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

/// Texto que ajusta a página ao idioma escolhido.
pub fn script_textos(idioma: &str) -> String {
    format!(
        "window.__multiPicsart?.textos({},{});",
        include_str!("../../ui/textos.json"),
        serde_json::to_string(idioma).unwrap_or_else(|_| "\"sistema\"".into())
    )
}

/// Abre a tela da conta, se ainda não existir. Conta nunca clicada não gasta memória.
pub fn abrir_conta(app: &AppHandle, conta: &Conta) -> tauri::Result<()> {
    let nome = rotulo(conta.id);
    let Some(j) = janela(app) else { return Ok(()) };
    if app.get_webview(&nome).is_some() {
        return Ok(());
    }
    let perfil: [u8; 16] = crate::perfil_bytes(&conta.perfil).ok_or(tauri::Error::WebviewNotFound)?;
    let (a1, a2) = (app.clone(), app.clone());
    let nome2 = nome.clone();
    let b = WebviewBuilder::new(&nome, WebviewUrl::External(INICIO.parse().expect("endereço fixo")))
        .data_directory(app.state::<App>().dados.join("navegador"))
        .profile_identifier(perfil)
        .disable_drag_drop_handler()
        .initialization_script(include_str!("../pagina.js"))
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
            } else {
                let _ = w.eval(script_textos(&s.preferencia("idioma")));
                let _ = w.eval(script_formatos(&s));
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
