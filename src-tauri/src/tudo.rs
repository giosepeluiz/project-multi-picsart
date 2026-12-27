//! Todos os dados e preferências num pacote só: o arquivo de exportar e importar e a sincronização com o celular.
//! O login do PicsArt nunca entra aqui. O app Android lê e escreve o mesmo formato (`Tudo.kt`).
use crate::{
    banco,
    biblioteca::{self as bib, limpar_nome, limpar_texto, Feito, Pacote, Tipo},
    blocos::{self, Bloco},
    comandos::{aplicar_preferencia, avisar_barra, falha, gravar, R},
    fabrica,
    fotos::{self, Etiqueta, Foto},
    geracao::{avisar, ler, mudar},
    navegador, App,
};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, HashSet};
use tauri::{AppHandle, State};

type Sql<T> = rusqlite::Result<T>;
const FORMATO: &str = "multi-picsart";
const VERSAO: u32 = 2;
pub const MAX_BYTES: u64 = 64 * 1024 * 1024;

/// Preferências que valem no PC e no celular, com os valores aceitos.
pub const PREFERENCIAS: [(&str, &[&str]); 8] = [
    ("tema", &["sistema", "claro", "escuro"]),
    ("fonte", &["pequeno", "medio", "grande", "muito-grande"]),
    ("idioma", &["sistema", "pt-BR", "pt-PT", "en", "es"]),
    ("formato", &["original", "ultimo", "png", "jpeg-baixa", "jpeg-media", "jpeg-alta", "webp", "pdf", "jxl"]),
    ("ultimoFormato", &["original", "png", "jpeg-baixa", "jpeg-media", "jpeg-alta", "webp", "pdf", "jxl"]),
    ("memoria", &["15", "30", "60", "nunca"]),
    ("atualizar", &["sim", "nao"]),
    ("blocosImagens", &["sim", "nao"]),
];
pub fn aceita(chave: &str, valor: &str) -> bool {
    PREFERENCIAS.iter().any(|(k, v)| *k == chave && v.contains(&valor))
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct FotoDe {
    #[serde(flatten)]
    pub foto: Foto,
    pub criado_em: i64,
    pub etiquetas: Vec<i64>,
}

#[derive(Serialize, Deserialize, Default)]
pub struct DaConta {
    pub lugar: i64,
    /// Só na sincronização, para achar a mesma conta nos dois aparelhos. O arquivo não leva o nome.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub nome: Option<String>,
    /// Só na sincronização: muda quando a conta é removida e outra entra no lugar.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub marca: Option<String>,
    #[serde(default)]
    pub apelido: Option<String>,
    #[serde(default)]
    pub inicio: Option<i64>,
    #[serde(flatten)]
    pub pacote: Pacote,
    #[serde(default)]
    pub historico: Vec<Feito>,
    #[serde(default)]
    pub fotos: Vec<FotoDe>,
}

#[derive(Serialize, Deserialize)]
pub struct Tudo {
    formato: String,
    versao: u32,
    pub contas: Vec<DaConta>,
    #[serde(default)]
    pub blocos: Vec<Bloco>,
    #[serde(default)]
    pub etiquetas: Vec<Etiqueta>,
    #[serde(default)]
    pub preferencias: BTreeMap<String, String>,
}

/// Lê tudo, ou só uma conta. `sincronia` leva também o que serve para reconhecer cada conta.
pub fn reunir(c: &Connection, conta: Option<i64>, sincronia: bool) -> Sql<Tudo> {
    let contas = banco::contas(c)?.into_iter().filter(|x| conta.is_none_or(|i| i == x.id)).map(|x| {
        Ok(DaConta {
            lugar: x.id,
            nome: x.nome.filter(|_| sincronia),
            marca: sincronia.then(|| crate::sincronia::marca(&x.perfil)),
            apelido: x.apelido,
            inicio: bib::inicio(c, x.id)?,
            pacote: Pacote { perfis: bib::perfis(c, x.id)?, prompts: bib::prompts_em_ordem(c, x.id)? },
            historico: bib::historico_inteiro(c, x.id)?,
            fotos: fotos::todas(c, x.id)?,
        })
    });
    let mut preferencias = BTreeMap::new();
    // Uma conta só não leva as preferências, que são do app inteiro.
    for (k, _) in PREFERENCIAS.iter().filter(|_| conta.is_none()) {
        if let Some(v) = banco::preferencia(c, k)?.filter(|v| aceita(k, v)) {
            preferencias.insert((*k).into(), v);
        }
    }
    Ok(Tudo { formato: FORMATO.into(), versao: VERSAO, contas: contas.collect::<Sql<_>>()?, blocos: blocos::listar(c)?, etiquetas: fotos::etiquetas(c)?, preferencias })
}

/// Aceita a versão 1 (só perfis, prompts e blocos) e a 2. Com qualquer parte ruim, recusa inteiro.
pub fn abrir(bytes: &[u8]) -> R<Tudo> {
    serde_json::from_slice::<Tudo>(bytes).ok().and_then(conferir).ok_or("arquivo")
}
/// Nada entra no banco sem passar por aqui, venha de um arquivo ou do celular.
pub fn conferir(mut t: Tudo) -> Option<Tudo> {
    let lugares: HashSet<_> = t.contas.iter().map(|c| c.lugar).collect();
    if t.formato != FORMATO || !(1..=VERSAO).contains(&t.versao) || t.contas.is_empty() || t.contas.len() > banco::MAX_CONTAS as usize || lugares.len() != t.contas.len() {
        return None;
    }
    if t.blocos.len() > 1000 || t.etiquetas.len() > 1000 {
        return None;
    }
    t.blocos = t.blocos.into_iter().map(Bloco::limpo).collect::<R<_>>().ok()?;
    for e in &mut t.etiquetas {
        e.nome = limpar_nome(&e.nome, 40).filter(|_| (0..8).contains(&e.cor))?;
    }
    for c in &mut t.contas {
        if c.historico.len() > 100_000 || c.fotos.len() > 20_000 {
            return None;
        }
        c.apelido = c.apelido.as_deref().and_then(|s| limpar_nome(s, 40));
        c.pacote = bib::conferir(std::mem::take(&mut c.pacote))?;
        for f in &mut c.historico {
            f.texto = limpar_texto(&f.texto);
            if !f.config.valida() {
                return None;
            }
        }
        for f in &mut c.fotos {
            f.foto = f.foto.clone().limpa().ok()?;
        }
    }
    t.preferencias.retain(|k, v| aceita(k, v));
    Some(t)
}

/// Acrescenta o que veio de um arquivo, sem apagar nada e sem repetir o que já existe. Devolve as contas que receberam.
/// Com `conta`, tudo entra nela. Sem, cada parte vai para o mesmo lugar, e a conta que falta é criada.
pub fn juntar(c: &mut Connection, tudo: &Tudo, conta: Option<i64>) -> Sql<Vec<i64>> {
    let t = c.unchecked_transaction()?;
    blocos::juntar(&t, &tudo.blocos)?;
    let tem = fotos::etiquetas(&t)?;
    let mut etiquetas = HashMap::new();
    for e in &tudo.etiquetas {
        let id = match tem.iter().find(|x| x.nome == e.nome) {
            Some(x) => x.id,
            None => fotos::salvar_etiqueta(&t, &Etiqueta { id: None, ..e.clone() })?,
        };
        if let (Some(de), Some(para)) = (e.id, id) {
            etiquetas.insert(de, para);
        }
    }
    let mut tocadas = vec![];
    for d in &tudo.contas {
        let lugar = conta.unwrap_or(d.lugar);
        let atual = match banco::contas(&t)?.into_iter().find(|x| x.id == lugar) {
            Some(x) => x,
            None => criar_conta(&t, lugar)?,
        };
        let perfis = bib::juntar_em(&t, lugar, &d.pacote)?;
        if let (None, Some(a)) = (&atual.apelido, &d.apelido) {
            banco::renomear(&t, lugar, Some(a))?;
        }
        if let (None, Some(p)) = (bib::inicio(&t, lugar)?, d.inicio.and_then(|i| perfis.get(&i))) {
            bib::definir_inicio(&t, lugar, Some(*p))?;
        }
        let feitos = bib::historico_inteiro(&t, lugar)?;
        let ja: HashSet<_> = feitos.iter().map(|f| (f.criado_em, f.texto.as_str())).collect();
        let mut novos: Vec<_> = d.historico.iter().filter(|f| !ja.contains(&(f.criado_em, f.texto.as_str()))).collect();
        novos.sort_by_key(|f| f.criado_em);
        for f in novos {
            bib::registrar_em(&t, lugar, f)?;
        }
        for f in &d.fotos {
            fotos::guardar(&t, lugar, f, f.etiquetas.iter().filter_map(|e| etiquetas.get(e).copied()), false)?;
        }
        tocadas.push(lugar);
    }
    t.commit()?;
    Ok(tocadas)
}

/// Conta vazia num lugar certo. O login continua por fazer.
fn criar_conta(c: &Connection, lugar: i64) -> Sql<banco::Conta> {
    let perfil = crate::novo_perfil().map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(e)))?;
    c.execute("INSERT INTO contas (id, perfil) VALUES (?1, ?2)", params![lugar, perfil])?;
    Ok(banco::contas(c)?.into_iter().find(|x| x.id == lugar).expect("acabou de entrar"))
}

