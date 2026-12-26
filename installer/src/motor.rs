//! Instalar e desinstalar, sem interface: usado pela janela e pelo modo silencioso.

use sha2::{Digest, Sha256};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

/// Build de teste (MP_TESTE na compilação): outro nome no Windows e outra pasta de dados, para nunca tocar nos da pessoa.
const TESTE: bool = option_env!("MP_TESTE").is_some();
/// Nome da pasta, dos atalhos e da entrada em "Aplicativos instalados".
const NOME: &str = if TESTE { "Multi PicsArt Teste" } else { "Multi PicsArt" };
pub const EXE: &str = "Multi PicsArt.exe";
pub const DESINSTALADOR: &str = "Desinstalar.exe";
const LICENCA: &str = "LICENSE.txt";
const TERCEIROS: &str = "THIRD-PARTY-LICENSES.md";
/// Só isto é apagado ao desinstalar. Qualquer outro arquivo da pasta fica.
const ARQUIVOS: [&str; 4] = [EXE, LICENCA, TERCEIROS, DESINSTALADOR];
/// A mesma pasta de `src-tauri/src/pastas.rs`. É ela que a opção de apagar os dados remove.
const DADOS: &str = if TESTE { "MultiPicsArtTeste" } else { "MultiPicsArt" };

fn chave() -> String {
    format!(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{NOME}")
}

pub struct Conteudo<'a> {
    pub exe: &'a [u8],
    pub sha256: &'a str,
    pub licenca: &'a str,
    pub terceiros: &'a str,
}

/// Título da janela do programa, para pedir que feche.
const JANELA: &str = "Multi PicsArt";

pub struct Opcoes {
    pub destino: PathBuf,
    pub menu: bool,
    pub ambiente: bool,
    pub apagar_dados: bool,
    /// Pedido pelo app: nunca troca uma versão mais nova por esta.
    pub atualizacao: bool,
}

fn local() -> Result<PathBuf, String> {
    std::env::var_os("LOCALAPPDATA").map(PathBuf::from).filter(|p| p.is_absolute()).ok_or_else(|| "SEM_PASTA".into())
}

pub fn destino_padrao() -> Result<PathBuf, String> {
    Ok(instalado().map(|(p, _)| p).unwrap_or(local()?.join("Programs").join(NOME)))
}

/// Pasta e versão da instalação registada, se ainda existir.
pub fn instalado() -> Option<(PathBuf, String)> {
    let k = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).open_subkey(chave()).ok()?;
    let p = PathBuf::from(k.get_value::<String, _>("InstallLocation").ok()?);
    p.join(EXE).is_file().then(|| (p, k.get_value("DisplayVersion").unwrap_or_default()))
}

/// Nunca instalar solto no meio de arquivos de outros: pasta com conteúdo ganha uma subpasta com o nome do app.
pub fn destino_seguro(pedido: &Path) -> Result<PathBuf, String> {
    if !pedido.is_absolute() || pedido.components().any(|c| c.as_os_str() == "..") {
        return Err("DESTINO_INVALIDO".into());
    }
    if pedido.is_file() || na_nuvem(pedido) {
        return Err("DESTINO_INVALIDO".into());
    }
    let nossa = pedido.join(EXE).is_file();
    let ocupada = fs::read_dir(pedido).map(|mut d| d.next().is_some()).unwrap_or(false);
    let raiz = pedido.parent().is_none();
    Ok(if (ocupada && !nossa) || raiz { pedido.join(NOME) } else { pedido.to_path_buf() })
}

/// Pasta sincronizada troca arquivos em uso no meio da atualização: o programa não vai para lá.
fn na_nuvem(p: &Path) -> bool {
    const NUVENS: [&str; 6] = ["my drive", "meu drive", "o meu disco", "onedrive", "dropbox", "google drive"];
    p.components().any(|c| {
        let n = c.as_os_str().to_string_lossy().to_lowercase();
        NUVENS.iter().any(|x| n == *x || n.starts_with(&format!("{x} -")))
    })
}

