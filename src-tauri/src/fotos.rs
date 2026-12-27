//! Etiquetas das fotos e últimas cópias. As etiquetas ficam só no banco deste PC; as cópias, só na memória.
use crate::{
    area,
    biblioteca::{agora, limpar_nome},
    comandos::{conta_de, falha, Medidas, R},
    geracao::{avisar, avisar_painel, ler, mudar},
    imagem::{validar_url, Original},
    navegador,
    reducao::{medidas, Reducao},
    tudo::FotoDe,
    App,
};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::{collections::VecDeque, sync::Arc};
use tauri::{AppHandle, Manager, State, Webview};

type Sql<T> = rusqlite::Result<T>;
const PAGINA: i64 = 60;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Etiqueta {
    #[serde(default)]
    pub id: Option<i64>,
    pub nome: String,
    pub cor: i64,
}

/// Foto como o site a mostra. `url` é o original; a prévia serve só de miniatura.
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Foto {
    pub url: String,
    pub previa: Option<String>,
    pub nome: String,
}
impl Foto {
    pub fn limpa(self) -> R<Self> {
        validar_url(&self.url)?;
        let nome = limpar_nome(&self.nome, 200).unwrap_or_default();
        Ok(Foto { previa: self.previa.filter(|p| validar_url(p).is_ok()), nome, ..self })
    }
    /// O endereço sem parâmetros: eles mudam a cada visita, a foto é a mesma.
    pub fn chave(&self) -> R<String> {
        let mut u = validar_url(&self.url)?;
        u.set_query(None);
        u.set_fragment(None);
        Ok(u.into())
    }
}