/// Deixa as contas de `tudo`, os blocos e as etiquetas exatamente como vieram do celular, que já juntou os dois lados.
/// Item com número positivo é daqui; com número negativo, é novo. O que não veio foi apagado. Conta que não veio não é tocada.
/// Devolve o número que cada item novo ganhou.
pub fn substituir(c: &mut Connection, tudo: &Tudo) -> Sql<BTreeMap<i64, i64>> {
    let t = c.unchecked_transaction()?;
    let mut novos = BTreeMap::new();
    let certo = |novos: &BTreeMap<i64, i64>, id: i64| if id < 0 { novos.get(&id).copied() } else { Some(id) };

    let ficam: HashSet<_> = tudo.etiquetas.iter().filter_map(|e| e.id).collect();
    for e in fotos::etiquetas(&t)?.iter().filter_map(|e| e.id).filter(|id| !ficam.contains(id)) {
        t.execute("DELETE FROM etiquetas WHERE id=?1", [e])?;
    }
    for e in &tudo.etiquetas {
        let (de, novo) = (e.id.unwrap_or(-1), e.id.is_none_or(|i| i < 0));
        if let (true, Some(id)) = (novo, fotos::salvar_etiqueta(&t, &Etiqueta { id: e.id.filter(|_| !novo), ..e.clone() })?) {
            novos.insert(de, id);
        }
    }
    let ficam: HashSet<_> = tudo.blocos.iter().filter_map(|b| b.id).collect();
    for b in blocos::listar(&t)?.iter().filter_map(|b| b.id).filter(|id| !ficam.contains(id)) {
        t.execute("DELETE FROM blocos WHERE id=?1", [b])?;
    }
    for b in &tudo.blocos {
        match b.id.filter(|i| *i > 0) {
            Some(_) => {
                blocos::salvar(&t, b)?;
            }
            None => {
                blocos::juntar(&t, std::slice::from_ref(b))?;
                let id = t.query_row("SELECT id FROM blocos WHERE grupo=?1 AND nome=?2 AND texto=?3", params![b.grupo, b.nome, b.texto], |r| r.get(0))?;
                novos.insert(b.id.unwrap_or(-1), id);
            }
        }
    }
    let mut contas: Vec<_> = tudo.contas.iter().collect();
    contas.sort_by_key(|d| d.lugar < 0); // as que já existem primeiro
    for d in contas {
        let lugar = if d.lugar > 0 {
            if !banco::contas(&t)?.iter().any(|x| x.id == d.lugar) {
                continue;
            }
            d.lugar
        } else {
            let usados: Vec<_> = banco::contas(&t)?.iter().map(|x| x.id).collect();
            let Some(livre) = (1..=banco::MAX_CONTAS).find(|i| !usados.contains(i)) else { continue };
            criar_conta(&t, livre)?;
            novos.insert(d.lugar, livre);
            livre
        };
        banco::renomear(&t, lugar, d.apelido.as_deref())?;

        let ficam: HashSet<_> = d.pacote.perfis.iter().filter_map(|p| p.id).collect();
        for p in bib::perfis(&t, lugar)?.iter().filter_map(|p| p.id).filter(|id| !ficam.contains(id)) {
            bib::excluir(&t, lugar, Tipo::Perfis, p)?;
        }
        let mut ordem = vec![];
        for p in &d.pacote.perfis {
            let id = bib::salvar_perfil(&t, lugar, &bib::Perfil { id: p.id.filter(|i| *i > 0), ..p.clone() })?;
            if let (Some(de), Some(id)) = (p.id.filter(|i| *i < 0), id) {
                novos.insert(de, id);
            }
            ordem.extend(id);
        }
        bib::ordenar_em(&t, lugar, Tipo::Perfis, &ordem)?;
        bib::definir_inicio(&t, lugar, d.inicio.and_then(|i| certo(&novos, i)).filter(|i| ordem.contains(i)))?;

        let ficam: HashSet<_> = d.pacote.prompts.iter().filter_map(|p| p.id).collect();
        for p in bib::prompts_em_ordem(&t, lugar)?.iter().filter_map(|p| p.id).filter(|id| !ficam.contains(id)) {
            bib::excluir(&t, lugar, Tipo::Prompts, p)?;
        }
        let perfis = std::mem::take(&mut ordem);
        for p in &d.pacote.prompts {
            let perfil_id = p.perfil_id.and_then(|i| certo(&novos, i)).filter(|i| perfis.contains(i));
            let id = bib::salvar_prompt(&t, lugar, &bib::Prompt { id: p.id.filter(|i| *i > 0), perfil_id, ..p.clone() })?;
            if let (Some(de), Some(id)) = (p.id.filter(|i| *i < 0), id) {
                novos.insert(de, id);
            }
            ordem.extend(id);
        }
        bib::ordenar_em(&t, lugar, Tipo::Prompts, &ordem)?;

        let ficam: HashSet<_> = d.historico.iter().map(|f| f.id).collect();
        for f in bib::historico_inteiro(&t, lugar)?.iter().filter(|f| !ficam.contains(&f.id)) {
            t.execute("DELETE FROM historico WHERE id=?1", [f.id])?;
        }
        for f in d.historico.iter().filter(|f| f.id < 0) {
            novos.insert(f.id, bib::registrar_em(&t, lugar, f)?);
        }

        let ficam = d.fotos.iter().filter_map(|f| f.foto.chave().ok()).collect::<HashSet<_>>();
        for f in fotos::todas(&t, lugar)? {
            if f.foto.chave().is_ok_and(|k| !ficam.contains(&k)) {
                fotos::guardar(&t, lugar, &f, [].into_iter(), true)?;
            }
        }
        for f in &d.fotos {
            fotos::guardar(&t, lugar, f, f.etiquetas.iter().filter_map(|e| certo(&novos, *e)), true)?;
        }
    }
    t.commit()?;
    Ok(novos)
}

