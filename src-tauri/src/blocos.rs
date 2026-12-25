//! Blocos de prompt: trechos de estilo, luz e câmera que entram e saem do texto com um clique.
//! Valem para todas as contas. Quem mexe no texto é a página, que sabe o que está no campo.
use crate::{
    biblioteca::limpar_nome,
    comandos::R,
    geracao::{aplicar, avisar_painel, ler},
    App,
};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::{AppHandle, State};

const GRUPOS: [&str; 4] = ["estilo", "luz", "camera", "outros"];

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Bloco {
    #[serde(default)]
    pub id: Option<i64>,
    pub grupo: String,
    pub nome: String,
    pub texto: String,
}
impl Bloco {
    /// Uma linha de nome e uma de texto, num grupo conhecido.
    pub fn limpo(self) -> R<Self> {
        if !GRUPOS.contains(&self.grupo.as_str()) {
            return Err("acao");
        }
        let nome = limpar_nome(&self.nome, 40).ok_or("sem_nome")?;
        // Quebra de linha vira espaço: o bloco entra no meio de uma frase.
        let texto = limpar_nome(&self.texto.split_whitespace().collect::<Vec<_>>().join(" "), 300).ok_or("sem_texto")?;
        Ok(Bloco { nome, texto, ..self })
    }
}

pub fn listar(c: &Connection) -> rusqlite::Result<Vec<Bloco>> {
    c.prepare_cached("SELECT id, grupo, nome, texto FROM blocos ORDER BY id")?
        .query_map([], |r| Ok(Bloco { id: r.get(0)?, grupo: r.get(1)?, nome: r.get(2)?, texto: r.get(3)? }))?
        .collect()
}
/// Acrescenta os que ainda não existem.
pub fn juntar(c: &Connection, blocos: &[Bloco]) -> rusqlite::Result<()> {
    for b in blocos {
        c.execute("INSERT OR IGNORE INTO blocos (grupo, nome, texto) VALUES (?1,?2,?3)", params![b.grupo, b.nome, b.texto])?;
    }
    Ok(())
}
pub fn fabrica(c: &Connection) -> rusqlite::Result<()> {
    #[derive(Deserialize)]
    struct Fabrica {
        blocos: Vec<Bloco>,
    }
    let f: Fabrica = serde_json::from_str(include_str!("../fabrica.json")).expect("fabrica.json é conferido em teste");
    juntar(c, &f.blocos)
}
fn salvar(c: &Connection, b: &Bloco) -> rusqlite::Result<bool> {
    let Some(id) = b.id else { return juntar(c, std::slice::from_ref(b)).map(|_| true) };
    let n = c.execute("UPDATE OR REPLACE blocos SET grupo=?2, nome=?3, texto=?4 WHERE id=?1", params![id, b.grupo, b.nome, b.texto])?;
    Ok(n > 0)
}

#[tauri::command]
pub fn bloco_usar(app: AppHandle, s: State<App>, conta: i64, id: i64) -> R<()> {
    let b = ler(&s, listar)?.into_iter().find(|b| b.id == Some(id)).ok_or("sumiu")?;
    aplicar(&app, conta, json!({ "bloco": b.texto }))
}

#[tauri::command]
pub fn bloco_salvar(app: AppHandle, s: State<App>, bloco: Bloco) -> R<()> {
    let b = bloco.limpo()?;
    if !ler(&s, |c| salvar(c, &b))? {
        return Err("sumiu");
    }
    avisar_painel(&app);
    Ok(())
}

#[tauri::command]
pub fn bloco_excluir(app: AppHandle, s: State<App>, id: i64) -> R<()> {
    ler(&s, |c| c.execute("DELETE FROM blocos WHERE id=?1", [id]))?;
    avisar_painel(&app);
    Ok(())
}

#[tauri::command]
pub fn blocos_repor(app: AppHandle, s: State<App>) -> R<()> {
    ler(&s, fabrica)?;
    avisar_painel(&app);
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn fabrica_nao_repete_e_edicao_vale() {
        let c = crate::banco::abrir(std::path::Path::new(":memory:")).unwrap();
        let antes = listar(&c).unwrap();
        assert!(antes.len() >= 20 && antes.iter().all(|b| b.clone().limpo().as_ref() == Ok(b)));
        assert!(GRUPOS[..3].iter().all(|g| antes.iter().any(|b| b.grupo == *g)));
        fabrica(&c).unwrap();
        assert_eq!(listar(&c).unwrap().len(), antes.len());
        let novo = Bloco { nome: "Meu".into(), ..antes[0].clone() };
        assert!(salvar(&c, &novo).unwrap());
        assert_eq!(listar(&c).unwrap()[0].nome, "Meu");
        // Editar até ficar igual a outro não deixa dois iguais.
        assert!(salvar(&c, &Bloco { id: novo.id, ..antes[1].clone() }).unwrap());
        assert_eq!(listar(&c).unwrap().len(), antes.len() - 1);
        assert!(!salvar(&c, &Bloco { id: Some(9999), ..novo }).unwrap());
    }
    #[test]
    fn recusa_grupo_estranho_e_texto_vazio() {
        let b = |g: &str, n: &str, t: &str| Bloco { id: None, grupo: g.into(), nome: n.into(), texto: t.into() }.limpo();
        assert_eq!(b("x", "a", "b"), Err("acao"));
        assert_eq!(b("luz", " ", "b"), Err("sem_nome"));
        assert_eq!(b("luz", "a", "\n"), Err("sem_texto"));
        assert_eq!(b("luz", "a", " luz\nsuave ").unwrap().texto, "luz suave");
    }
}
