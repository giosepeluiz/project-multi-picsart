//! Onde o app guarda os dados: ao lado do programa (portátil) ou na pasta do usuário.
use std::path::{Path, PathBuf};

/// A build de teste (`MP_TESTE` na compilação) usa outra pasta e nunca encosta nos dados da pessoa.
const PASTA: &str = if option_env!("MP_TESTE").is_some() { "MultiPicsArtTeste" } else { "MultiPicsArt" };
const NUVENS: [&str; 6] = ["my drive", "meu drive", "o meu disco", "onedrive", "dropbox", "google drive"];

/// As sessões das contas nunca devem ser enviadas para uma pasta sincronizada.
pub fn em_nuvem(p: &Path) -> bool {
    // Pelos dois tipos de barra, para valer igual em todo sistema.
    p.to_string_lossy().to_lowercase().split(['/', '\\']).any(|n| {
        NUVENS.iter().any(|x| n == *x || n.starts_with(&format!("{x} -")))
    })
}

/// Devolve a pasta de dados e se o app está no modo portátil (existe uma pasta `dados` ao lado do .exe).
pub fn dados() -> std::io::Result<(PathBuf, bool)> {
    // O AppImage roda de uma pasta temporária: o lugar dele de verdade vem nesta variável.
    let programa = std::env::var_os("APPIMAGE").map(PathBuf::from).map_or_else(std::env::current_exe, Ok)?;
    if let Some(d) = programa.parent().map(|p| p.join("dados")) {
        if d.is_dir() && !em_nuvem(&d) {
            return Ok((d, true));
        }
    }
    let base = do_usuario().filter(|p| p.is_absolute()).ok_or_else(|| std::io::Error::other("sem pasta de dados do usuário"))?;
    let d = base.join(PASTA);
    std::fs::create_dir_all(&d)?;
    Ok((d, false))
}

fn do_usuario() -> Option<PathBuf> {
    let var = |n| std::env::var_os(n).map(PathBuf::from);
    if cfg!(windows) {
        var("LOCALAPPDATA")
    } else if cfg!(target_os = "macos") {
        var("HOME").map(|p| p.join("Library/Application Support"))
    } else {
        var("XDG_DATA_HOME").or_else(|| var("HOME").map(|p| p.join(".local/share")))
    }
}

/// Marca deixada quando a pessoa pede para apagar tudo.
const PEDIDO: &str = "apagar-tudo";

/// O navegador segura os arquivos enquanto está aberto: o pedido fica anotado e é cumprido na próxima abertura.
pub fn pedir_para_apagar(dados: &Path) -> std::io::Result<()> {
    std::fs::write(dados.join(PEDIDO), "")
}

/// Apaga tudo o que o app guardou, se a pessoa pediu. Se algo ainda estiver em uso, o pedido continua valendo.
pub fn apagar_se_pedido(dados: &Path, tentativas: u32) -> std::io::Result<()> {
    if !dados.join(PEDIDO).exists() {
        return Ok(());
    }
    let mut r = apagar(dados);
    for _ in 1..tentativas {
        if r.is_ok() {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(250));
        r = apagar(dados);
    }
    r
}

/// Só o que é do app: numa pasta portátil, a pessoa pode ter guardado outras coisas.
fn apagar(dados: &Path) -> std::io::Result<()> {
    let mut itens = std::fs::read_dir(dados)?.collect::<Result<Vec<_>, _>>()?;
    itens.retain(|i| {
        let n = i.file_name().to_string_lossy().into_owned();
        ["navegador", "temp", "atualizacao"].contains(&&*n) || n.starts_with("multi-picsart.") && (n.contains(".db") || n.ends_with(".bak"))
    });
    // As sessões primeiro: são as que podem estar em uso, e o banco só sai depois delas.
    itens.sort_by_key(|i| !i.path().is_dir());
    for i in itens {
        if i.path().is_dir() {
            std::fs::remove_dir_all(i.path())?;
        } else {
            std::fs::remove_file(i.path())?;
        }
    }
    std::fs::remove_file(dados.join(PEDIDO))
}

/// Apaga os arquivos temporários de arrastar. Só mexe dentro da pasta própria do app.
pub fn limpar_temporarios(temp: &Path) {
    let _ = std::fs::remove_dir_all(temp);
    let _ = std::fs::create_dir_all(temp);
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn apaga_so_o_que_e_do_app() {
        let d = std::env::temp_dir().join(format!("mpa-apagar-{}", std::process::id()));
        std::fs::create_dir_all(d.join("navegador/x")).unwrap();
        for n in ["multi-picsart.db", "multi-picsart.db-wal", "multi-picsart.v3.bak", "multi-picsart.exe", "minhas-notas.txt"] {
            std::fs::write(d.join(n), "x").unwrap();
        }
        apagar_se_pedido(&d, 1).unwrap();
        assert!(d.join("multi-picsart.db").exists(), "sem pedido, nada sai");
        pedir_para_apagar(&d).unwrap();
        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            let preso = std::fs::OpenOptions::new().write(true).create(true).truncate(true).share_mode(0).open(d.join("navegador/x/em-uso")).unwrap();
            assert!(apagar_se_pedido(&d, 2).is_err());
            assert!(d.join(PEDIDO).exists() && d.join("multi-picsart.db").exists(), "o pedido continua valendo");
            drop(preso);
        }
        apagar_se_pedido(&d, 1).unwrap();
        let mut sobrou: Vec<_> = std::fs::read_dir(&d).unwrap().map(|i| i.unwrap().file_name().into_string().unwrap()).collect();
        sobrou.sort();
        assert_eq!(sobrou, ["minhas-notas.txt", "multi-picsart.exe"]);
        std::fs::remove_dir_all(d).unwrap();
    }
    #[test]
    fn reconhece_pasta_sincronizada() {
        assert!(em_nuvem(Path::new(r"G:\My Drive\app\dados")));
        assert!(em_nuvem(Path::new(r"C:\Users\x\OneDrive - Empresa\dados")));
        assert!(!em_nuvem(Path::new(r"C:\Apps\Multi PicsArt\dados")));
    }
}
