//! Blocos de prompt: trechos de estilo, luz, câmera, filme, época ou movimento que entram e saem do texto com um clique.
//! Valem para todas as contas. Quem mexe no texto é a página, que sabe o que está no campo.
use crate::{
    biblioteca::limpar_nome,
    comandos::R,
    geracao::{aplicar, avisar_painel, ler},
    App,
};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;
use tauri::{AppHandle, State};

const GRUPOS: [&str; 9] = ["estilo", "luz", "camera", "equipamento", "filme", "epoca", "pb", "movimento", "outros"];
const TEXTO: usize = 600;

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
        let texto = limpar_nome(&self.texto.split_whitespace().collect::<Vec<_>>().join(" "), TEXTO).ok_or("sem_texto")?;
        Ok(Bloco { nome, texto, ..self })
    }
}

pub fn listar(c: &Connection) -> rusqlite::Result<Vec<Bloco>> {
    c.prepare_cached("SELECT id, grupo, nome, texto FROM blocos ORDER BY id")?
        .query_map([], |r| Ok(Bloco { id: r.get(0)?, grupo: r.get(1)?, nome: r.get(2)?, texto: r.get(3)? }))?
        .collect()
}
/// Para o painel: os de fábrica levam a miniatura, o tipo e o texto para vídeo.
#[derive(Serialize)]
pub struct Completo {
    #[serde(flatten)]
    bloco: Bloco,
    mini: Option<&'static str>,
    tipo: Option<&'static str>,
    video: Option<&'static str>,
}
impl Completo {
    fn textos(&self) -> impl Iterator<Item = &str> {
        std::iter::once(self.bloco.texto.as_str()).chain(self.video)
    }
}
pub fn completos(c: &Connection) -> rusqlite::Result<Vec<Completo>> {
    let com = |bloco: Bloco| {
        let x = crate::fabrica::extras().get(&bloco.texto);
        Completo { mini: x.map(|x| x.mini.as_str()), tipo: x.and_then(|x| x.tipo.as_deref()), video: x.and_then(|x| x.video.as_deref()), bloco }
    };
    Ok(listar(c)?.into_iter().map(com).collect())
}
/// Como em `ui/blocos.js`.
fn frases(texto: &str) -> impl Iterator<Item = &str> {
    texto.split([',', ';']).map(str::trim).filter(|f| !f.is_empty())
}
/// O pedido para a página, que sabe o modo e o texto do campo. `outros` são os que dividem alguma frase com estes: ela não sai se um deles estiver em uso.
fn pedido(todos: Vec<Completo>, ids: &[i64], tirar: bool) -> Option<Value> {
    let (lista, resto): (Vec<_>, Vec<_>) = todos.into_iter().partition(|b| b.bloco.id.is_some_and(|i| ids.contains(&i)));
    let minhas: HashSet<&str> = lista.iter().flat_map(Completo::textos).flat_map(frases).collect();
    let outros: Vec<_> = resto.iter().flat_map(Completo::textos).filter(|t| frases(t).any(|f| minhas.contains(f))).collect();
    let blocos: Vec<_> = lista.iter().map(|b| json!({ "texto": b.bloco.texto, "video": b.video })).collect();
    (!blocos.is_empty()).then(|| json!({ "blocos": blocos, "outros": outros, "tirar": tirar }))
}
/// Acrescenta os que ainda não existem.
pub fn juntar(c: &Connection, blocos: &[Bloco]) -> rusqlite::Result<()> {
    for b in blocos {
        c.execute("INSERT OR IGNORE INTO blocos (grupo, nome, texto) VALUES (?1,?2,?3)", params![b.grupo, b.nome, b.texto])?;
    }
    Ok(())
}
pub fn fabrica(c: &Connection) -> rusqlite::Result<()> {
    juntar(c, &crate::fabrica::atual(c).blocos)
}
pub fn salvar(c: &Connection, b: &Bloco) -> rusqlite::Result<bool> {
    let Some(id) = b.id else { return juntar(c, std::slice::from_ref(b)).map(|_| true) };
    let n = c.execute("UPDATE OR REPLACE blocos SET grupo=?2, nome=?3, texto=?4 WHERE id=?1", params![id, b.grupo, b.nome, b.texto])?;
    Ok(n > 0)
}

/// Põe o bloco no texto, ou tira se ele já estiver lá. Com `tirar`, só tira: um ou vários de uma vez.
#[tauri::command]
pub fn blocos_usar(app: AppHandle, s: State<App>, conta: i64, ids: Vec<i64>, tirar: bool) -> R<()> {
    aplicar(&app, conta, pedido(ler(&s, completos)?, &ids, tirar).ok_or("sumiu")?)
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
        assert!(GRUPOS[..8].iter().all(|g| antes.iter().any(|b| b.grupo == *g)));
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
    fn miniatura_segue_o_texto_em_qualquer_idioma() {
        let c = crate::banco::abrir(std::path::Path::new(":memory:")).unwrap();
        let minis = |c: &Connection| completos(c).unwrap().into_iter().map(|b| b.mini).collect::<Vec<_>>();
        assert!(minis(&c).iter().all(Option::is_some));
        crate::banco::definir(&c, "idioma", "es").unwrap();
        crate::fabrica::traduzir(&c).unwrap();
        assert_eq!(minis(&c)[8], Some("manha"));
        // Outro nome mantém a miniatura. Outro texto já é outro bloco.
        let b = listar(&c).unwrap().remove(8);
        salvar(&c, &Bloco { nome: "Meu".into(), ..b.clone() }).unwrap();
        assert_eq!(minis(&c)[8], Some("manha"));
        salvar(&c, &Bloco { texto: "outra luz".into(), ..b }).unwrap();
        assert_eq!(minis(&c)[8], None);
    }
    #[test]
    fn pedido_leva_as_versoes_e_quem_divide_frases() {
        let b = |id, texto: &str, video| Completo { bloco: Bloco { id: Some(id), grupo: "luz".into(), nome: "x".into(), texto: texto.into() }, mini: None, tipo: None, video };
        let todos = || vec![b(1, "a, b", Some("a, c")), b(2, "b, d", None), b(3, "e", None), b(4, "f", Some("c; g"))];
        assert_eq!(pedido(todos(), &[1], false).unwrap(), json!({ "blocos": [{ "texto": "a, b", "video": "a, c" }], "outros": ["b, d", "c; g"], "tirar": false }));
        assert_eq!(pedido(todos(), &[1, 2], true).unwrap()["outros"], json!(["c; g"]));
        assert!(pedido(todos(), &[9], true).is_none());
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