/// Um executável em uso não se deixa abrir para escrita.
pub fn em_uso(dir: &Path) -> bool {
    let e = dir.join(EXE);
    e.is_file() && fs::OpenOptions::new().write(true).open(e).is_err()
}

/// Espera o programa sair sozinho, na atualização pedida por ele.
pub fn esperar(dir: &Path) {
    for _ in 0..150 {
        if !em_uso(dir) {
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(200));
    }
}

/// Janelas do programa desta pasta, e só dela: uma cópia portátil em outro lugar não é tocada.
fn janelas(dir: &Path) -> Vec<windows::Win32::Foundation::HWND> {
    use windows::core::{BOOL, PWSTR};
    use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM};
    use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindowTextW, GetWindowThreadProcessId};

    unsafe extern "system" fn juntar(h: HWND, l: LPARAM) -> BOOL {
        (*(l.0 as *mut Vec<HWND>)).push(h);
        true.into()
    }
    let mut todas: Vec<HWND> = Vec::new();
    // SAFETY: o ponteiro só é usado durante a chamada, que termina antes de `todas` voltar a ser lida.
    let _ = unsafe { EnumWindows(Some(juntar), LPARAM(&mut todas as *mut _ as isize)) };
    let alvo = dir.join(EXE).to_string_lossy().to_lowercase();
    todas.retain(|h| unsafe {
        let mut titulo = [0u16; 128];
        let n = GetWindowTextW(*h, &mut titulo) as usize;
        if String::from_utf16_lossy(&titulo[..n]) != JANELA {
            return false;
        }
        let mut pid = 0;
        GetWindowThreadProcessId(*h, Some(&mut pid));
        let Ok(p) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return false };
        let (mut nome, mut t) = ([0u16; 1024], 1024u32);
        let ok = QueryFullProcessImageNameW(p, PROCESS_NAME_WIN32, PWSTR(nome.as_mut_ptr()), &mut t).is_ok();
        let _ = CloseHandle(p);
        ok && String::from_utf16_lossy(&nome[..t as usize]).to_lowercase() == alvo
    });
    todas
}

