//! Visor: o original em pixels reais, ou dois lado a lado. As imagens saem da memória do app e nada vai para o disco.
use crate::{
    comandos::{conta_de, original, reservar_modal, R},
    navegador, App,
};
use serde_json::{json, Value};
use tauri::{ipc::Response, AppHandle, State, Webview};

#[tauri::command(async)]
pub fn visor_abrir(app: AppHandle, w: Webview, s: State<App>, urls: Vec<String>) -> R<()> {
    if !(1..=2).contains(&urls.len()) {
        return Err("acao");
    }
    let fotos = urls.iter().map(|u| original(&w, &s, u)).collect::<R<Vec<_>>>()?;
    reservar_modal(&s, conta_de(&w)?)?;
    *s.visor.lock().unwrap() = fotos;
    navegador::mostrar_modal(&app, "abrirVisor")
}

#[tauri::command]
pub fn visor_dados(s: State<App>) -> Vec<Value> {
    s.visor.lock().unwrap().iter().map(|o| json!({ "nome": o.nome, "bytes": o.bytes.len() })).collect()
}

/// O arquivo original, byte por byte: quem desenha é a tela local.
#[tauri::command(async)]
pub fn visor_imagem(s: State<App>, n: usize) -> R<Response> {
    let o = s.visor.lock().unwrap().get(n).cloned().ok_or("entrega")?;
    Ok(Response::new(o.bytes.clone()))
}
