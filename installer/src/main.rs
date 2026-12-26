#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Instalador do Multi PicsArt. Com janela, ou silencioso:
//!   Setup.exe /S [/D=pasta]                 instala (0 = certo, 1 = erro, 2 = app aberto)
//!   Setup.exe /S /atualizar [/abrir]        pedido pelo próprio app: espera ele sair, atualiza e, com /abrir, abre de novo
//!   "Desinstalar.exe" --desinstalar [/S]   desinstala e mantém os dados

mod motor;

use motor::{Conteudo, Opcoes};
use serde::Deserialize;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};

static CONTEUDO: Conteudo = Conteudo {
    exe: include_bytes!("../payload/multi-picsart.exe"),
    sha256: include_str!("../payload/multi-picsart.exe.sha256"),
    licenca: include_str!("../payload/LICENSE"),
    terceiros: include_str!("../payload/THIRD-PARTY-LICENSES.md"),
};

struct Estado {
    desinstalar: Option<PathBuf>,
    instalado: Mutex<Option<PathBuf>>,
    desistir: AtomicBool,
    ocupado: AtomicBool,
}

fn registro(linha: &str) {
    use std::io::Write;
    let p = std::env::temp_dir().join("multi-picsart-instalador.log");
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(p) {
        let _ = writeln!(f, "{} {linha}", env!("VERSAO"));
    }
}

#[tauri::command]
fn info(e: State<Estado>) -> Result<Value, String> {
    Ok(json!({
        "versao": env!("VERSAO"), "desinstalar": e.desinstalar.is_some(), "licenca": CONTEUDO.licenca,
        "destino": e.desinstalar.clone().map_or_else(motor::destino_padrao, Ok)?, "anterior": motor::instalado().map(|(_, v)| v), "dados": motor::ha_dados(),
    }))
}