/// Pede ao programa que feche, como o X da janela. Nunca encerra à força.
pub fn fechar_app(dir: &Path, desistir: &dyn Fn() -> bool) -> Result<(), String> {
    use windows::Win32::Foundation::{LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{IsIconic, PostMessageW, SetForegroundWindow, ShowWindow, SW_RESTORE, WM_CLOSE};
    let abertas = janelas(dir);
    for h in &abertas {
        // SAFETY: mensagem sem ponteiros; uma janela que já tenha fechado só devolve erro.
        let _ = unsafe { PostMessageW(Some(*h), WM_CLOSE, WPARAM(0), LPARAM(0)) };
    }
    for i in 0..600 {
        if !em_uso(dir) {
            return Ok(());
        }
        if desistir() || abertas.is_empty() {
            break;
        }
        // Ainda aberto depois de 1,5 s: traz a janela para a frente.
        if i == 7 {
            for h in &abertas {
                unsafe {
                    if IsIconic(*h).as_bool() {
                        let _ = ShowWindow(*h, SW_RESTORE);
                    }
                    let _ = SetForegroundWindow(*h);
                }
            }
        }
        std::thread::sleep(std::time::Duration::from_millis(200));
    }
    Err("APP_ABERTA".into())
}

/// Tira a pasta dos dados do caminho sem apagar ainda: se o resto falhar, ela volta ao lugar.
pub struct Afastados {
    de: PathBuf,
    para: PathBuf,
}

fn resto(dados: &Path) -> PathBuf {
    dados.with_file_name(format!("{}.apagar", dados.file_name().unwrap_or_default().to_string_lossy()))
}

pub fn afastar(dados: &Path) -> Result<Option<Afastados>, String> {
    let para = resto(dados);
    // O que sobrou de uma vez em que não deu para apagar tudo.
    if para.exists() {
        fs::remove_dir_all(&para).map_err(|e| format!("DADOS_RESTO:{e}"))?;
    }
    if !dados.is_dir() {
        return Ok(None);
    }
    // O WebView demora uns instantes para soltar os arquivos depois de o programa fechar.
    for i in 0.. {
        match fs::rename(dados, &para) {
            Ok(()) => break,
            Err(e) if i == 40 => return Err(format!("DADOS:{e}")),
            Err(_) => std::thread::sleep(std::time::Duration::from_millis(200)),
        }
    }
    Ok(Some(Afastados { de: dados.to_path_buf(), para }))
}

impl Afastados {
    pub fn repor(&self) {
        let _ = fs::rename(&self.para, &self.de);
    }
    pub fn apagar(&self) -> Result<(), String> {
        fs::remove_dir_all(&self.para).map_err(|e| format!("DADOS_RESTO:{e}"))
    }
}

/// Erro de disco com a etapa: vai para o registro e para o botão Copiar, e ajuda a entender o que houve.
fn disco(etapa: &'static str) -> impl Fn(std::io::Error) -> String {
    move |e| format!("DISCO:{etapa}: {e}")
}

/// Uma instalação de cada vez: a segunda espera a primeira terminar. Solta sozinho, mesmo se o programa cair.
fn vez() -> Result<fs::File, String> {
    let f = fs::File::create(std::env::temp_dir().join("multi-picsart-instalador.vez")).map_err(disco("esperar a vez"))?;
    f.lock().map_err(disco("esperar a vez"))?;
    Ok(f)
}

/// Já há uma versão mais nova que esta: a atualização que o app pediu perdeu a razão de ser.
fn superada() -> bool {
    let partes = |v: &str| v.split('.').map(|p| p.parse::<u32>().unwrap_or(0)).collect::<Vec<_>>();
    instalado().is_some_and(|(_, v)| partes(&v) > partes(env!("VERSAO")))
}

fn sha(b: &[u8]) -> String {
    Sha256::digest(b).iter().map(|x| format!("{x:02x}")).collect()
}

/// Troca os arquivos guardando os anteriores; `depois` roda com tudo no lugar e, se falhar, tudo volta.
pub fn trocar(dir: &Path, novos: &[(&str, &[u8])], progresso: &dyn Fn(u8), depois: impl FnOnce() -> Result<(), String>) -> Result<(), String> {
    let criou = !dir.exists();
    fs::create_dir_all(dir).map_err(disco("criar a pasta"))?;
    let novo = |n: &str| dir.join(format!("{n}.novo"));
    let antigo = |n: &str| dir.join(format!("{n}.antigo"));
    let total: usize = novos.iter().map(|(_, b)| b.len()).sum::<usize>().max(1);
    let mut trocados: Vec<&str> = Vec::new();
    let r = (|| {
        let mut feito = 0;
        for (n, bytes) in novos {
            let mut f = fs::File::create(novo(n)).map_err(disco("criar o arquivo"))?;
            for bloco in bytes.chunks(512 * 1024) {
                f.write_all(bloco).map_err(disco("gravar"))?;
                feito += bloco.len();
                progresso((feito * 90 / total) as u8);
            }
            f.sync_all().map_err(disco("gravar"))?;
            drop(f);
            if sha(&fs::read(novo(n)).map_err(disco("conferir"))?) != sha(bytes) {
                return Err("CONTEUDO_ALTERADO".to_string());
            }
        }
        for (n, _) in novos {
            let alvo = dir.join(n);
            // Guarda a anterior sem tirar do lugar: se o computador desligar aqui, sempre há um programa inteiro.
            let _ = fs::remove_file(antigo(n));
            if alvo.exists() {
                fs::hard_link(&alvo, antigo(n)).or_else(|_| fs::copy(&alvo, antigo(n)).map(|_| ())).map_err(disco("guardar a anterior"))?;
            }
            trocados.push(n);
            fs::rename(novo(n), &alvo).map_err(disco("trocar"))?;
        }
        progresso(94);
        depois()
    })();
    if r.is_err() {
        for n in &trocados {
            if antigo(n).exists() {
                let _ = fs::rename(antigo(n), dir.join(n));
            } else {
                let _ = fs::remove_file(dir.join(n));
            }
        }
    }
    for (n, _) in novos {
        let _ = fs::remove_file(novo(n));
        let _ = fs::remove_file(antigo(n));
    }
    if r.is_err() && criou {
        let _ = fs::remove_dir(dir);
    }
    r
}

#[cfg(windows)]
fn powershell(script: &str, vars: &[(&str, &str)]) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    let raiz = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
    // Caminhos vão em variáveis de ambiente, nunca dentro do texto do comando.
    let s = std::process::Command::new(format!(r"{raiz}\System32\WindowsPowerShell\v1.0\powershell.exe"))
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .envs(vars.iter().copied())
        .creation_flags(0x0800_0000)
        .status()
        .map_err(|e| format!("ATALHOS:{e}"))?;
    if s.success() { Ok(()) } else { Err("ATALHOS".into()) }
}