/// Só as preferências com valor diferente do daqui.
pub fn diferentes(c: &Connection, preferencias: &BTreeMap<String, String>) -> Sql<BTreeMap<String, String>> {
    let mut mudaram = BTreeMap::new();
    for (k, v) in preferencias {
        if banco::preferencia(c, k)?.as_ref() != Some(v) {
            mudaram.insert(k.clone(), v.clone());
        }
    }
    Ok(mudaram)
}

/// Mostra em todas as telas o que chegou de fora e aplica estas preferências.
pub fn mostrar(app: &AppHandle, s: &App, preferencias: &BTreeMap<String, String>) -> R<()> {
    for (k, v) in preferencias {
        aplicar_preferencia(app, s, k, v)?;
    }
    ler(s, banco::contas)?.iter().for_each(|c| avisar(app, c.id));
    fotos::mudaram_etiquetas(app);
    avisar_barra(app);
    Ok(())
}

// ---------- Arquivo ----------
fn janela_de_arquivo(app: &AppHandle) -> rfd::AsyncFileDialog {
    let d = rfd::AsyncFileDialog::new().add_filter("JSON", &["json"]);
    match navegador::janela(app) {
        Some(j) => d.set_parent(&j),
        None => d,
    }
}

/// Tudo de uma conta, ou de todas, com blocos, etiquetas e preferências. O login nunca vai no arquivo.
#[tauri::command]
pub async fn exportar(app: AppHandle, s: State<'_, App>, conta: Option<i64>) -> R<bool> {
    let bytes = serde_json::to_vec_pretty(&ler(&s, |c| reunir(c, conta, false))?).map_err(falha)?;
    let Some(destino) = janela_de_arquivo(&app).set_file_name("Multi PicsArt.json").save_file().await else { return Ok(false) };
    gravar(destino.path(), &bytes).map_err(|e| {
        falha(e);
        "gravar"
    })?;
    Ok(true)
}