// ---------- Banco ----------
pub fn etiquetas(c: &Connection) -> Sql<Vec<Etiqueta>> {
    c.prepare_cached("SELECT id, nome, cor FROM etiquetas ORDER BY id")?
        .query_map([], |r| Ok(Etiqueta { id: r.get(0)?, nome: r.get(1)?, cor: r.get(2)? }))?
        .collect()
}
fn lista(texto: String) -> Value {
    serde_json::from_str(&texto).unwrap_or_default()
}
/// `{ endereço da foto: [etiquetas] }`, para a página marcar a grade.
pub fn marcas(c: &Connection, conta: i64) -> Sql<Map<String, Value>> {
    c.prepare_cached("SELECT chave, json_group_array(etiqueta_id) FROM fotos JOIN marcas ON foto_id = id WHERE conta_id = ?1 GROUP BY id")?
        .query_map([conta], |r| Ok((r.get(0)?, lista(r.get(1)?))))?
        .collect()
}
pub fn salvar_etiqueta(c: &Connection, e: &Etiqueta) -> Sql<Option<i64>> {
    match e.id {
        Some(id) => Ok((c.execute("UPDATE etiquetas SET nome=?2, cor=?3 WHERE id=?1", params![id, e.nome, e.cor])? > 0).then_some(id)),
        None => {
            c.execute("INSERT INTO etiquetas (nome, cor) VALUES (?1,?2)", params![e.nome, e.cor])?;
            Ok(Some(c.last_insert_rowid()))
        }
    }
}
/// Marca ou desmarca. Foto sem nenhuma etiqueta sai do banco sozinha. `false` se a etiqueta não existe mais.
fn marcar(c: &mut Connection, conta: i64, chave: &str, f: &Foto, etiqueta: i64, marcada: bool) -> Sql<bool> {
    let t = c.transaction()?;
    if marcada {
        if t.query_row("SELECT 1 FROM etiquetas WHERE id=?1", [etiqueta], |_| Ok(())).optional()?.is_none() {
            return Ok(false);
        }
        t.execute(
            "INSERT INTO fotos (conta_id, chave, url, previa, nome, criado_em) VALUES (?1,?2,?3,?4,?5,?6)
             ON CONFLICT(conta_id, chave) DO UPDATE SET url=excluded.url, previa=coalesce(excluded.previa, previa), nome=excluded.nome",
            params![conta, chave, f.url, f.previa, f.nome, agora()],
        )?;
        t.execute("INSERT OR IGNORE INTO marcas SELECT id, ?3 FROM fotos WHERE conta_id=?1 AND chave=?2", params![conta, chave, etiqueta])?;
    } else {
        t.execute(
            "DELETE FROM marcas WHERE etiqueta_id=?3 AND foto_id=(SELECT id FROM fotos WHERE conta_id=?1 AND chave=?2)",
            params![conta, chave, etiqueta],
        )?;
    }
    t.commit()?;
    Ok(true)
}
/// Todas as fotos de uma conta, da mais antiga à mais nova, com as etiquetas de cada uma.
pub fn todas(c: &Connection, conta: i64) -> Sql<Vec<FotoDe>> {
    c.prepare_cached("SELECT url, previa, nome, criado_em, (SELECT json_group_array(etiqueta_id) FROM (SELECT etiqueta_id FROM marcas WHERE foto_id = id ORDER BY etiqueta_id)) FROM fotos WHERE conta_id=?1 ORDER BY id")?
        .query_map([conta], |r| {
            let foto = Foto { url: r.get(0)?, previa: r.get(1)?, nome: r.get(2)? };
            Ok(FotoDe { foto, criado_em: r.get(3)?, etiquetas: serde_json::from_str(&r.get::<_, String>(4)?).unwrap_or_default() })
        })?
        .collect()
}
/// Põe as etiquetas na foto. Com `so_estas`, tira as outras; foto que fica sem nenhuma sai do banco.
pub fn guardar(c: &Connection, conta: i64, f: &FotoDe, etiquetas: impl Iterator<Item = i64>, so_estas: bool) -> Sql<()> {
    let Ok(chave) = f.foto.chave() else { return Ok(()) };
    let quais: Vec<i64> = etiquetas.collect();
    if !quais.is_empty() {
        c.execute(
            "INSERT INTO fotos (conta_id, chave, url, previa, nome, criado_em) VALUES (?1,?2,?3,?4,?5,?6) ON CONFLICT(conta_id, chave) DO NOTHING",
            params![conta, chave, f.foto.url, f.foto.previa, f.foto.nome, f.criado_em],
        )?;
    }
    for e in &quais {
        let q = "INSERT OR IGNORE INTO marcas SELECT f.id, e.id FROM fotos f, etiquetas e WHERE f.conta_id=?1 AND f.chave=?2 AND e.id=?3";
        c.execute(q, params![conta, chave, e])?;
    }
    if so_estas {
        let q = "DELETE FROM marcas WHERE foto_id=(SELECT id FROM fotos WHERE conta_id=?1 AND chave=?2) AND etiqueta_id NOT IN (SELECT value FROM json_each(?3))";
        c.execute(q, params![conta, chave, json!(quais).to_string()])?;
    }
    Ok(())
}
fn foto(c: &Connection, conta: i64, id: i64) -> Sql<Option<Foto>> {
    c.query_row("SELECT url, previa, nome FROM fotos WHERE id=?1 AND conta_id=?2", [id, conta], |r| {
        Ok(Foto { url: r.get(0)?, previa: r.get(1)?, nome: r.get(2)? })
    })
    .optional()
}
/// Mais novas primeiro, com quantas fotos cada etiqueta tem nesta conta.
/// Vídeo só se baixa: não se copia nem abre no visor de fotos.
fn e_video(url: &str) -> bool {
    let limpo = url.split(['?', '#']).next().unwrap_or_default().to_lowercase();
    [".mp4", ".m4v", ".mov", ".webm"].iter().any(|f| limpo.ends_with(f))
}
fn listar(c: &Connection, conta: i64, etiqueta: Option<i64>, antes: Option<i64>) -> Sql<Value> {
    let fotos: Vec<Value> = c
        .prepare_cached(&format!(
            "SELECT id, previa, nome, criado_em, (SELECT json_group_array(etiqueta_id) FROM marcas WHERE foto_id = id), url FROM fotos
             WHERE conta_id=?1 AND id < ?2 AND (?3 IS NULL OR EXISTS (SELECT 1 FROM marcas WHERE foto_id = id AND etiqueta_id = ?3))
             ORDER BY id DESC LIMIT {PAGINA}"
        ))?
        .query_map(params![conta, antes.unwrap_or(i64::MAX), etiqueta], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?, "previa": r.get::<_, Option<String>>(1)?, "nome": r.get::<_, String>(2)?,
                "criado_em": r.get::<_, i64>(3)?, "etiquetas": lista(r.get(4)?), "video": e_video(&r.get::<_, String>(5)?),
            }))
        })?
        .collect::<Sql<_>>()?;
    let contagem: Map<String, Value> = c
        .prepare_cached("SELECT etiqueta_id, count(*) FROM marcas JOIN fotos ON id = foto_id WHERE conta_id=?1 GROUP BY etiqueta_id")?
        .query_map([conta], |r| Ok((r.get::<_, i64>(0)?.to_string(), r.get::<_, i64>(1)?.into())))?
        .collect::<Sql<_>>()?;
    Ok(json!({ "tem_mais": fotos.len() as i64 == PAGINA, "fotos": fotos, "contagem": contagem }))
}

