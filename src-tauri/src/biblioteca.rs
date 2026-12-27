//! Perfis, prompts, última configuração e histórico: tudo separado por conta, só no banco local.
//! Toda consulta leva o número da conta, para uma nunca alcançar os dados de outra.
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

type Sql<T> = rusqlite::Result<T>;
const VALORES: i64 = 10;
pub const PAGINA: i64 = 100;

/// Tudo o que define uma geração, menos o texto.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Config {
    #[serde(default = "imagem")]
    pub modo: String,
    pub modelo: String,
    #[serde(default)]
    pub modelo_nome: String,
    pub opcoes: Map<String, Value>,
    pub quantidade: i64,
}
fn imagem() -> String {
    "image".into()
}
fn linha_segura(s: &str, max: usize) -> bool {
    s.chars().count() <= max && !s.chars().any(char::is_control)
}
impl Config {
    /// O conteúdo vem do site ou de um arquivo importado: só passa o que tem a forma esperada.
    pub fn valida(&self) -> bool {
        let codigo = |s: &str, max| !s.is_empty() && s.len() <= max && s.chars().all(|c| c.is_ascii_alphanumeric() || "._-:/ ".contains(c));
        ["image", "video"].contains(&self.modo.as_str())
            && codigo(&self.modelo, 100)
            && linha_segura(&self.modelo_nome, 100)
            && (1..=50).contains(&self.quantidade)
            && self.opcoes.len() <= 40
            && self.opcoes.iter().all(|(k, v)| {
                codigo(k, 60)
                    && match v {
                        Value::String(s) => linha_segura(s, 100),
                        Value::Number(_) | Value::Bool(_) => true,
                        _ => false,
                    }
            })
    }
    fn ler(r: &Row, i: usize) -> Sql<Self> {
        let texto: String = r.get(i + 3)?;
        Ok(Config {
            modo: r.get(i)?,
            modelo: r.get(i + 1)?,
            modelo_nome: r.get(i + 2)?,
            opcoes: serde_json::from_str(&texto).unwrap_or_default(),
            quantidade: r.get(i + 4)?,
        })
    }
    fn json(&self) -> String {
        Value::Object(self.opcoes.clone()).to_string()
    }
}