#[tauri::command]
async fn escolher_pasta(atual: PathBuf) -> Option<PathBuf> {
    let p = rfd::AsyncFileDialog::new().set_directory(atual).pick_folder().await?;
    motor::destino_seguro(p.path()).ok()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Pedido {
    destino: PathBuf,
    menu: bool,
    ambiente: bool,
    apagar_dados: bool,
}

#[tauri::command]
async fn instalar(app: AppHandle, e: State<'_, Estado>, pedido: Pedido) -> Result<(), String> {
    let a = app.clone();
    e.ocupado.store(true, Ordering::Relaxed);
    let r = tauri::async_runtime::spawn_blocking(move || {
        motor::instalar(&CONTEUDO, &Opcoes { destino: pedido.destino, menu: pedido.menu, ambiente: pedido.ambiente, apagar_dados: pedido.apagar_dados, atualizacao: false }, &|p| {
            let _ = a.emit("progresso", p);
        })
    })
    .await;
    e.ocupado.store(false, Ordering::Relaxed);
    let r = r.map_err(|e| e.to_string())?;
    registro(&format!("instalar: {:?}", r.as_ref().map(|_| "ok")));
    *e.instalado.lock().unwrap() = Some(r?);
    Ok(())
}

/// A pasta onde está o programa: a que vai ser desinstalada, ou o destino escolhido.
fn pasta_do_app(e: &Estado, destino: &std::path::Path) -> Result<PathBuf, String> {
    e.desinstalar.clone().map_or_else(|| motor::destino_seguro(destino), Ok)
}

#[tauri::command]
fn aberta(e: State<Estado>, destino: PathBuf) -> bool {
    pasta_do_app(&e, &destino).is_ok_and(|d| motor::em_uso(&d))
}

#[tauri::command]
async fn fechar_app(app: AppHandle, e: State<'_, Estado>, destino: PathBuf) -> Result<(), String> {
    let dir = pasta_do_app(&e, &destino)?;
    e.desistir.store(false, Ordering::Relaxed);
    let r = tauri::async_runtime::spawn_blocking(move || motor::fechar_app(&dir, &|| app.state::<Estado>().desistir.load(Ordering::Relaxed))).await.map_err(|e| e.to_string())?;
    registro(&format!("fechar: {r:?}"));
    r
}

#[tauri::command]
fn desistir(e: State<Estado>) {
    e.desistir.store(true, Ordering::Relaxed);
}

#[tauri::command]
async fn desinstalar(e: State<'_, Estado>, apagar_dados: bool) -> Result<(), String> {
    let dir = e.desinstalar.clone().ok_or("NAO_INSTALADO")?;
    let r = tauri::async_runtime::spawn_blocking(move || motor::desinstalar(&dir, apagar_dados)).await.map_err(|e| e.to_string())?;
    registro(&format!("desinstalar: {r:?}"));
    r
}

#[tauri::command]
fn terminar(app: AppHandle, e: State<Estado>, abrir: bool) {
    if let (true, Some(d)) = (abrir, e.instalado.lock().unwrap().as_ref()) {
        let _ = std::process::Command::new(d.join(motor::EXE)).current_dir(d).spawn();
    }
    app.exit(0);
}

/// O desinstalador não consegue apagar a si mesmo: passa para uma cópia temporária.
fn passar_para_temporario(dir: &std::path::Path, silencioso: bool) -> std::io::Result<()> {
    let copia = std::env::temp_dir().join(format!("multi-picsart-desinstalar-{}.exe", std::process::id()));
    std::fs::copy(std::env::current_exe()?, &copia)?;
    let mut c = std::process::Command::new(copia);
    c.arg("--desinstalar").arg(format!("--pasta={}", dir.display()));
    if silencioso {
        c.arg("/S");
    }
    c.spawn().map(|_| ())
}

/// Cópias temporárias de desinstalações anteriores que já terminaram.
fn limpar_temporarios() {
    for f in std::fs::read_dir(std::env::temp_dir()).into_iter().flatten().flatten() {
        let n = f.file_name().to_string_lossy().into_owned();
        if n.starts_with("multi-picsart-desinstalar-") && n.ends_with(".exe") {
            let _ = std::fs::remove_file(f.path());
        }
    }
    let _ = std::fs::remove_dir_all(pasta_da_tela());
}

/// O que o WebView guarda para desenhar a tela. Fica nos temporários, para não sobrar nada na pasta da pessoa.
fn pasta_da_tela() -> PathBuf {
    std::env::temp_dir().join("multi-picsart-instalador-tela")
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let tem = |x: &str| args.iter().any(|a| a.eq_ignore_ascii_case(x));
    let valor = |p: &str| args.iter().find_map(|a| a.strip_prefix(p)).map(PathBuf::from);
    let silencioso = tem("/S") || tem("--silent");
    let (atualizar, abrir) = (tem("/atualizar"), tem("/abrir"));
    limpar_temporarios();

    let mut alvo = None;
    if tem("--desinstalar") {
        match valor("--pasta=") {
            Some(p) => alvo = Some(p),
            None => {
                let dir = std::env::current_exe().ok().and_then(|p| p.parent().map(PathBuf::from)).unwrap_or_default();
                let ok = passar_para_temporario(&dir, silencioso).is_ok();
                std::process::exit(if ok { 0 } else { 1 });
            }
        }
    }
    if silencioso {
        let r = match &alvo {
            Some(d) => motor::desinstalar(d, false),
            None => valor("/D=").map_or_else(motor::destino_padrao, Ok).and_then(|destino| {
                if atualizar {
                    motor::esperar(&destino);
                }
                // Por cima de uma versão instalada, não recria atalhos que a pessoa apagou.
                let nova = motor::instalado().is_none();
                let r = motor::instalar(&CONTEUDO, &Opcoes { destino: destino.clone(), menu: nova, ambiente: false, apagar_dados: false, atualizacao: atualizar }, &|_| {}).map(|_| ());
                // Deu certo ou voltou ao que era: nos dois casos a pessoa recebe o app de volta.
                if abrir {
                    let _ = std::process::Command::new(destino.join(motor::EXE)).current_dir(&destino).spawn();
                }
                r
            }),
        };
        registro(&format!("silencioso: {r:?}"));
        std::process::exit(match r {
            Ok(()) => 0,
            Err(e) if e == "APP_ABERTA" => 2,
            Err(_) => 1,
        });
    }
    tauri::Builder::default()
        .setup(move |app| {
            app.manage(Estado { desinstalar: alvo, instalado: Mutex::new(None), desistir: AtomicBool::new(false), ocupado: AtomicBool::new(false) });
            tauri::WebviewWindowBuilder::new(app, "main", Default::default())
                .title("Multi PicsArt")
                .inner_size(880.0, 620.0)
                .resizable(false)
                .maximizable(false)
                .center()
                .data_directory(pasta_da_tela())
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![info, escolher_pasta, aberta, fechar_app, desistir, instalar, desinstalar, terminar])
        // No meio da troca dos arquivos a janela não fecha.
        .on_window_event(|w, e| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = e {
                if w.state::<Estado>().ocupado.load(Ordering::Relaxed) {
                    api.prevent_close();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o instalador");
}