/// Abre o arquivo e conta o que tem nele. Nada entra no app antes da confirmação.
#[tauri::command]
pub async fn importar_abrir(app: AppHandle, s: State<'_, App>) -> R<Option<Value>> {
    let Some(f) = janela_de_arquivo(&app).pick_file().await else { return Ok(None) };
    if std::fs::metadata(f.path()).map_or(true, |m| m.len() > MAX_BYTES) {
        return Err("arquivo");
    }
    let t = abrir(&std::fs::read(f.path()).map_err(|_| "arquivo")?)?;
    let soma = |f: fn(&DaConta) -> usize| t.contas.iter().map(f).sum::<usize>();
    let resumo = json!({
        "contas": t.contas.len(), "perfis": soma(|c| c.pacote.perfis.len()), "prompts": soma(|c| c.pacote.prompts.len()),
        "historico": soma(|c| c.historico.len()), "fotos": soma(|c| c.fotos.len()), "preferencias": !t.preferencias.is_empty(),
    });
    *s.importando.lock().unwrap() = Some(t);
    Ok(Some(resumo))
}

/// Com `conta`, junta tudo nela. Sem, cada parte vai para o mesmo lugar da barra, e a conta que falta é criada.
#[tauri::command]
pub async fn importar(app: AppHandle, s: State<'_, App>, conta: Option<i64>, preferencias: bool) -> R<usize> {
    let t = s.importando.lock().unwrap().take().ok_or("arquivo")?;
    let tocadas = mudar(&s, |c| {
        let n = juntar(c, &t, conta)?;
        fabrica::traduzir(c)?;
        Ok(n)
    })?;
    let mudaram = if preferencias { ler(&s, |c| diferentes(c, &t.preferencias))? } else { Default::default() };
    mostrar(&app, &s, &mudaram)?;
    Ok(tocadas.len())
}
#[tauri::command]
pub fn importar_desistir(s: State<App>) {
    s.importando.lock().unwrap().take();
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::biblioteca::Prompt;

    fn novo(contas: usize) -> Connection {
        let mut c = banco::abrir(std::path::Path::new(":memory:")).unwrap();
        for i in 0..contas {
            banco::adicionar(&mut c, &format!("sessao-{i}")).unwrap();
        }
        c
    }
    fn igual(a: &Tudo, b: &Tudo) -> bool {
        serde_json::to_value(a).unwrap() == serde_json::to_value(b).unwrap()
    }
    fn cheio() -> Connection {
        let mut c = novo(2);
        let perfil = bib::perfis(&c, 2).unwrap().remove(2);
        bib::definir_inicio(&c, 2, perfil.id).unwrap();
        bib::registrar(&c, 2, "um gato", &perfil.config).unwrap();
        banco::renomear(&c, 2, Some("Loja")).unwrap();
        banco::identidade(&c, 2, "ana", None).unwrap();
        banco::definir(&c, "tema", "escuro").unwrap();
        banco::definir(&c, "foco", "sim").unwrap();
        let id = bib::prompts(&c, 2).unwrap()[0].id.unwrap();
        bib::usar_prompt(&mut c, 2, id, &[("material".into(), "granito".into())]).unwrap();
        let foto = Foto { url: "https://cdn.picsart.com/a.png?x=1".into(), previa: None, nome: "Gato".into() };
        fotos::guardar(&c, 2, &FotoDe { foto, criado_em: 5, etiquetas: vec![] }, [2].into_iter(), true).unwrap();
        c
    }

    #[test]
    fn arquivo_ruim_e_recusado_inteiro() {
        let cfg = r#"{"nome":"a","modelo":"m","opcoes":{},"quantidade":1}"#;
        let arq = |f: &str, v: u32, p: &str| format!(r#"{{"formato":"{f}","versao":{v},"contas":[{{"lugar":1,"perfis":[{p}],"prompts":[]}}]}}"#);
        assert_eq!(abrir(arq(FORMATO, 1, cfg).as_bytes()).ok().unwrap().contas.len(), 1);
        let com = |parte: &str| abrir(arq(FORMATO, 2, cfg).replacen('{', &format!("{{{parte},"), 1).as_bytes());
        assert_eq!(com(r#""blocos":[{"grupo":"luz","nome":"a","texto":"b"}]"#).ok().unwrap().blocos.len(), 1);
        assert!(com(r#""preferencias":{"tema":"claro","painel":"9","fonte":"x"}"#).ok().unwrap().preferencias.len() == 1);
        assert!(com(r#""blocos":[{"grupo":"x","nome":"a","texto":"b"}]"#).is_err());
        assert!(com(r#""etiquetas":[{"nome":"a","cor":9}]"#).is_err());
        let foto = arq(FORMATO, 2, cfg).replace(r#""prompts":[]"#, r#""prompts":[],"fotos":[{"url":"https://exemplo.com/a.png","previa":null,"nome":"","criado_em":1,"etiquetas":[1]}]"#);
        assert!(abrir(foto.as_bytes()).is_err());
        for ruim in [arq("x", 1, cfg), arq(FORMATO, 3, cfg), arq(FORMATO, 1, &cfg.replace("\"m\"", "\"m\\\"]\"")), arq(FORMATO, 1, &cfg.replace(":1}", ":0}")), "lixo".into()] {
            assert!(abrir(ruim.as_bytes()).is_err(), "{ruim}");
        }
    }

    #[test]
    fn arquivo_leva_tudo_menos_quem_e_a_pessoa() {
        let c = cheio();
        let texto = serde_json::to_string(&reunir(&c, None, false).unwrap()).unwrap();
        assert!(!texto.contains("\"ana\"") && !texto.contains("\"marca\"") && !texto.contains("sessao-") && !texto.contains("\"foco\""));
        let lido = abrir(texto.as_bytes()).ok().unwrap();
        let mut para = novo(1);
        for _ in 0..2 {
            // De novo não duplica nada.
            assert_eq!(juntar(&mut para, &lido, None).unwrap(), [1, 2]);
            let t = reunir(&para, Some(2), false).unwrap();
            let d = &t.contas[0];
            assert_eq!((d.apelido.as_deref(), d.pacote.perfis.len(), d.pacote.prompts.len(), d.historico.len(), d.fotos.len()), (Some("Loja"), 4, 3, 1, 1));
            assert_eq!(d.pacote.perfis.iter().find(|p| p.id == d.inicio).unwrap().nome, "Rápido");
            assert_eq!(d.pacote.prompts[0].valores["material"][0], "granito");
            assert_eq!((t.blocos.len(), t.etiquetas.len(), &d.fotos[0].etiquetas[..], d.fotos[0].criado_em), (98, 2, &[2][..], 5));
        }
        // Tudo em uma conta só: o que ela já tinha fica.
        juntar(&mut para, &lido, Some(1)).unwrap();
        assert_eq!(bib::historico_inteiro(&para, 1).unwrap().len(), 1);
        assert_eq!(banco::contas(&para).unwrap().len(), 2);
    }

    #[test]
    fn substituir_deixa_igual_ao_que_veio() {
        let mut c = cheio();
        let mesmo = reunir(&c, None, true).unwrap();
        assert!(substituir(&mut c, &mesmo).unwrap().is_empty());
        assert!(igual(&reunir(&c, None, true).unwrap(), &mesmo));

        let mut t = reunir(&c, None, true).unwrap();
        t.contas.remove(0); // não veio: não muda
        let d = &mut t.contas[0];
        let sai = d.pacote.perfis.remove(0).id;
        d.pacote.perfis.reverse();
        let mut p = d.pacote.perfis[0].clone();
        (p.id, p.nome) = (Some(-1), "Do celular".into());
        d.pacote.perfis.insert(0, p);
        d.pacote.prompts.push(Prompt { id: Some(-2), titulo: "Novo".into(), texto: "x".into(), perfil_id: Some(-1), ..Default::default() });
        d.inicio = Some(-1);
        d.historico[0].id = -3;
        t.etiquetas.remove(0);
        t.etiquetas.push(Etiqueta { id: Some(-4), nome: "Capa".into(), cor: 3 });
        t.contas[0].fotos[0].etiquetas = vec![-4];
        t.blocos.truncate(1);
        t.blocos.push(Bloco { id: Some(-5), grupo: "luz".into(), nome: "Vela".into(), texto: "à luz de vela".into() });
        t.contas.push(DaConta { lugar: -6, apelido: Some("Outra".into()), ..Default::default() });
        let novos = substituir(&mut c, &t).unwrap();
        assert_eq!(novos.keys().copied().collect::<Vec<_>>(), [-6, -5, -4, -3, -2, -1]);
        let r = reunir(&c, None, true).unwrap();
        assert_eq!(r.contas.iter().map(|d| (d.lugar, d.pacote.perfis.len())).collect::<Vec<_>>(), [(1, 4), (2, 4), (3, 0)]);
        let d = &r.contas[1];
        assert!(d.pacote.perfis.iter().all(|p| p.id != sai));
        assert_eq!((d.pacote.perfis[0].nome.as_str(), d.pacote.perfis[0].id, d.inicio), ("Do celular", Some(novos[&-1]), Some(novos[&-1])));
        assert_eq!((d.pacote.prompts[3].perfil_id, d.historico.len(), d.historico[0].id), (Some(novos[&-1]), 1, novos[&-3]));
        assert_eq!((r.etiquetas.len(), r.blocos.len(), &d.fotos[0].etiquetas), (2, 2, &vec![novos[&-4]]));
        // Número de outra conta não alcança os dados dela.
        let alheio = r.contas[0].pacote.perfis[0].clone();
        let mut t = reunir(&c, Some(2), true).unwrap();
        t.contas[0].pacote.perfis.push(bib::Perfil { nome: "invadido".into(), ..alheio });
        substituir(&mut c, &t).unwrap();
        assert!(bib::perfis(&c, 1).unwrap().iter().all(|p| p.nome != "invadido"));
    }
}