// ---------- Últimas cópias ----------
const MAX_COPIAS: usize = 10;
const MAX_MEMORIA: usize = 300 * 1024 * 1024;

struct Copia {
    id: u32,
    conta: i64,
    original: Arc<Original>,
    reducao: Option<Reducao>,
    previa: Option<String>,
    em: i64,
}
#[derive(Default)]
pub struct Copias {
    lista: VecDeque<Copia>,
    proximo: u32,
}
impl Copias {
    /// Põe na frente. A mesma imagem na mesma medida não aparece duas vezes, e as mais velhas saem quando passa do limite.
    pub fn guardar(&mut self, conta: i64, original: Arc<Original>, reducao: Option<Reducao>, previa: Option<String>) {
        self.lista.retain(|c| c.original.url != original.url || c.reducao != reducao);
        self.proximo = self.proximo.wrapping_add(1);
        self.lista.push_front(Copia { id: self.proximo, conta, original, reducao, previa, em: agora() });
        let mut soma = 0;
        let cabem = self.lista.iter().take_while(|c| {
            soma += c.original.bytes.len();
            soma <= MAX_MEMORIA
        });
        let n = cabem.count().clamp(1, MAX_COPIAS);
        self.lista.truncate(n);
    }
    pub fn esquecer(&mut self, conta: i64) {
        self.lista.retain(|c| c.conta != conta);
    }
    pub fn resumo(&self) -> Vec<Value> {
        let um = |c: &Copia| {
            let (largura, altura) = medidas(&c.original, c.reducao);
            json!({ "id": c.id, "previa": c.previa, "nome": c.original.nome, "largura": largura, "altura": altura, "em": c.em })
        };
        self.lista.iter().map(um).collect()
    }
}

#[tauri::command(async)]
pub fn copia_repetir(app: AppHandle, s: State<App>, id: u32) -> R<Medidas> {
    let (conta, o, reducao, previa) = {
        let m = s.copias.lock().unwrap();
        let c = m.lista.iter().find(|c| c.id == id).ok_or("sumiu")?;
        (c.conta, c.original.clone(), c.reducao, c.previa.clone())
    };
    area::copiar(&app, &o, reducao)?;
    s.copias.lock().unwrap().guardar(conta, o.clone(), reducao, previa);
    avisar_painel(&app);
    Ok(medidas(&o, reducao).into())
}

#[tauri::command]
pub fn copias_limpar(app: AppHandle, s: State<App>) {
    *s.copias.lock().unwrap() = Copias::default();
    avisar_painel(&app);
}

