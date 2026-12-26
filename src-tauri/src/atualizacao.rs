//! Versões novas: procura no repositório, baixa conferindo a assinatura e aplica quando o app fecha.
//! Só existe na build publicada (`MP_PUBLICADA` na compilação) e com a chave pública em `atualizacao.pub`.
use crate::{banco, comandos::{avisar_barra, R}, App};
use serde::Serialize;
use serde_json::{json, Value};
#[cfg(windows)]
use std::path::Path;
use std::{
    path::PathBuf,
    sync::{atomic::{AtomicBool, Ordering}, Mutex},
    time::{Duration, SystemTime},
};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};

/// O endereço do repositório fica num lugar só: o campo `repository` do Cargo.toml.
const REPOSITORIO: &str = env!("CARGO_PKG_REPOSITORY");
const CHAVE: &str = include_str!("../atualizacao.pub");
const PUBLICADA: bool = option_env!("MP_PUBLICADA").is_some();
/// Instalador que acompanha a versão instalada: a presença dele diz que tipo de cópia é esta.
#[cfg(windows)]
const DESINSTALADOR: &str = "Desinstalar.exe";

#[derive(Clone, Copy, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
enum Fase {
    #[default]
    Parada,
    Procurando,
    EmDia,
    Nova,
    Baixando,
    Pronta,
    Falhou,
}

#[derive(Default)]
pub struct Atualizacao {
    /// Etapa e porcentagem do download.
    fase: Mutex<(Fase, u8)>,
    nova: Mutex<Option<Update>>,
    /// Versão que não terminou de entrar na última vez.
    incompleta: Mutex<Option<String>>,
    /// Abrir de novo depois de aplicar: só quando a pessoa pede.
    abrir: AtomicBool,
}

impl Atualizacao {
    /// Desiste da versão que ia entrar ao fechar.
    pub fn esquecer(&self) {
        *self.nova.lock().unwrap() = None;
    }
    fn fase(&self) -> Fase {
        self.fase.lock().unwrap().0
    }
    /// Passa para a etapa seguinte só se estiver numa das esperadas: dois pedidos juntos viram um.
    fn passar(&self, de: &[Fase], para: Fase) -> bool {
        let mut f = self.fase.lock().unwrap();
        let pode = de.contains(&f.0);
        if pode {
            *f = (para, 0);
        }
        pode
    }
}

struct Origem {
    lista: String,
    /// Só vale arquivo que venha deste endereço.
    arquivos: String,
    chave: String,
}

/// De onde vêm as versões. Trocar de serviço é trocar os dois endereços daqui.
/// No GitHub, `latest` é sempre a última release publicada: rascunhos e pré-lançamentos ficam de fora.
fn origem() -> Option<Origem> {
    // O programa do Mac é montado pelo GitHub depois da publicação, sem a chave que assina: lá, a versão nova se baixa na página.
    if cfg!(target_os = "macos") {
        return None;
    }
    // Nos testes, um servidor local e uma chave criada na hora. Isto não existe na build de entrega.
    #[cfg(debug_assertions)]
    if let (Ok(de), Ok(chave)) = (std::env::var("MP_ATUALIZAR_DE"), std::env::var("MP_ATUALIZAR_CHAVE")) {
        return Some(Origem { lista: format!("{de}/latest.json"), arquivos: format!("{de}/"), chave });
    }
    let chave = CHAVE.trim();
    (PUBLICADA && !chave.is_empty()).then(|| Origem {
        lista: format!("{REPOSITORIO}/releases/latest/download/latest.json"),
        arquivos: format!("{REPOSITORIO}/releases/download/"),
        chave: chave.into(),
    })
}

#[cfg(windows)]
fn programa() -> PathBuf {
    std::env::current_exe().unwrap_or_default()
}

/// Instalada pelo instalador, e não uma cópia portátil.
pub fn instalada() -> bool {
    #[cfg(windows)]
    return programa().with_file_name(DESINSTALADOR).is_file();
    #[cfg(not(windows))]
    false
}