/// Texto de prompt: sem caracteres de controle, a não ser quebra de linha e tabulação.
pub fn limpar_texto(s: &str) -> String {
    s.replace("\r\n", "\n").chars().filter(|c| !c.is_control() || "\n\t".contains(*c)).take(20_000).collect()
}
/// Nome de uma linha. `None` quando não sobra nada.
pub fn limpar_nome(s: &str, max: usize) -> Option<String> {
    let l: String = s.chars().filter(|c| !c.is_control()).take(max).collect();
    let l = l.trim();
    (!l.is_empty()).then(|| l.to_string())
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Perfil {
    #[serde(default)]
    pub id: Option<i64>,
    pub nome: String,
    #[serde(flatten)]
    pub config: Config,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Prompt {
    #[serde(default)]
    pub id: Option<i64>,
    pub titulo: String,
    pub texto: String,
    #[serde(default)]
    pub perfil_id: Option<i64>,
    #[serde(default)]
    pub categoria: Option<String>,
    #[serde(default)]
    pub favorito: bool,
    /// Últimos valores de cada campo, do mais novo para o mais velho.
    #[serde(default)]
    pub valores: Map<String, Value>,
}

#[derive(Serialize, Clone, Debug)]
pub struct Ultima {
    pub perfil_id: Option<i64>,
    #[serde(flatten)]
    pub config: Config,
    pub texto: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Feito {
    #[serde(default)]
    pub id: i64,
    pub texto: String,
    #[serde(flatten)]
    pub config: Config,
    pub criado_em: i64,
}

#[derive(Serialize, Deserialize, Default)]
pub struct Pacote {
    pub perfis: Vec<Perfil>,
    pub prompts: Vec<Prompt>,
}

const CFG: &str = "modo, modelo, modelo_nome, opcoes, quantidade";
pub fn agora() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

// ---------- Perfis ----------
pub fn perfis(c: &Connection, conta: i64) -> Sql<Vec<Perfil>> {
    c.prepare_cached(&format!("SELECT id, nome, {CFG} FROM perfis WHERE conta_id = ?1 ORDER BY ordem, id"))?
        .query_map([conta], |r| Ok(Perfil { id: r.get(0)?, nome: r.get(1)?, config: Config::ler(r, 2)? }))?
        .collect()
}

/// Cria ou altera. Alterar o que não é desta conta não faz nada e devolve `None`.
pub fn salvar_perfil(c: &Connection, conta: i64, p: &Perfil) -> Sql<Option<i64>> {
    let g = &p.config;
    if let Some(id) = p.id {
        let n = c.execute(
            "UPDATE perfis SET nome=?3, modo=?4, modelo=?5, modelo_nome=?6, opcoes=?7, quantidade=?8 WHERE id=?1 AND conta_id=?2",
            params![id, conta, p.nome, g.modo, g.modelo, g.modelo_nome, g.json(), g.quantidade],
        )?;
        return Ok((n > 0).then_some(id));
    }
    c.execute(
        "INSERT INTO perfis (conta_id, nome, modo, modelo, modelo_nome, opcoes, quantidade, ordem)
         VALUES (?1,?2,?3,?4,?5,?6,?7,(SELECT coalesce(max(ordem),0)+1 FROM perfis WHERE conta_id=?1))",
        params![conta, p.nome, g.modo, g.modelo, g.modelo_nome, g.json(), g.quantidade],
    )?;
    Ok(Some(c.last_insert_rowid()))
}

pub fn atualizar_perfil(c: &Connection, conta: i64, id: i64, config: &Config) -> Sql<bool> {
    let nome = c.query_row("SELECT nome FROM perfis WHERE id=?1 AND conta_id=?2", [id, conta], |r| r.get(0)).optional()?;
    let Some(nome) = nome else { return Ok(false) };
    Ok(salvar_perfil(c, conta, &Perfil { id: Some(id), nome, config: config.clone() })?.is_some())
}

/// Tabela que a tela pode ordenar e excluir. O nome nunca vem de fora.
#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum Tipo {
    Perfis,
    Prompts,
}
impl Tipo {
    fn tabela(self) -> &'static str {
        match self {
            Tipo::Perfis => "perfis",
            Tipo::Prompts => "prompts",
        }
    }
}

pub fn excluir(c: &Connection, conta: i64, tipo: Tipo, id: i64) -> Sql<()> {
    c.execute(&format!("DELETE FROM {} WHERE id=?1 AND conta_id=?2", tipo.tabela()), [id, conta]).map(|_| ())
}

pub fn ordenar(c: &mut Connection, conta: i64, tipo: Tipo, ids: &[i64]) -> Sql<()> {
    let t = c.transaction()?;
    ordenar_em(&t, conta, tipo, ids)?;
    t.commit()
}
pub fn ordenar_em(c: &Connection, conta: i64, tipo: Tipo, ids: &[i64]) -> Sql<()> {
    for (i, id) in ids.iter().enumerate() {
        c.execute(&format!("UPDATE {} SET ordem=?3 WHERE id=?1 AND conta_id=?2", tipo.tabela()), params![id, conta, i as i64 + 1])?;
    }
    Ok(())
}

// ---------- Prompts ----------
/// Favoritos primeiro, como na tela.
pub fn prompts(c: &Connection, conta: i64) -> Sql<Vec<Prompt>> {
    listar_prompts(c, conta, "favorito DESC, ordem, id")
}
/// Só a ordem escolhida pela pessoa, sem separar os favoritos.
pub fn prompts_em_ordem(c: &Connection, conta: i64) -> Sql<Vec<Prompt>> {
    listar_prompts(c, conta, "ordem, id")
}
fn listar_prompts(c: &Connection, conta: i64, ordem: &str) -> Sql<Vec<Prompt>> {
    let mut lista: Vec<Prompt> = c
        .prepare_cached(&format!("SELECT id, titulo, texto, perfil_id, categoria, favorito FROM prompts WHERE conta_id=?1 ORDER BY {ordem}"))?
        .query_map([conta], |r| {
            Ok(Prompt { id: r.get(0)?, titulo: r.get(1)?, texto: r.get(2)?, perfil_id: r.get(3)?, categoria: r.get(4)?, favorito: r.get(5)?, valores: Map::new() })
        })?
        .collect::<Sql<_>>()?;
    let mut s = c.prepare_cached("SELECT campo, valor FROM valores WHERE prompt_id=?1 ORDER BY usado_em DESC, rowid DESC")?;
    for p in &mut lista {
        for l in s.query_map([p.id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))? {
            let (campo, valor) = l?;
            if let Value::Array(v) = p.valores.entry(campo).or_insert_with(|| Value::Array(vec![])) {
                v.push(valor.into());
            }
        }
    }
    Ok(lista)
}

pub fn salvar_prompt(c: &Connection, conta: i64, p: &Prompt) -> Sql<Option<i64>> {
    if let Some(id) = p.id {
        let n = c.execute(
            "UPDATE prompts SET titulo=?3, texto=?4, perfil_id=?5, categoria=?6, favorito=?7 WHERE id=?1 AND conta_id=?2",
            params![id, conta, p.titulo, p.texto, p.perfil_id, p.categoria, p.favorito],
        )?;
        if n > 0 {
            gravar_valores(c, id, &p.valores)?;
        }
        return Ok((n > 0).then_some(id));
    }
    c.execute(
        "INSERT INTO prompts (conta_id, titulo, texto, perfil_id, categoria, favorito, ordem)
         VALUES (?1,?2,?3,?4,?5,?6,(SELECT coalesce(max(ordem),0)+1 FROM prompts WHERE conta_id=?1))",
        params![conta, p.titulo, p.texto, p.perfil_id, p.categoria, p.favorito],
    )?;
    let id = c.last_insert_rowid();
    gravar_valores(c, id, &p.valores)?;
    Ok(Some(id))
}

/// Troca os valores de um prompt pelos dados, na mesma ordem. O primeiro de cada campo é o que aparece ao usar.
fn gravar_valores(c: &Connection, prompt: i64, valores: &Map<String, Value>) -> Sql<()> {
    c.execute("DELETE FROM valores WHERE prompt_id=?1", [prompt])?;
    for (campo, v) in valores {
        let v = v.as_array().map(Vec::as_slice).unwrap_or_default();
        for (i, valor) in v.iter().filter_map(Value::as_str).take(VALORES as usize).enumerate() {
            guardar_valor(c, prompt, campo, valor, VALORES - i as i64)?;
        }
    }
    Ok(())
}
/// Só ficam campos e valores com a forma esperada.
pub fn limpar_valores(valores: &mut Map<String, Value>) {
    valores.retain(|k, v| linha_segura(k, 60) && v.as_array().is_some_and(|a| a.iter().all(|s| s.as_str().is_some_and(|s| linha_segura(s, 500)))));
}

/// Guarda os valores usados e a hora. O gatilho do banco mantém só os 10 últimos de cada campo.
pub fn usar_prompt(c: &mut Connection, conta: i64, id: i64, valores: &[(String, String)]) -> Sql<Option<Prompt>> {
    let Some(p) = prompts(c, conta)?.into_iter().find(|p| p.id == Some(id)) else { return Ok(None) };
    let t = c.transaction()?;
    let hora = agora();
    t.execute("UPDATE prompts SET usado_em=?2 WHERE id=?1", [id, hora])?;
    for (campo, valor) in valores {
        guardar_valor(&t, id, campo, valor, hora)?;
    }
    t.commit()?;
    Ok(Some(p))
}
fn guardar_valor(c: &Connection, prompt: i64, campo: &str, valor: &str, hora: i64) -> Sql<()> {
    c.execute("DELETE FROM valores WHERE prompt_id=?1 AND campo=?2 AND valor=?3", params![prompt, campo, valor])?;
    c.execute("INSERT INTO valores VALUES (?1,?2,?3,?4)", params![prompt, campo, valor, hora]).map(|_| ())
}

// ---------- Última configuração e como a conta abre ----------
pub fn ultima(c: &Connection, conta: i64) -> Sql<Option<Ultima>> {
    c.query_row(&format!("SELECT perfil_id, {CFG}, texto FROM ultima WHERE conta_id=?1"), [conta], |r| {
        Ok(Ultima { perfil_id: r.get(0)?, config: Config::ler(r, 1)?, texto: r.get(6)? })
    })
    .optional()
}

pub fn gravar_ultima(c: &Connection, conta: i64, u: &Ultima) -> Sql<()> {
    let g = &u.config;
    // Perfil que não é desta conta, ou que já foi excluído, vira "nenhum".
    c.execute(
        "INSERT INTO ultima (conta_id, perfil_id, modo, modelo, modelo_nome, opcoes, quantidade, texto, gravado_em)
         VALUES (?1,(SELECT id FROM perfis WHERE id=?2 AND conta_id=?1),?3,?4,?5,?6,?7,?8,?9)
         ON CONFLICT(conta_id) DO UPDATE SET perfil_id=excluded.perfil_id, modo=excluded.modo, modelo=excluded.modelo,
           modelo_nome=excluded.modelo_nome, opcoes=excluded.opcoes, quantidade=excluded.quantidade, texto=excluded.texto, gravado_em=excluded.gravado_em",
        params![conta, u.perfil_id, g.modo, g.modelo, g.modelo_nome, g.json(), g.quantidade, u.texto, agora()],
    )
    .map(|_| ())
}
/// Foi para um modo que o app não acompanha (Áudio): mantém a última configuração, mas não a repõe ao abrir.
pub fn ultimo_modo(c: &Connection, conta: i64, modo: &str) -> Sql<()> {
    c.execute("UPDATE ultima SET modo=?2 WHERE conta_id=?1", params![conta, modo]).map(|_| ())
}

pub fn inicio(c: &Connection, conta: i64) -> Sql<Option<i64>> {
    c.query_row("SELECT perfil_id FROM inicio WHERE conta_id=?1", [conta], |r| r.get(0)).optional()
}
pub fn definir_inicio(c: &Connection, conta: i64, perfil: Option<i64>) -> Sql<()> {
    match perfil {
        Some(p) => c.execute("INSERT INTO inicio VALUES (?1,?2) ON CONFLICT(conta_id) DO UPDATE SET perfil_id=excluded.perfil_id", [conta, p]),
        None => c.execute("DELETE FROM inicio WHERE conta_id=?1", [conta]),
    }
    .map(|_| ())
}

// ---------- Histórico ----------
pub fn registrar(c: &Connection, conta: i64, texto: &str, g: &Config) -> Sql<()> {
    registrar_em(c, conta, &Feito { id: 0, texto: texto.into(), config: g.clone(), criado_em: agora() }).map(|_| ())
}
/// Registra com a hora original. Devolve o número que a linha ganhou.
pub fn registrar_em(c: &Connection, conta: i64, f: &Feito) -> Sql<i64> {
    let g = &f.config;
    c.execute(
        "INSERT INTO historico (conta_id, texto, modo, modelo, modelo_nome, opcoes, quantidade, criado_em) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
        params![conta, f.texto, g.modo, g.modelo, g.modelo_nome, g.json(), g.quantidade, f.criado_em],
    )?;
    Ok(c.last_insert_rowid())
}
/// Do mais antigo ao mais novo, sem páginas.
pub fn historico_inteiro(c: &Connection, conta: i64) -> Sql<Vec<Feito>> {
    c.prepare_cached(&format!("SELECT id, texto, {CFG}, criado_em FROM historico WHERE conta_id=?1 ORDER BY id"))?.query_map([conta], feito)?.collect()
}
fn feito(r: &Row) -> Sql<Feito> {
    Ok(Feito { id: r.get(0)?, texto: r.get(1)?, config: Config::ler(r, 2)?, criado_em: r.get(7)? })
}
/// Mais novos primeiro. `antes` é o último id já mostrado.
pub fn historico(c: &Connection, conta: i64, busca: &str, antes: Option<i64>) -> Sql<Vec<Feito>> {
    c.prepare_cached(&format!(
        "SELECT id, texto, {CFG}, criado_em FROM historico WHERE conta_id=?1 AND (?2 IS NULL OR (criado_em, id) < (SELECT criado_em, id FROM historico WHERE id=?2))
         AND instr(lower(texto), lower(?3)) > 0 ORDER BY criado_em DESC, id DESC LIMIT {PAGINA}"
    ))?
    .query_map(params![conta, antes, busca], feito)?
    .collect()
}
pub fn do_historico(c: &Connection, conta: i64, id: i64) -> Sql<Option<Feito>> {
    c.query_row(&format!("SELECT id, texto, {CFG}, criado_em FROM historico WHERE id=?1 AND conta_id=?2"), [id, conta], feito).optional()
}
pub fn limpar_historico(c: &Connection, conta: i64) -> Sql<()> {
    c.execute("DELETE FROM historico WHERE conta_id=?1", [conta]).map(|_| ())
}

// ---------- Fábrica, cópia entre contas e arquivo ----------
pub fn fabrica(c: &mut Connection, conta: i64) -> Sql<()> {
    let p = crate::fabrica::atual(c).pacote;
    juntar(c, conta, &p)
}

pub fn pacote(c: &Connection, conta: i64) -> Sql<Pacote> {
    Ok(Pacote { perfis: perfis(c, conta)?, prompts: prompts(c, conta)? })
}

/// Só os escolhidos. Prompt com perfil leva o perfil junto.
pub fn recorte(mut p: Pacote, tipo: Tipo, ids: &[i64]) -> Pacote {
    let tem = |id: Option<i64>| id.is_some_and(|i| ids.contains(&i));
    match tipo {
        Tipo::Perfis => {
            p.prompts.clear();
            p.perfis.retain(|x| tem(x.id));
        }
        Tipo::Prompts => {
            p.prompts.retain(|x| tem(x.id));
            let ligados: Vec<_> = p.prompts.iter().filter_map(|x| x.perfil_id).collect();
            p.perfis.retain(|x| x.id.is_some_and(|i| ligados.contains(&i)));
        }
    }
    p
}

/// Acrescenta à conta sem apagar nada. Item idêntico a um que já existe não é duplicado.
pub fn juntar(c: &mut Connection, conta: i64, p: &Pacote) -> Sql<()> {
    let t = c.transaction()?;
    juntar_em(&t, conta, p)?;
    t.commit()
}
/// O mesmo, dentro de uma mudança maior. Devolve em que perfil daqui cada perfil de lá virou.
pub fn juntar_em(t: &Connection, conta: i64, p: &Pacote) -> Sql<std::collections::HashMap<i64, i64>> {
    let (tem_perfis, tem_prompts) = (perfis(t, conta)?, prompts(t, conta)?);
    let mut novos = std::collections::HashMap::new();
    for x in &p.perfis {
        let igual = tem_perfis.iter().find(|y| y.nome == x.nome && y.config == x.config).and_then(|y| y.id);
        let id = match igual {
            Some(id) => Some(id),
            None => salvar_perfil(t, conta, &Perfil { id: None, ..x.clone() })?,
        };
        if let (Some(de), Some(para)) = (x.id, id) {
            novos.insert(de, para);
        }
    }
    for x in &p.prompts {
        let perfil_id = x.perfil_id.and_then(|i| novos.get(&i).copied());
        if tem_prompts.iter().any(|y| y.titulo == x.titulo && y.texto == x.texto) {
            continue;
        }
        salvar_prompt(t, conta, &Prompt { id: None, perfil_id, ..x.clone() })?;
    }
    Ok(novos)
}

/// Limpa o que veio de um arquivo. `None` se algo não tem a forma esperada.
pub fn conferir(mut p: Pacote) -> Option<Pacote> {
    if p.perfis.len() > 2000 || p.prompts.len() > 5000 {
        return None;
    }
    for x in &mut p.perfis {
        x.nome = limpar_nome(&x.nome, 60)?;
        if !x.config.valida() {
            return None;
        }
    }
    for x in &mut p.prompts {
        x.titulo = limpar_nome(&x.titulo, 80)?;
        x.texto = limpar_texto(&x.texto);
        x.categoria = x.categoria.as_deref().and_then(|s| limpar_nome(s, 40));
        limpar_valores(&mut x.valores);
    }
    Some(p)
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::banco;

    fn novo() -> Connection {
        let mut c = banco::abrir(std::path::Path::new(":memory:")).unwrap();
        for p in ["a", "b"] {
            banco::adicionar(&mut c, p).unwrap();
        }
        c
    }

    #[test]
    fn conta_nova_vem_de_fabrica() {
        let c = novo();
        let nomes: Vec<_> = perfis(&c, 1).unwrap().into_iter().map(|p| p.nome).collect();
        assert_eq!(nomes, ["Padrão", "Máxima 8K", "Rápido", "Sem fundo"]);
        let p = prompts(&c, 2).unwrap();
        assert_eq!(p.len(), 3);
        // O perfil ligado é o da própria conta, não o da outra.
        assert!(perfis(&c, 2).unwrap().iter().any(|x| x.id == p[0].perfil_id));
        assert!(conferir(pacote(&c, 1).unwrap()).is_some());
    }

    #[test]
    fn uma_conta_nao_mexe_na_outra() {
        let mut c = novo();
        let mut alheio = perfis(&c, 2).unwrap().remove(0);
        alheio.nome = "invadido".into();
        assert_eq!(salvar_perfil(&c, 1, &alheio).unwrap(), None);
        excluir(&c, 1, Tipo::Perfis, alheio.id.unwrap()).unwrap();
        assert_eq!(perfis(&c, 2).unwrap().len(), 4);
        assert!(definir_inicio(&c, 1, alheio.id).is_err());
        let p = prompts(&c, 2).unwrap()[0].id.unwrap();
        assert!(usar_prompt(&mut c, 1, p, &[]).unwrap().is_none());
        let u = Ultima { perfil_id: alheio.id, config: alheio.config, texto: "x".into() };
        gravar_ultima(&c, 1, &u).unwrap();
        assert_eq!(ultima(&c, 1).unwrap().unwrap().perfil_id, None);
    }

    #[test]
    fn valores_do_mais_novo_ao_mais_velho_sem_repetir() {
        let mut c = novo();
        let id = prompts(&c, 1).unwrap()[0].id.unwrap();
        for i in (0..12).chain([5]) {
            usar_prompt(&mut c, 1, id, &[("material".into(), format!("v{i}"))]).unwrap();
            std::thread::sleep(std::time::Duration::from_millis(2));
        }
        let p = prompts(&c, 1).unwrap().into_iter().find(|p| p.id == Some(id)).unwrap();
        let v: Vec<_> = p.valores["material"].as_array().unwrap().iter().map(|v| v.as_str().unwrap()).collect();
        assert_eq!(v, ["v5", "v11", "v10", "v9", "v8", "v7", "v6", "v4", "v3", "v2"]);
    }

    #[test]
    fn copiar_leva_o_perfil_e_nao_duplica() {
        let mut c = novo();
        let g = Config { modo: "image".into(), modelo: "m".into(), modelo_nome: "M".into(), opcoes: Map::new(), quantidade: 2 };
        let perfil = salvar_perfil(&c, 1, &Perfil { id: None, nome: "Meu".into(), config: g }).unwrap();
        let id = salvar_prompt(&c, 1, &Prompt { titulo: "T".into(), texto: "a [b]".into(), perfil_id: perfil, ..Default::default() }).unwrap().unwrap();
        usar_prompt(&mut c, 1, id, &[("b".into(), "valor".into())]).unwrap();
        for _ in 0..2 {
            let r = recorte(pacote(&c, 1).unwrap(), Tipo::Prompts, &[id]);
            juntar(&mut c, 2, &r).unwrap();
        }
        let (pf, pr) = (perfis(&c, 2).unwrap(), prompts(&c, 2).unwrap());
        assert_eq!((pf.len(), pr.len()), (5, 4));
        let t = pr.iter().find(|p| p.titulo == "T").unwrap();
        assert_eq!(t.perfil_id, pf.iter().find(|p| p.nome == "Meu").unwrap().id);
        assert_eq!(t.valores["b"][0], "valor");
    }

    #[test]
    fn texto_inicial_do_campo_e_gravado_trocado_e_apagado() {
        let c = novo();
        let com = |v: Value| Prompt { titulo: "T".into(), texto: "a [b]".into(), valores: v.as_object().unwrap().clone(), ..Default::default() };
        let mut p = com(serde_json::json!({ "b": ["um", "dois"] }));
        p.id = salvar_prompt(&c, 1, &p).unwrap();
        let ver = || prompts(&c, 1).unwrap().into_iter().find(|x| x.id == p.id).unwrap().valores;
        assert_eq!(Value::Object(ver()), serde_json::json!({ "b": ["um", "dois"] }));
        salvar_prompt(&c, 1, &Prompt { id: p.id, ..com(serde_json::json!({ "c": ["três"] })) }).unwrap();
        assert_eq!(Value::Object(ver()), serde_json::json!({ "c": ["três"] }));
        // De outra conta, nada muda.
        assert_eq!(salvar_prompt(&c, 2, &Prompt { id: p.id, ..com(serde_json::json!({})) }).unwrap(), None);
        assert_eq!(ver().len(), 1);
    }

    #[test]
    fn historico_busca_pagina_e_limpa() {
        let c = novo();
        let g = perfis(&c, 1).unwrap().remove(0).config;
        for i in 0..150 {
            registrar(&c, 1, &format!("Texto {i} 100%"), &g).unwrap();
        }
        let a = historico(&c, 1, "", None).unwrap();
        assert_eq!((a.len(), a[0].texto.as_str()), (100, "Texto 149 100%"));
        assert_eq!(historico(&c, 1, "", Some(a[99].id)).unwrap().len(), 50);
        assert_eq!(historico(&c, 1, "TEXTO 7 100%", None).unwrap().len(), 1);
        assert!(historico(&c, 2, "", None).unwrap().is_empty());
        assert!(do_historico(&c, 2, a[0].id).unwrap().is_none());
        limpar_historico(&c, 1).unwrap();
        assert!(historico(&c, 1, "", None).unwrap().is_empty());
    }

    #[test]
    fn recusa_configuracao_estranha() {
        let boa = Config { modo: "image".into(), modelo: "gpt-image-2.6".into(), modelo_nome: "GPT".into(), opcoes: Map::new(), quantidade: 1 };
        assert!(boa.valida());
        let com = |k: &str, v: Value| {
            let mut c = boa.clone();
            c.opcoes.insert(k.into(), v);
            c.valida()
        };
        assert!(com("aspectRatio", "16:9".into()) && com("x", true.into()));
        assert!(!com("a\"]", "v".into()) && !com("a", serde_json::json!({"b": 1})) && !com("a", "x\ny".into()));
        assert!(!Config { modelo: "a\"] , *".into(), ..boa.clone() }.valida());
        assert!(!Config { quantidade: 0, ..boa.clone() }.valida());
        assert!(Config { modo: "video".into(), ..boa.clone() }.valida());
        assert!(!Config { modo: "audio".into(), ..boa }.valida());
        assert_eq!(limpar_texto("a\r\nb\u{0}\u{7}ç"), "a\nbç");
    }
}