// ---------- Site ----------
/// Marca uma foto pelo botão direito. Sem etiqueta, abre o painel para criar uma já ligada a ela.
#[tauri::command]
pub async fn foto_marcar(app: AppHandle, w: Webview, foto: Foto, etiqueta: Option<i64>, marcada: bool) -> R<()> {
    let conta = conta_de(&w)?;
    let foto = foto.limpa()?;
    let s = app.state::<App>();
    let Some(etiqueta) = etiqueta else {
        {
            let mut tela = s.tela.lock().unwrap();
            if tela.ativa != conta {
                return Err("ocupado");
            }
            tela.lateral = true;
            *s.foto.lock().unwrap() = Some(json!({ "conta": conta, "foto": foto }));
        }
        return navegador::abrir_painel(&app, "nova-etiqueta").map_err(falha);
    };
    gravar_marca(&app, conta, &foto, etiqueta, marcada)
}
fn gravar_marca(app: &AppHandle, conta: i64, foto: &Foto, etiqueta: i64, marcada: bool) -> R<()> {
    let chave = foto.chave()?;
    if !mudar(&app.state::<App>(), |c| marcar(c, conta, &chave, foto, etiqueta, marcada))? {
        return Err("sumiu");
    }
    mudou(app, conta);
    Ok(())
}
fn mudou(app: &AppHandle, conta: i64) {
    avisar(app, conta);
    if let Some(p) = app.get_webview("painel") {
        let _ = p.eval("window.fotosMudaram?.()");
    }
}
/// Etiquetas valem para todas as contas: cada página aberta precisa saber.
pub fn mudaram_etiquetas(app: &AppHandle) {
    for nome in app.webviews().keys() {
        if let Some(id) = nome.strip_prefix("conta-").and_then(|n| n.parse().ok()) {
            avisar(app, id);
        }
    }
    if let Some(p) = app.get_webview("painel") {
        let _ = p.eval("window.fotosMudaram?.()");
    }
}

// ---------- Painel ----------
#[tauri::command]
pub fn fotos(s: State<App>, conta: i64, etiqueta: Option<i64>, antes: Option<i64>) -> R<Value> {
    ler(&s, |c| listar(c, conta, etiqueta, antes))
}

/// Cria ou altera. Com `foto`, a etiqueta nova já entra nela.
#[tauri::command]
pub fn etiqueta_salvar(app: AppHandle, s: State<App>, conta: i64, mut etiqueta: Etiqueta, foto: Option<Foto>) -> R<()> {
    etiqueta.nome = limpar_nome(&etiqueta.nome, 40).ok_or("sem_nome")?;
    if !(0..8).contains(&etiqueta.cor) {
        return Err("acao");
    }
    let id = ler(&s, |c| salvar_etiqueta(c, &etiqueta))?.ok_or("sumiu")?;
    if let Some(f) = foto {
        gravar_marca(&app, conta, &f.limpa()?, id, true)?;
    }
    mudaram_etiquetas(&app);
    Ok(())
}

#[tauri::command]
pub fn etiqueta_excluir(app: AppHandle, s: State<App>, id: i64) -> R<()> {
    ler(&s, |c| c.execute("DELETE FROM etiquetas WHERE id=?1", [id]))?;
    mudaram_etiquetas(&app);
    Ok(())
}

#[tauri::command]
pub fn foto_etiqueta(app: AppHandle, s: State<App>, conta: i64, id: i64, etiqueta: i64, marcada: bool) -> R<()> {
    let f = ler(&s, |c| foto(c, conta, id))?.ok_or("sumiu")?;
    gravar_marca(&app, conta, &f, etiqueta, marcada)
}

/// Copiar, baixar ou ver uma foto da lista: quem busca o original é a página da conta, como sempre.
#[tauri::command]
pub fn foto_acao(app: AppHandle, s: State<App>, conta: i64, id: i64, acao: String) -> R<()> {
    if !["copiar", "baixar", "ver"].contains(&acao.as_str()) {
        return Err("acao");
    }
    let f = ler(&s, |c| foto(c, conta, id))?.ok_or("sumiu")?;
    let w = app.get_webview(&navegador::rotulo(conta)).ok_or("conta")?;
    w.eval(format!("window.__multiPicsart?.foto({},{})", json!(f), json!(acao))).map_err(falha)
}