fn atalhos(dir: &Path, menu: bool, ambiente: bool) -> Result<(), String> {
    let exe = dir.join(EXE);
    powershell(
        "$ErrorActionPreference='Stop'; $w=New-Object -ComObject WScript.Shell; foreach($p in @(@('Programs',$env:MPA_MENU),@('Desktop',$env:MPA_AMB))){ if($p[1] -eq '1'){ $l=$w.CreateShortcut((Join-Path $w.SpecialFolders.Item($p[0]) ($env:MPA_NOME+'.lnk'))); $l.TargetPath=$env:MPA_EXE; $l.WorkingDirectory=$env:MPA_DIR; $l.Save() } }",
        &[("MPA_NOME", NOME), ("MPA_EXE", &exe.to_string_lossy()), ("MPA_DIR", &dir.to_string_lossy()), ("MPA_MENU", if menu { "1" } else { "0" }), ("MPA_AMB", if ambiente { "1" } else { "0" })],
    )
}

fn registrar(dir: &Path, tamanho: usize) -> Result<(), String> {
    let grava = || -> std::io::Result<()> {
        let (k, _) = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).create_subkey(chave())?;
        let desinstalar = format!("\"{}\" --desinstalar", dir.join(DESINSTALADOR).display());
        for (n, v) in [
            ("DisplayName", NOME.to_string()), ("DisplayVersion", env!("VERSAO").into()), ("Publisher", "Giosepe Luiz dos Santos".into()),
            ("URLInfoAbout", "https://github.com/giosepeluiz".into()), ("DisplayIcon", dir.join(EXE).display().to_string()),
            ("InstallLocation", dir.display().to_string()), ("QuietUninstallString", format!("{desinstalar} /S")), ("UninstallString", desinstalar), ("Comments", "MIT".into()),
        ] {
            k.set_value(n, &v)?;
        }
        k.set_value("EstimatedSize", &((tamanho / 1024) as u32))?;
        k.set_value("NoModify", &1u32)?;
        k.set_value("NoRepair", &1u32)
    };
    grava().map_err(|e| format!("REGISTRO:{e}"))
}

pub fn instalar(c: &Conteudo, o: &Opcoes, progresso: &dyn Fn(u8)) -> Result<PathBuf, String> {
    if sha(c.exe) != c.sha256.trim() {
        return Err("CONTEUDO_ALTERADO".into());
    }
    let _vez = vez()?;
    if o.atualizacao && superada() {
        return Ok(o.destino.clone());
    }
    let dir = destino_seguro(&o.destino)?;
    if em_uso(&dir) {
        return Err("APP_ABERTA".into());
    }
    let eu = std::env::current_exe().and_then(fs::read).map_err(disco("ler o instalador"))?;
    let novos = [(EXE, c.exe), (LICENCA, c.licenca.as_bytes()), (TERCEIROS, c.terceiros.as_bytes()), (DESINSTALADOR, &eu)];
    let tamanho = novos.iter().map(|(_, b)| b.len()).sum();
    let mut antigos = None;
    let r = trocar(&dir, &novos, progresso, || {
        if o.apagar_dados {
            antigos = afastar(&dados()?)?;
        }
        atalhos(&dir, o.menu, o.ambiente)?;
        progresso(98);
        registrar(&dir, tamanho)
    });
    if let Some(a) = &antigos {
        if r.is_err() {
            a.repor();
        } else {
            a.apagar()?;
        }
    }
    r?;
    progresso(100);
    Ok(dir)
}