/// Nome desta plataforma e deste tipo de cópia no `latest.json`.
fn alvo() -> String {
    let base = tauri_plugin_updater::target().unwrap_or_default();
    if cfg!(windows) && !instalada() { format!("{base}-portable") } else { base }
}

fn pasta(s: &App) -> PathBuf {
    s.dados.join("atualizacao")
}

/// O que a tela mostra. Nulo quando esta cópia não procura versões.
pub fn ver(s: &App) -> Value {
    if origem().is_none() {
        return Value::Null;
    }
    let (fase, porcento) = *s.atualizacao.fase.lock().unwrap();
    let nova = s.atualizacao.nova.lock().unwrap();
    json!({
        "atual": env!("CARGO_PKG_VERSION"), "fase": fase, "porcento": porcento, "versao": nova.as_ref().map(|u| &u.version), "notas": nova.as_ref().and_then(|u| u.body.as_ref()),
        "procurou": banco::preferencia(&s.banco.lock().unwrap(), "procurou").ok().flatten().and_then(|v| v.parse::<u64>().ok()),
        "incompleta": *s.atualizacao.incompleta.lock().unwrap(),
    })
}

async fn procurar(app: &AppHandle) {
    use Fase::*;
    let s = app.state::<App>();
    let Some(o) = origem() else { return };
    if !s.atualizacao.passar(&[Parada, EmDia, Nova, Falhou], Procurando) {
        return;
    }
    avisar_barra(app);
    let achada = achar(app, &o).await;
    if let Err(e) = &achada {
        eprintln!("atualização: {e}");
    } else {
        let agora = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_millis();
        let _ = banco::definir(&s.banco.lock().unwrap(), "procurou", &agora.to_string());
    }
    let fase = match &achada {
        Ok(Some(_)) => Nova,
        Ok(None) => EmDia,
        Err(_) => Falhou,
    };
    *s.atualizacao.nova.lock().unwrap() = achada.ok().flatten();
    s.atualizacao.passar(&[Procurando], fase);
    avisar_barra(app);
}

async fn achar(app: &AppHandle, o: &Origem) -> Result<Option<Update>, String> {
    use tauri_plugin_updater::Error;
    let texto = |e: Error| e.to_string();
    // Sem limite para o download inteiro, que numa internet lenta demora: só para a conexão parada.
    let u = app
        .updater_builder()
        .pubkey(&o.chave)
        .endpoints(vec![o.lista.parse().map_err(|_| "endereço")?])
        .map_err(texto)?
        .target(alvo())
        .configure_client(|c| c.connect_timeout(Duration::from_secs(15)).read_timeout(Duration::from_secs(30)))
        .build()
        .map_err(texto)?;
    match u.check().await {
        Ok(Some(u)) if !u.download_url.as_str().starts_with(&o.arquivos) => Err(format!("arquivo de outro endereço: {}", u.download_url)),
        // Há versão nova, mas não para esta plataforma ou este tipo de cópia.
        Err(Error::TargetNotFound(_) | Error::TargetsNotFound(_)) => Ok(None),
        // Nenhuma versão publicada ainda, ou só pré-lançamentos: o endereço não existe.
        Err(Error::ReleaseNotFound) => Ok(None),
        r => r.map_err(texto),
    }
}

async fn baixar(app: &AppHandle) {
    use Fase::*;
    let s = app.state::<App>();
    if !s.atualizacao.passar(&[Nova], Baixando) {
        return;
    }
    let Some(nova) = s.atualizacao.nova.lock().unwrap().clone() else { return };
    avisar_barra(app);
    let mut feito = 0;
    let andou = |n: usize, total: Option<u64>| {
        feito += n as u64;
        let p = (feito * 100 / total.unwrap_or(u64::MAX).max(1)).min(100) as u8;
        let mostrar = {
            let mut f = s.atualizacao.fase.lock().unwrap();
            let muda = p / 5 != f.1 / 5;
            if muda {
                f.1 = p;
            }
            muda
        };
        if mostrar {
            avisar_barra(app);
        }
    };
    // `download` só devolve os bytes depois de conferir a assinatura e a versão assinada.
    let r = match nova.download(andou, || {}).await {
        Ok(bytes) => std::fs::create_dir_all(pasta(&s)).and_then(|_| std::fs::write(pasta(&s).join("pacote"), bytes)).map_err(|e| e.to_string()),
        Err(e) => Err(e.to_string()),
    };
    if let Err(e) = &r {
        eprintln!("atualização: {e}");
    }
    s.atualizacao.passar(&[Baixando], if r.is_ok() { Pronta } else { Falhou });
    avisar_barra(app);
}

