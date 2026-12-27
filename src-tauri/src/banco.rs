//! Banco local (SQLite): estrutura, contas e preferências. Perfis e prompts ficam em `biblioteca`.
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use std::path::Path;

pub const MAX_CONTAS: i64 = 5;
const MIGRACOES: [&str; 5] = [
    include_str!("../migracoes/001.sql"),
    include_str!("../migracoes/002.sql"),
    include_str!("../migracoes/003.sql"),
    include_str!("../migracoes/004.sql"),
    include_str!("../migracoes/005.sql"),
];

#[derive(Serialize, Clone, Debug)]
pub struct Conta {
    pub id: i64,
    #[serde(skip)]
    pub perfil: String,
    pub apelido: Option<String>,
    pub nome: Option<String>,
    pub foto: Option<String>,
    /// Saldo visto no site, quando foi visto e quando o plano renova.
    pub creditos: Option<i64>,
    pub creditos_em: Option<i64>,
    pub renova: Option<String>,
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
    if v == 1 {
        // Contas criadas na 0.1.0 ainda não têm perfis nem prompts.
        for conta in contas(&c)? {
            crate::biblioteca::fabrica(&mut c, conta.id)?;
        }
    }
    if v < 3 {
        crate::blocos::fabrica(&c)?;
    } else if v < 5 {
        crate::fabrica::detalhar(&c)?;
    }
    Ok(c)
}

pub fn contas(c: &Connection) -> rusqlite::Result<Vec<Conta>> {
    c.prepare("SELECT id, perfil, apelido, nome, foto, creditos, creditos_em, renova FROM contas ORDER BY id")?
        .query_map([], |r| {
            Ok(Conta {
                id: r.get(0)?,
                perfil: r.get(1)?,
                apelido: r.get(2)?,
                nome: r.get(3)?,
                foto: r.get(4)?,
                creditos: r.get(5)?,
                creditos_em: r.get(6)?,
                renova: r.get(7)?,
            })
        })?
        .collect()
}

/// Cria a conta no primeiro lugar livre, já com os perfis e prompts de fábrica. `None` quando já existem cinco.
pub fn adicionar(c: &mut Connection, perfil: &str) -> rusqlite::Result<Option<i64>> {
    let usados: Vec<i64> = contas(c)?.iter().map(|x| x.id).collect();
    let Some(id) = (1..=MAX_CONTAS).find(|i| !usados.contains(i)) else { return Ok(None) };
    c.execute("INSERT INTO contas (id, perfil) VALUES (?1, ?2)", params![id, perfil])?;
    crate::biblioteca::fabrica(c, id)?;
    Ok(Some(id))
}

pub fn remover(c: &Connection, id: i64) -> rusqlite::Result<()> {
    c.execute("DELETE FROM contas WHERE id = ?1", [id]).map(|_| ())
}

pub fn renomear(c: &Connection, id: i64, apelido: Option<&str>) -> rusqlite::Result<()> {
    c.execute("UPDATE contas SET apelido = ?2 WHERE id = ?1", params![id, apelido]).map(|_| ())
}

/// Guarda o nome e a foto vistos no site. Outra pessoa na conta: o saldo anterior não vale mais. Devolve se algo mudou.
pub fn identidade(c: &Connection, id: i64, nome: &str, foto: Option<&str>) -> rusqlite::Result<bool> {
    let n = c.execute(
        "UPDATE contas SET nome = ?2, foto = ?3, creditos = iif(nome IS ?2, creditos, NULL), renova = iif(nome IS ?2, renova, NULL)
         WHERE id = ?1 AND (nome IS NOT ?2 OR foto IS NOT ?3)",
        params![id, nome, foto],
    )?;
    Ok(n > 0)
}