pub fn ha_dados() -> bool {
    dados().is_ok_and(|d| d.is_dir())
}

/// Pasta dos dados do app instalado.
fn dados() -> Result<PathBuf, String> {
    Ok(local()?.join(DADOS))
}

pub fn desinstalar(dir: &Path, apagar_dados: bool) -> Result<(), String> {
    let _vez = vez()?;
    // "Tentar de novo" depois de o programa já ter saído: falta só o resto dos dados.
    if apagar_dados && !dir.join(EXE).exists() && resto(&dados()?).exists() {
        return afastar(&dados()?).map(|_| ());
    }
    // Só numa pasta que tenha mesmo o Multi PicsArt.
    if !dir.is_absolute() || !dir.join(EXE).is_file() {
        return Err("NAO_INSTALADO".into());
    }
    if em_uso(dir) {
        return Err("APP_ABERTA".into());
    }
    let antigos = if apagar_dados { afastar(&dados()?)? } else { None };
    let repor = |e: std::io::Error| {
        if let Some(a) = &antigos {
            a.repor();
        }
        disco("remover")(e)
    };
    for f in ARQUIVOS {
        let p = dir.join(f);
        // O desinstalador original pode ainda estar fechando: tenta durante 3 segundos.
        for i in 0..15 {
            match fs::remove_file(&p) {
                Err(e) if e.kind() != std::io::ErrorKind::NotFound && i == 14 => return Err(repor(e)),
                Err(e) if e.kind() != std::io::ErrorKind::NotFound => std::thread::sleep(std::time::Duration::from_millis(200)),
                _ => break,
            }
        }
    }
    let _ = fs::remove_dir(dir); // só sai se ficou vazia
    let _ = powershell(
        "$w=New-Object -ComObject WScript.Shell; foreach($p in 'Programs','Desktop'){ $f=Join-Path $w.SpecialFolders.Item($p) ($env:MPA_NOME+'.lnk'); if((Test-Path -LiteralPath $f) -and ($w.CreateShortcut($f).TargetPath -eq $env:MPA_EXE)){ Remove-Item -LiteralPath $f } }",
        &[("MPA_NOME", NOME), ("MPA_EXE", &dir.join(EXE).to_string_lossy())],
    );
    if instalado_em(dir) {
        let _ = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).delete_subkey_all(chave());
    }
    antigos.map_or(Ok(()), |a| a.apagar())
}

