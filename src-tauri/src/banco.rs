//! Banco local (SQLite): contas e preferências. Perfis e prompts entram na 0.2.0.
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use std::path::Path;

pub const MAX_CONTAS: i64 = 5;
const MIGRACOES: [&str; 1] = [include_str!("../migracoes/001.sql")];

#[derive(Serialize, Clone, Debug)]
pub struct Conta {
    pub id: i64,
    #[serde(skip)]
    pub perfil: String,
    pub apelido: Option<String>,
    pub nome: Option<String>,
    pub foto: Option<String>,
}

/// Abre o banco, com cópia de segurança antes de qualquer mudança de estrutura.
pub fn abrir(arquivo: &Path) -> rusqlite::Result<Connection> {
    let mut c = Connection::open(arquivo)?;
    c.pragma_update(None, "journal_mode", "WAL")?;
    c.pragma_update(None, "foreign_keys", "ON")?;
    let v: usize = c.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? as usize;
    if v > 0 && v < MIGRACOES.len() {
        c.execute("VACUUM INTO ?1", [arquivo.with_extension(format!("v{v}.bak")).to_string_lossy()])?;
    }
    for (i, sql) in MIGRACOES.iter().enumerate().skip(v) {
        let t = c.transaction()?;
        t.execute_batch(sql)?;
        t.pragma_update(None, "user_version", (i + 1) as i64)?;
        t.commit()?;
    }
    Ok(c)
}

pub fn contas(c: &Connection) -> rusqlite::Result<Vec<Conta>> {
    c.prepare("SELECT id, perfil, apelido, nome, foto FROM contas ORDER BY id")?
        .query_map([], |r| {
            Ok(Conta { id: r.get(0)?, perfil: r.get(1)?, apelido: r.get(2)?, nome: r.get(3)?, foto: r.get(4)? })
        })?
        .collect()
}

/// Cria a conta no primeiro lugar livre. `None` quando já existem cinco.
pub fn adicionar(c: &Connection, perfil: &str) -> rusqlite::Result<Option<i64>> {
    let usados: Vec<i64> = contas(c)?.iter().map(|x| x.id).collect();
    let Some(id) = (1..=MAX_CONTAS).find(|i| !usados.contains(i)) else { return Ok(None) };
    c.execute("INSERT INTO contas (id, perfil) VALUES (?1, ?2)", params![id, perfil])?;
    Ok(Some(id))
}

pub fn remover(c: &Connection, id: i64) -> rusqlite::Result<()> {
    c.execute("DELETE FROM contas WHERE id = ?1", [id]).map(|_| ())
}

pub fn renomear(c: &Connection, id: i64, apelido: Option<&str>) -> rusqlite::Result<()> {
    c.execute("UPDATE contas SET apelido = ?2 WHERE id = ?1", params![id, apelido]).map(|_| ())
}

/// Guarda o nome e a foto vistos no site. Devolve se algo mudou.
pub fn identidade(c: &Connection, id: i64, nome: &str, foto: Option<&str>) -> rusqlite::Result<bool> {
    let n = c.execute(
        "UPDATE contas SET nome = ?2, foto = ?3 WHERE id = ?1 AND (nome IS NOT ?2 OR foto IS NOT ?3)",
        params![id, nome, foto],
    )?;
    Ok(n > 0)
}

pub fn preferencia(c: &Connection, chave: &str) -> rusqlite::Result<Option<String>> {
    c.query_row("SELECT valor FROM preferencias WHERE chave = ?1", [chave], |r| r.get(0)).optional()
}

pub fn definir(c: &Connection, chave: &str, valor: &str) -> rusqlite::Result<()> {
    c.execute(
        "INSERT INTO preferencias VALUES (?1, ?2) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor",
        [chave, valor],
    )
    .map(|_| ())
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn cinco_contas_no_maximo_e_reusa_lugar_livre() {
        let c = abrir(Path::new(":memory:")).unwrap();
        for i in 1..=5 {
            assert_eq!(adicionar(&c, &format!("p{i}")).unwrap(), Some(i));
        }
        assert_eq!(adicionar(&c, "p6").unwrap(), None);
        remover(&c, 3).unwrap();
        assert_eq!(adicionar(&c, "novo").unwrap(), Some(3));
        assert_eq!(contas(&c).unwrap()[2].perfil, "novo");
        assert!(c.execute("INSERT INTO contas (id, perfil) VALUES (6, 'x')", []).is_err());
    }

    #[test]
    fn texto_malicioso_fica_como_texto() {
        let c = abrir(Path::new(":memory:")).unwrap();
        adicionar(&c, "p").unwrap();
        let mau = "'; DROP TABLE contas;--";
        renomear(&c, 1, Some(mau)).unwrap();
        assert_eq!(contas(&c).unwrap()[0].apelido.as_deref(), Some(mau));
        assert!(identidade(&c, 1, "@a", None).unwrap());
        assert!(!identidade(&c, 1, "@a", None).unwrap());
    }

    #[test]
    fn dados_sobrevivem_a_reabrir() {
        let p = std::env::temp_dir().join(format!("mpa-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&p);
        {
            let c = abrir(&p).unwrap();
            adicionar(&c, "p").unwrap();
            definir(&c, "tema", "claro").unwrap();
            definir(&c, "tema", "escuro").unwrap();
        }
        let c = abrir(&p).unwrap();
        assert_eq!(contas(&c).unwrap().len(), 1);
        assert_eq!(preferencia(&c, "tema").unwrap().as_deref(), Some("escuro"));
        drop(c);
        let _ = std::fs::remove_file(&p);
    }
}