/// Saldo que o site mostrou. Devolve se o que aparece mudou.
pub fn creditos(c: &Connection, id: i64, saldo: i64, renova: Option<&str>) -> rusqlite::Result<bool> {
    let igual = "id = ?1 AND creditos IS ?2 AND renova IS ?3";
    let mudou = !c.prepare(&format!("SELECT 1 FROM contas WHERE {igual}"))?.exists(params![id, saldo, renova])?;
    c.execute("UPDATE contas SET creditos = ?2, renova = ?3, creditos_em = ?4 WHERE id = ?1", params![id, saldo, renova, crate::biblioteca::agora()])?;
    Ok(mudou)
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
        let mut c = abrir(Path::new(":memory:")).unwrap();
        for i in 1..=5 {
            assert_eq!(adicionar(&mut c, &format!("p{i}")).unwrap(), Some(i));
        }
        assert_eq!(adicionar(&mut c, "p6").unwrap(), None);
        remover(&c, 3).unwrap();
        assert_eq!(adicionar(&mut c, "novo").unwrap(), Some(3));
        assert_eq!(contas(&c).unwrap()[2].perfil, "novo");
        assert!(c.execute("INSERT INTO contas (id, perfil) VALUES (6, 'x')", []).is_err());
    }

    #[test]
    fn texto_malicioso_fica_como_texto() {
        let mut c = abrir(Path::new(":memory:")).unwrap();
        adicionar(&mut c, "p").unwrap();
        let mau = "'; DROP TABLE contas;--";
        renomear(&c, 1, Some(mau)).unwrap();
        assert_eq!(contas(&c).unwrap()[0].apelido.as_deref(), Some(mau));
        assert!(identidade(&c, 1, "@a", None).unwrap());
        assert!(!identidade(&c, 1, "@a", None).unwrap());
    }

    #[test]
    fn saldo_e_da_pessoa_que_entrou() {
        let mut c = abrir(Path::new(":memory:")).unwrap();
        adicionar(&mut c, "p").unwrap();
        identidade(&c, 1, "@a", None).unwrap();
        assert!(creditos(&c, 1, 1240, Some("2027-01-12")).unwrap());
        assert!(!creditos(&c, 1, 1240, Some("2027-01-12")).unwrap());
        identidade(&c, 1, "@a", Some("f")).unwrap();
        assert_eq!(contas(&c).unwrap()[0].creditos, Some(1240));
        identidade(&c, 1, "@b", None).unwrap();
        assert_eq!(contas(&c).unwrap()[0].creditos, None);
    }

    #[test]
    fn dados_sobrevivem_a_reabrir() {
        let p = std::env::temp_dir().join(format!("mpa-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&p);
        {
            let mut c = abrir(&p).unwrap();
            adicionar(&mut c, "p").unwrap();
            definir(&c, "tema", "claro").unwrap();
            definir(&c, "tema", "escuro").unwrap();
        }
        let c = abrir(&p).unwrap();
        assert_eq!(contas(&c).unwrap().len(), 1);
        assert_eq!(preferencia(&c, "tema").unwrap().as_deref(), Some("escuro"));
        drop(c);
        let _ = std::fs::remove_file(&p);
    }

    #[test]
    fn quem_vem_da_0_1_0_mantem_as_contas_e_ganha_os_de_fabrica() {
        let d = std::env::temp_dir().join(format!("mpa-m-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        let p = d.join("a.db");
        let v1 = Connection::open(&p).unwrap();
        v1.execute_batch(MIGRACOES[0]).unwrap();
        v1.execute_batch("INSERT INTO contas (id, perfil, apelido) VALUES (2, 'x', 'Loja'); PRAGMA user_version = 1;").unwrap();
        drop(v1);
        for _ in 0..2 {
            let c = abrir(&p).unwrap();
            assert_eq!(contas(&c).unwrap()[0].apelido.as_deref(), Some("Loja"));
            assert_eq!(crate::biblioteca::perfis(&c, 2).unwrap().len(), 4);
        }
        assert!(d.join("a.v1.bak").exists());
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn quem_ja_usava_ganha_blocos_novos_e_textos_detalhados() {
        let p = std::env::temp_dir().join(format!("mpa-b-{}.db", std::process::id()));
        let mut c = Connection::open(&p).unwrap();
        for sql in &MIGRACOES[..4] {
            c.execute_batch(sql).unwrap();
        }
        c.pragma_update(None, "user_version", 4).unwrap();
        // Um exemplo como veio, um com outro nome, um com outro texto e um da pessoa. Os outros exemplos ela apagou.
        c.execute_batch(
            "INSERT INTO blocos (grupo, nome, texto) VALUES ('luz', 'Manhã', 'luz suave da manhã'), ('camera', 'Meu macro', 'macro with a 100 mm lens'),
             ('estilo', 'Editorial', 'estilo de revista, bem claro'), ('outros', 'Mármore', 'mármore polido');",
        )
        .unwrap();
        adicionar(&mut c, "a").unwrap();
        drop(c);
        for _ in 0..2 {
            let c = abrir(&p).unwrap();
            let blocos = crate::blocos::listar(&c).unwrap();
            assert_eq!(blocos.len(), 4 + 74);
            assert!(blocos[0].texto.starts_with("soft early morning light, ") && blocos[1].texto.starts_with("extreme macro photograph "));
            assert_eq!((&*blocos[1].nome, &*blocos[2].texto, &*blocos[3].texto), ("Meu macro", "estilo de revista, bem claro", "mármore polido"));
            assert_eq!((blocos.iter().filter(|b| b.grupo == "epoca").count(), blocos.iter().any(|b| b.texto.starts_with("fabrica:"))), (15, false));
        }
        for f in [p.clone(), p.with_extension("v4.bak")] {
            let _ = std::fs::remove_file(f);
        }
    }
}