fn instalado_em(dir: &Path) -> bool {
    winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
        .open_subkey(chave())
        .and_then(|k| k.get_value::<String, _>("InstallLocation"))
        .is_ok_and(|p| Path::new(&p) == dir)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn destino_nunca_mistura_com_arquivos_de_outros() {
        let t = tempfile::tempdir().unwrap();
        assert_eq!(destino_seguro(t.path()).unwrap(), t.path());
        fs::write(t.path().join("foto.jpg"), "x").unwrap();
        assert_eq!(destino_seguro(t.path()).unwrap(), t.path().join(NOME));
        fs::write(t.path().join(EXE), "x").unwrap();
        assert_eq!(destino_seguro(t.path()).unwrap(), t.path());
        assert_eq!(destino_seguro(Path::new("C:\\")).unwrap(), Path::new("C:\\").join(NOME));
        for mau in ["", "D:\\My Drive\\x", "Multi PicsArt", "..\\x", "C:\\a\\..\\Windows"] {
            assert!(destino_seguro(Path::new(mau)).is_err(), "{mau}");
        }
        assert!(destino_seguro(&t.path().join("foto.jpg")).is_err());
    }

    #[test]
    fn falha_a_meio_repoe_a_versao_anterior() {
        let t = tempfile::tempdir().unwrap();
        fs::write(t.path().join(EXE), "velho").unwrap();
        fs::write(t.path().join("meu.txt"), "meu").unwrap();
        let r = trocar(t.path(), &[(EXE, b"novo"), (LICENCA, b"mit")], &|_| {}, || Err("REGISTRO".into()));
        assert_eq!(r.unwrap_err(), "REGISTRO");
        assert_eq!(fs::read_to_string(t.path().join(EXE)).unwrap(), "velho");
        assert_eq!(fs::read_dir(t.path()).unwrap().count(), 2);
        trocar(t.path(), &[(EXE, b"novo")], &|_| {}, || Ok(())).unwrap();
        assert_eq!(fs::read_to_string(t.path().join(EXE)).unwrap(), "novo");
        assert_eq!(fs::read_dir(t.path()).unwrap().count(), 2);
    }

    #[test]
    fn conteudo_alterado_nao_instala() {
        let t = tempfile::tempdir().unwrap();
        let d = t.path().join("x");
        let c = Conteudo { exe: b"abc", sha256: "00", licenca: "", terceiros: "" };
        assert_eq!(instalar(&c, &Opcoes { destino: d.clone(), menu: false, ambiente: false, apagar_dados: false, atualizacao: false }, &|_| {}).unwrap_err(), "CONTEUDO_ALTERADO");
        assert!(!d.exists());
    }

    #[test]
    fn dados_so_saem_de_vez_no_fim() {
        let t = tempfile::tempdir().unwrap();
        let d = t.path().join("app.dados");
        assert!(afastar(&d).unwrap().is_none());
        fs::create_dir_all(d.join("sub")).unwrap();
        fs::write(d.join("sub/painel.db"), "meu").unwrap();
        fs::write(t.path().join("outro.txt"), "x").unwrap();
        let a = afastar(&d).unwrap().unwrap();
        assert!(!d.exists());
        a.repor();
        assert_eq!(fs::read_to_string(d.join("sub/painel.db")).unwrap(), "meu");
        // Um resto de uma vez anterior não atrapalha.
        fs::create_dir_all(t.path().join("app.dados.apagar")).unwrap();
        afastar(&d).unwrap().unwrap().apagar().unwrap();
        assert_eq!(fs::read_dir(t.path()).unwrap().count(), 1);
        fs::create_dir_all(t.path().join("app.dados.apagar")).unwrap();
        assert!(afastar(&d).unwrap().is_none());
        assert_eq!(fs::read_dir(t.path()).unwrap().count(), 1);
    }

    #[test]
    fn dados_em_uso_ficam_como_estavam() {
        let t = tempfile::tempdir().unwrap();
        let d = t.path().join("dados");
        fs::create_dir(&d).unwrap();
        fs::write(d.join("a.db"), "meu").unwrap();
        let preso = fs::File::open(d.join("a.db")).unwrap();
        assert!(afastar(&d).err().unwrap().starts_with("DADOS:"));
        drop(preso);
        assert_eq!(fs::read_to_string(d.join("a.db")).unwrap(), "meu");
    }

    #[test]
    fn fechar_sem_o_programa_aberto() {
        let t = tempfile::tempdir().unwrap();
        assert!(janelas(t.path()).is_empty());
        fs::write(t.path().join(EXE), "x").unwrap();
        fechar_app(t.path(), &|| false).unwrap();
        // Preso por outro programa, que não é o nosso: não espera nem fecha nada.
        use std::os::windows::fs::OpenOptionsExt;
        let _preso = fs::OpenOptions::new().read(true).share_mode(1).open(t.path().join(EXE)).unwrap();
        assert_eq!(fechar_app(t.path(), &|| false).unwrap_err(), "APP_ABERTA");
    }

    #[test]
    fn desinstalar_so_onde_ha_o_app() {
        let t = tempfile::tempdir().unwrap();
        fs::write(t.path().join("meu.txt"), "meu").unwrap();
        assert_eq!(desinstalar(t.path(), true).unwrap_err(), "NAO_INSTALADO");
        assert!(t.path().join("meu.txt").exists());
    }
}
