//! Onde o app guarda os dados: ao lado do programa (portátil) ou na pasta do usuário.
use std::path::{Path, PathBuf};

const NUVENS: [&str; 6] = ["my drive", "meu drive", "o meu disco", "onedrive", "dropbox", "google drive"];

/// As sessões das contas nunca devem ser enviadas para uma pasta sincronizada.
pub fn em_nuvem(p: &Path) -> bool {
    p.components().any(|c| {
        let n = c.as_os_str().to_string_lossy().to_lowercase();
        NUVENS.iter().any(|x| n == *x || n.starts_with(&format!("{x} -")))
    })
}

/// Devolve a pasta de dados e se o app está no modo portátil (existe uma pasta `dados` ao lado do .exe).
pub fn dados() -> std::io::Result<(PathBuf, bool)> {
    if let Some(d) = std::env::current_exe()?.parent().map(|p| p.join("dados")) {
        if d.is_dir() && !em_nuvem(&d) {
            return Ok((d, true));
        }
    }
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .ok_or_else(|| std::io::Error::other("sem pasta de dados do usuário"))?;
    let d = base.join("MultiPicsArt");
    std::fs::create_dir_all(&d)?;
    Ok((d, false))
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
    fn reconhece_pasta_sincronizada() {
        assert!(em_nuvem(Path::new(r"G:\My Drive\app\dados")));
        assert!(em_nuvem(Path::new(r"C:\Users\x\OneDrive - Empresa\dados")));
        assert!(!em_nuvem(Path::new(r"C:\Apps\Multi PicsArt\dados")));
    }
}