/// Ao abrir: limpa o que sobrou da troca anterior e, com o app já em uso, procura versão nova.
pub fn vigiar(app: AppHandle) {
    let s = app.state::<App>();
    {
        let b = s.banco.lock().unwrap();
        let tentada = banco::preferencia(&b, "atualizando").ok().flatten().unwrap_or_default();
        if !tentada.is_empty() {
            let _ = banco::definir(&b, "atualizando", "");
            if tentada != app.package_info().version.to_string() {
                *s.atualizacao.incompleta.lock().unwrap() = Some(tentada);
            }
        }
    }
    tauri::async_runtime::spawn(async move {
        let espera = if cfg!(debug_assertions) { 2 } else { 20 };
        let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(Duration::from_secs(espera))).await;
        let s = app.state::<App>();
        // Só agora: o instalador que abriu esta versão já saiu. Se a pessoa já mandou procurar, a pasta pode ter a versão nova.
        if s.atualizacao.passar(&[Fase::Parada], Fase::Procurando) {
            let _ = std::fs::remove_dir_all(pasta(&s));
            s.atualizacao.passar(&[Fase::Procurando], Fase::Parada);
        }
        #[cfg(windows)]
        for sobra in ["novo", "antigo"] {
            let _ = std::fs::remove_file(vizinho(&programa(), sobra));
        }
        procurar(&app).await;
        if s.preferencia("atualizar") == "sim" {
            baixar(&app).await;
        }
    });
}

#[cfg(windows)]
fn vizinho(exe: &Path, fim: &str) -> PathBuf {
    let mut n = exe.file_name().unwrap_or_default().to_os_string();
    n.push(format!(".{fim}"));
    exe.with_file_name(n)
}

/// Troca o programa portátil pelo do pacote. O que está aberto pode mudar de nome, mas não pode ser apagado.
#[cfg(windows)]
fn trocar_portatil(exe: &Path, pacote: &[u8]) -> Result<(), String> {
    use std::io::Read;
    let texto = |e: std::io::Error| e.to_string();
    let mut z = zip::ZipArchive::new(std::io::Cursor::new(pacote)).map_err(|e| e.to_string())?;
    // O Windows grava os nomes do zip com barra invertida; os outros programas, com a normal.
    let nome = z.file_names().flatten().find(|n| n.rsplit(['/', '\\']).next() == Some("Multi PicsArt.exe")).ok_or("pacote sem o programa")?.into_owned();
    let mut novo = Vec::new();
    z.by_name(&nome).map_err(|e| e.to_string())?.read_to_end(&mut novo).map_err(texto)?;
    let (de, antigo) = (vizinho(exe, "novo"), vizinho(exe, "antigo"));
    let _ = std::fs::remove_file(&antigo);
    std::fs::write(&de, novo).map_err(texto)?;
    std::fs::rename(exe, &antigo).map_err(texto)?;
    std::fs::rename(&de, exe).map_err(|e| {
        let _ = std::fs::rename(&antigo, exe);
        e.to_string()
    })
}