#[cfg(test)]
mod testes {
    use super::*;
    use image::ImageFormat;

    fn banco() -> Connection {
        let mut c = crate::banco::abrir(std::path::Path::new(":memory:")).unwrap();
        for p in ["a", "b"] {
            crate::banco::adicionar(&mut c, p).unwrap();
        }
        c
    }
    fn uma(n: &str) -> Foto {
        Foto { url: format!("https://gcdn.picsart.com/{n}?token=1"), previa: Some("https://evil.example/x".into()), nome: "a\nb".into() }
    }

    #[test]
    fn endereco_perde_os_parametros_e_so_vale_do_picsart() {
        let f = uma("x").limpa().unwrap();
        assert_eq!((f.chave().unwrap().as_str(), f.nome.as_str()), ("https://gcdn.picsart.com/x", "ab"));
        assert!(f.previa.is_none());
        assert!(Foto { url: "https://evil.example/x".into(), ..uma("x") }.limpa().is_err());
    }

    #[test]
    fn marcas_por_conta_e_foto_sem_etiqueta_some() {
        let mut c = banco();
        let f = uma("x");
        let k = f.chave().unwrap();
        for e in [1, 2, 2] {
            assert!(marcar(&mut c, 1, &k, &f, e, true).unwrap());
        }
        assert!(!marcar(&mut c, 1, &k, &f, 99, true).unwrap());
        assert_eq!(marcas(&c, 1).unwrap()[&k], json!([1, 2]));
        assert!(marcas(&c, 2).unwrap().is_empty());
        let l = listar(&c, 1, Some(2), None).unwrap();
        assert_eq!((l["fotos"].as_array().unwrap().len(), &l["contagem"]), (1, &json!({ "1": 1, "2": 1 })));
        let id = l["fotos"][0]["id"].as_i64().unwrap();
        assert!(foto(&c, 2, id).unwrap().is_none());
        // Excluir a etiqueta e tirar a outra: a foto não fica solta no banco.
        c.execute("DELETE FROM etiquetas WHERE id=1", []).unwrap();
        assert_eq!(marcas(&c, 1).unwrap()[&k], json!([2]));
        marcar(&mut c, 1, &k, &f, 2, false).unwrap();
        assert!(foto(&c, 1, id).unwrap().is_none());
        // Remover a conta leva as fotos dela.
        marcar(&mut c, 2, &k, &f, 2, true).unwrap();
        crate::banco::remover(&c, 2).unwrap();
        assert_eq!(c.query_row("SELECT (SELECT count(*) FROM fotos) + (SELECT count(*) FROM marcas)", [], |r| r.get::<_, i64>(0)).unwrap(), 0);
    }

    #[test]
    fn so_dez_copias_sem_repetir_e_com_teto_de_memoria() {
        let o = |n: usize, bytes: usize| Arc::new(Original { url: format!("u{n}"), nome: "n".into(), bytes: vec![0; bytes], formato: ImageFormat::Png, largura: 1, altura: 1 });
        let mut c = Copias::default();
        for n in 0..12 {
            c.guardar(1 + n as i64 % 2, o(n, 10), None, None);
        }
        assert_eq!((c.lista.len(), c.lista[0].original.url.as_str()), (10, "u11"));
        c.guardar(1, o(5, 10), None, None);
        assert_eq!((c.lista.len(), c.lista[0].original.url.as_str()), (10, "u5"));
        // A mesma foto em outra medida é outra cópia.
        c.guardar(1, o(5, 10), Reducao::try_from(50).ok(), None);
        assert_eq!((c.lista.len(), c.lista[1].original.url.as_str()), (10, "u5"));
        c.guardar(2, o(20, MAX_MEMORIA), None, None);
        assert_eq!(c.lista.len(), 1);
        c.esquecer(2);
        assert!(c.resumo().is_empty());
    }
}