/// Aplica com a janela já fechada, para nunca interromper o trabalho. `true` quando este processo é que abre de novo.
fn aplicar(s: &App, nova: &Update, abrir: bool) -> Result<bool, String> {
    let pacote = pasta(s).join("pacote");
    let bytes = std::fs::read(&pacote).map_err(|e| e.to_string())?;
    #[cfg(windows)]
    {
        // Entre o download e agora o arquivo ficou no disco: confere outra vez.
        nova.verify(&bytes).map_err(|e| e.to_string())?;
        if !instalada() {
            return trocar_portatil(&programa(), &bytes).map(|_| abrir);
        }
        let instalador = pacote.with_file_name("Setup.exe");
        std::fs::rename(&pacote, &instalador).map_err(|e| e.to_string())?;
        let mut destino = std::ffi::OsString::from("/D=");
        destino.push(programa().parent().unwrap_or(Path::new("")));
        let mut c = std::process::Command::new(instalador);
        c.args(["/S", "/atualizar"]).arg(destino);
        if abrir {
            c.arg("/abrir");
        }
        c.spawn().map(|_| false).map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    nova.install(bytes).map(|_| abrir).map_err(|e| e.to_string())
}

/// A janela fechou: hora de trocar o programa, se houver versão pronta.
pub fn ao_fechar(app: &AppHandle) {
    let s = app.state::<App>();
    let a = &s.atualizacao;
    let Some(nova) = a.nova.lock().unwrap().clone().filter(|_| a.fase() == Fase::Pronta) else { return };
    let _ = banco::definir(&s.banco.lock().unwrap(), "atualizando", &nova.version);
    let abrir = a.abrir.load(Ordering::Relaxed);
    let reabrir = aplicar(&s, &nova, abrir).unwrap_or_else(|e| {
        eprintln!("atualização: {e}");
        abrir // não deu, mas quem pediu para reiniciar recebe o app de volta
    });
    if reabrir {
        app.request_restart();
    }
}

#[tauri::command]
pub async fn atualizacao_procurar(app: AppHandle) -> R<()> {
    procurar(&app).await;
    if app.state::<App>().preferencia("atualizar") == "sim" {
        baixar(&app).await;
    }
    Ok(())
}

/// Botão Atualizar: baixa, se ainda falta, ou fecha, troca e abre de novo.
#[tauri::command]
pub async fn atualizacao_aplicar(app: AppHandle, s: State<'_, App>) -> R<()> {
    if s.atualizacao.fase() != Fase::Pronta {
        baixar(&app).await;
        return Ok(());
    }
    s.atualizacao.abrir.store(true, Ordering::Relaxed);
    crate::navegador::janela(&app).ok_or("interno")?.close().map_err(|_| "interno")
}

#[cfg(all(test, windows))]
mod testes {
    use super::*;
    use std::io::Write;

    fn pacote(nome: &str) -> Vec<u8> {
        let mut z = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        z.start_file(nome, zip::write::SimpleFileOptions::default()).unwrap();
        z.write_all(b"novo").unwrap();
        z.finish().unwrap().into_inner()
    }

    #[test]
    fn portatil_troca_so_o_programa() {
        let d = std::env::temp_dir().join(format!("mp-troca-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let exe = d.join("Meu PicsArt.exe");
        std::fs::write(&exe, "velho").unwrap();
        // Pacote errado ou estragado: nada muda.
        assert!(trocar_portatil(&exe, b"nada").is_err());
        assert!(trocar_portatil(&exe, &pacote("outro/coisa.exe")).is_err());
        assert_eq!(std::fs::read(&exe).unwrap(), b"velho");
        assert_eq!(std::fs::read_dir(&d).unwrap().count(), 1);
        // Uma sobra de antes não atrapalha.
        std::fs::write(vizinho(&exe, "antigo"), "x").unwrap();
        trocar_portatil(&exe, &pacote("Multi PicsArt\\Multi PicsArt.exe")).unwrap();
        assert_eq!(std::fs::read(&exe).unwrap(), b"novo");
        assert_eq!(std::fs::read(vizinho(&exe, "antigo")).unwrap(), b"velho");
        trocar_portatil(&exe, &pacote("Multi PicsArt/Multi PicsArt.exe")).unwrap();
        assert_eq!(std::fs::read(vizinho(&exe, "antigo")).unwrap(), b"novo");
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn dois_pedidos_viram_um() {
        let a = Atualizacao::default();
        assert!(a.passar(&[Fase::Parada], Fase::Procurando));
        assert!(!a.passar(&[Fase::Parada, Fase::EmDia], Fase::Procurando));
    }

    #[test]
    fn build_de_desenvolvimento_nao_procura() {
        assert!(PUBLICADA || origem().is_none());
        assert!(REPOSITORIO.starts_with("https://github.com/giosepeluiz/"));
    }
}
