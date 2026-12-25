//! Comandos de perfis, prompts e histórico. O painel lateral é do app e pode tudo na conta que mostra;
//! o site só lê os perfis da própria conta, grava a última configuração e registra o que foi gerado.
use crate::{
    banco,
    biblioteca::{self as bib, Config, Pacote, Perfil, Prompt, Tipo, Ultima},
    blocos::{self, Bloco},
    comandos::{conta_de, falha, gravar, ir_para, tela_ativa, R},
    fotos, navegador, App,
};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager, State, Webview};

pub fn ler<T>(s: &App, f: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> R<T> {
    f(&s.banco.lock().unwrap()).map_err(falha)
}
pub fn mudar<T>(s: &App, f: impl FnOnce(&mut Connection) -> rusqlite::Result<T>) -> R<T> {
    f(&mut s.banco.lock().unwrap()).map_err(falha)
}

/// Mostra no painel e na página da conta o que acabou de mudar.
pub fn avisar(app: &AppHandle, conta: i64) {
    let s = app.state::<App>();
    if let (Some(w), Ok(v)) = (app.get_webview(&navegador::rotulo(conta)), para_o_site(&s, conta)) {
        let _ = w.eval(format!("window.__multiPicsart?.perfis({v})"));
    }
    avisar_painel(app);
}
pub fn avisar_painel(app: &AppHandle) {
    if let (Some(p), Ok(v)) = (app.get_webview("painel"), painel(app.state())) {
        let _ = p.eval(format!("window.atualizar?.({v})"));
    }
}

// ---------- Site ----------
fn para_o_site(s: &App, conta: i64) -> R<Value> {
    ler(s, |c| {
        Ok(json!({
            "perfis": bib::perfis(c, conta)?, "ultima": bib::ultima(c, conta)?, "inicio": bib::inicio(c, conta)?,
            "etiquetas": fotos::etiquetas(c)?, "marcas": fotos::marcas(c, conta)?,
        }))
    })
}

#[tauri::command]
pub fn geracao_ler(w: Webview, s: State<App>) -> R<Value> {
    para_o_site(&s, conta_de(&w)?)
}

#[tauri::command]
pub fn geracao_ultima(app: AppHandle, w: Webview, s: State<App>, config: Config, texto: String, perfil_id: Option<i64>) -> R<()> {
    let conta = conta_de(&w)?;
    if !config.valida() {
        return Err("config");
    }
    let u = Ultima { perfil_id, config, texto: bib::limpar_texto(&texto) };
    ler(&s, |c| bib::gravar_ultima(c, conta, &u))?;
    if s.tela.lock().unwrap().ativa == conta {
        avisar_painel(&app);
    }
    Ok(())
}

#[tauri::command]
pub fn geracao_modo(w: Webview, s: State<App>, modo: String) -> R<()> {
    let conta = conta_de(&w)?;
    if !["video", "audio"].contains(&modo.as_str()) {
        return Err("acao");
    }
    ler(&s, |c| bib::ultimo_modo(c, conta, &modo))
}

#[tauri::command]
pub fn geracao_feita(app: AppHandle, w: Webview, s: State<App>, config: Config, texto: String) -> R<()> {
    let conta = conta_de(&w)?;
    if !config.valida() {
        return Err("config");
    }
    ler(&s, |c| bib::registrar(c, conta, &bib::limpar_texto(&texto), &config))?;
    if let Some(p) = app.get_webview("painel") {
        let _ = p.eval("window.historicoMudou?.()");
    }
    Ok(())
}

#[tauri::command]
pub fn perfil_atualizar(app: AppHandle, w: Webview, s: State<App>, id: i64, config: Config) -> R<()> {
    let conta = conta_de(&w)?;
    if !config.valida() {
        return Err("config");
    }
    if !ler(&s, |c| bib::atualizar_perfil(c, conta, id, &config))? {
        return Err("sumiu");
    }
    avisar(&app, conta);
    Ok(())
}

/// Abre o painel lateral. Vale para o site e para o próprio painel, que só o fecha.
#[tauri::command]
pub async fn lateral(app: AppHandle, aba: Option<String>) -> R<()> {
    let aba = match aba.as_deref() {
        None => None,
        Some(a @ ("prompts" | "blocos" | "perfis" | "fotos" | "historico" | "novo-perfil")) => Some(a.to_string()),
        _ => return Err("acao"),
    };
    app.state::<App>().tela.lock().unwrap().lateral = aba.is_some();
    match aba {
        Some(a) => navegador::abrir_painel(&app, &a).map_err(falha)?,
        None => {
            navegador::arrumar(&app);
            if let Ok(w) = tela_ativa(&app) {
                let _ = w.set_focus();
            }
        }
    }
    Ok(())
}

/// Leva o prompt e a configuração da foto aberta para a edição no painel lateral. Só grava se a pessoa salvar lá.
#[tauri::command]
pub async fn foto_salvar(app: AppHandle, w: Webview, texto: String, config: Option<Config>) -> R<()> {
    let conta = conta_de(&w)?;
    let texto = bib::limpar_texto(&texto);
    let config = config.filter(Config::valida);
    if texto.trim().is_empty() && config.is_none() {
        return Err("sem_texto");
    }
    {
        let s = app.state::<App>();
        let mut tela = s.tela.lock().unwrap();
        if tela.ativa != conta {
            return Err("ocupado");
        }
        tela.lateral = true;
        *s.foto.lock().unwrap() = Some(json!({ "conta": conta, "texto": texto, "config": config }));
    }
    navegador::abrir_painel(&app, "foto").map_err(falha)
}

/// O que a barra mostra na aba da conta. Só a situação: nada do prompt nem da imagem.
#[derive(Clone, Copy, Default, PartialEq, Serialize)]
pub struct Andamento {
    pub andando: bool,
    /// Terminou com a conta fora da tela, e a pessoa ainda não voltou a ela.
    pub pronta: bool,
}

#[tauri::command]
pub fn geracao_andamento(app: AppHandle, w: Webview, s: State<App>, andando: bool, acabou: bool) -> R<()> {
    let conta = conta_de(&w)?;
    let fora = s.tela.lock().unwrap().ativa != conta;
    {
        let mut m = s.geracoes.lock().unwrap();
        let antes = m.get(&conta).copied().unwrap_or_default();
        let agora = Andamento { andando, pronta: fora && (acabou || antes.pronta) };
        if antes == agora {
            return Ok(());
        }
        m.insert(conta, agora);
    }
    crate::comandos::avisar_barra(&app);
    Ok(())
}

// ---------- Painel ----------
#[tauri::command]
pub fn foto_pendente(s: State<App>) -> Option<Value> {
    s.foto.lock().unwrap().take()
}

#[tauri::command]
pub fn painel(s: State<App>) -> R<Value> {
    let conta = s.tela.lock().unwrap().ativa;
    let mut v = ler(&s, |c| {
        Ok(json!({
            "conta": conta, "contas": banco::contas(c)?, "perfis": bib::perfis(c, conta)?, "prompts": bib::prompts(c, conta)?,
            "ultima": bib::ultima(c, conta)?, "inicio": bib::inicio(c, conta)?, "blocos": blocos::listar(c)?, "etiquetas": fotos::etiquetas(c)?,
        }))
    })?;
    v["copias"] = s.copias.lock().unwrap().resumo().into();
    for k in ["tema", "fonte", "idioma"] {
        v[k] = s.preferencia(k).into();
    }
    Ok(v)
}

#[tauri::command]
pub fn perfil_salvar(app: AppHandle, s: State<App>, conta: i64, mut perfil: Perfil) -> R<i64> {
    perfil.nome = bib::limpar_nome(&perfil.nome, 60).ok_or("sem_nome")?;
    if !perfil.config.valida() {
        return Err("config");
    }
    let id = ler(&s, |c| bib::salvar_perfil(c, conta, &perfil))?.ok_or("sumiu")?;
    avisar(&app, conta);
    Ok(id)
}

#[tauri::command]
pub fn prompt_salvar(app: AppHandle, s: State<App>, conta: i64, mut prompt: Prompt) -> R<i64> {
    prompt.titulo = bib::limpar_nome(&prompt.titulo, 80).ok_or("sem_nome")?;
    prompt.texto = bib::limpar_texto(&prompt.texto);
    if prompt.texto.trim().is_empty() {
        return Err("sem_texto");
    }
    prompt.categoria = prompt.categoria.as_deref().and_then(|c| bib::limpar_nome(c, 40));
    bib::limpar_valores(&mut prompt.valores);
    let id = mudar(&s, |c| {
        let t = c.transaction()?;
        let id = bib::salvar_prompt(&t, conta, &prompt)?;
        t.commit()?;
        Ok(id)
    })?
    .ok_or("sumiu")?;
    avisar_painel(&app);
    Ok(id)
}

#[tauri::command]
pub fn item_excluir(app: AppHandle, s: State<App>, conta: i64, tipo: Tipo, id: i64) -> R<()> {
    ler(&s, |c| bib::excluir(c, conta, tipo, id))?;
    avisar(&app, conta);
    Ok(())
}

#[tauri::command]
pub fn item_ordenar(app: AppHandle, s: State<App>, conta: i64, tipo: Tipo, ids: Vec<i64>) -> R<()> {
    mudar(&s, |c| bib::ordenar(c, conta, tipo, &ids))?;
    avisar(&app, conta);
    Ok(())
}

#[tauri::command]
pub fn item_copiar(app: AppHandle, s: State<App>, conta: i64, tipo: Tipo, ids: Vec<i64>, para: i64) -> R<()> {
    mudar(&s, |c| {
        let p = bib::recorte(bib::pacote(c, conta)?, tipo, &ids);
        bib::juntar(c, para, &p)
    })?;
    avisar(&app, para);
    Ok(())
}

#[tauri::command]
pub fn inicio_definir(app: AppHandle, s: State<App>, conta: i64, perfil: Option<i64>) -> R<()> {
    ler(&s, |c| bib::definir_inicio(c, conta, perfil))?;
    avisar(&app, conta);
    Ok(())
}

#[tauri::command]
pub fn repor_fabrica(app: AppHandle, s: State<App>, conta: i64) -> R<()> {
    mudar(&s, |c| bib::fabrica(c, conta))?;
    avisar(&app, conta);
    Ok(())
}

/// Manda a página aplicar. Quem clica nos controles do site é a página, que confere cada um.
pub fn aplicar(app: &AppHandle, conta: i64, v: Value) -> R<()> {
    let w = app.get_webview(&navegador::rotulo(conta)).ok_or("conta")?;
    let _ = w.set_focus();
    w.eval(format!("window.__multiPicsart?.usar({v})")).map_err(falha)
}

#[tauri::command]
pub fn perfil_usar(app: AppHandle, s: State<App>, conta: i64, id: i64) -> R<()> {
    let p = ler(&s, |c| bib::perfis(c, conta))?.into_iter().find(|p| p.id == Some(id)).ok_or("sumiu")?;
    aplicar(&app, conta, json!({ "perfil": p }))
}

#[derive(Deserialize, Serialize, PartialEq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum Como {
    Substituir,
    Juntar,
}

#[tauri::command]
pub fn prompt_usar(app: AppHandle, s: State<App>, conta: i64, id: i64, valores: Vec<(String, String)>, como: Como) -> R<()> {
    let valores: Vec<_> = valores
        .into_iter()
        .take(50)
        .filter_map(|(k, v)| Some((bib::limpar_nome(&k, 60)?, bib::limpar_nome(&v, 500)?)))
        .collect();
    let p = mudar(&s, |c| bib::usar_prompt(c, conta, id, &valores))?.ok_or("sumiu")?;
    let perfil = ler(&s, |c| bib::perfis(c, conta))?.into_iter().find(|x| x.id.is_some() && x.id == p.perfil_id);
    aplicar(&app, conta, json!({ "perfil": perfil, "texto": preencher(&p.texto, &valores), "como": como }))?;
    avisar_painel(&app);
    Ok(())
}

/// Troca `[campo]` pelo valor, numa passada só: colchetes dentro de um valor não viram campo.
fn preencher(texto: &str, valores: &[(String, String)]) -> String {
    let mut saida = String::with_capacity(texto.len());
    let mut resto = texto;
    while let Some(i) = resto.find('[') {
        saida.push_str(&resto[..i]);
        resto = &resto[i..];
        let campo = resto[1..].find(']').map(|f| &resto[1..=f]);
        match campo.and_then(|c| valores.iter().find(|(k, _)| k == c.trim()).map(|(_, v)| (c.len() + 2, v))) {
            Some((n, v)) => {
                saida.push_str(v);
                resto = &resto[n..];
            }
            None => {
                saida.push('[');
                resto = &resto[1..];
            }
        }
    }
    saida + resto
}

#[tauri::command]
pub fn historico(s: State<App>, conta: i64, busca: String, antes: Option<i64>) -> R<Vec<bib::Feito>> {
    ler(&s, |c| bib::historico(c, conta, busca.trim(), antes))
}

#[tauri::command]
pub fn historico_usar(app: AppHandle, s: State<App>, conta: i64, id: i64) -> R<()> {
    let f = ler(&s, |c| bib::do_historico(c, conta, id))?.ok_or("sumiu")?;
    aplicar(&app, conta, json!({ "perfil": f.config, "texto": f.texto, "como": Como::Substituir }))
}

#[tauri::command]
pub fn historico_limpar(s: State<App>, conta: i64) -> R<()> {
    ler(&s, |c| bib::limpar_historico(c, conta))
}

// ---------- Arquivo ----------
#[derive(Serialize, Deserialize)]
struct Arquivo {
    formato: String,
    versao: u32,
    contas: Vec<DaConta>,
    #[serde(default)]
    blocos: Vec<Bloco>,
}
#[derive(Serialize, Deserialize)]
struct DaConta {
    lugar: i64,
    #[serde(flatten)]
    pacote: Pacote,
}
const FORMATO: &str = "multi-picsart";

fn abrir_arquivo(bytes: &[u8]) -> R<(Vec<DaConta>, Vec<Bloco>)> {
    let a: Arquivo = serde_json::from_slice(bytes).map_err(|_| "arquivo")?;
    if a.formato != FORMATO || a.versao != 1 || a.contas.is_empty() || a.contas.len() > 5 || a.blocos.len() > 1000 {
        return Err("arquivo");
    }
    let blocos = a.blocos.into_iter().map(Bloco::limpo).collect::<R<_>>().map_err(|_| "arquivo")?;
    let contas = a.contas.into_iter().map(|d| bib::conferir(d.pacote).map(|pacote| DaConta { lugar: d.lugar, pacote }).ok_or("arquivo"));
    Ok((contas.collect::<R<_>>()?, blocos))
}

/// Perfis e prompts de uma conta, ou de todas, e os blocos. Sessões, etiquetas e histórico nunca vão no arquivo.
#[tauri::command]
pub async fn exportar(app: AppHandle, s: State<'_, App>, conta: Option<i64>) -> R<bool> {
    let contas = ler(&s, |c| {
        banco::contas(c)?
            .iter()
            .filter(|x| conta.is_none_or(|i| i == x.id))
            .map(|x| Ok(DaConta { lugar: x.id, pacote: bib::pacote(c, x.id)? }))
            .collect::<rusqlite::Result<Vec<_>>>()
    })?;
    let blocos = ler(&s, blocos::listar)?;
    let bytes = serde_json::to_vec_pretty(&Arquivo { formato: FORMATO.into(), versao: 1, contas, blocos }).map_err(falha)?;
    let mut d = rfd::AsyncFileDialog::new().set_file_name("Multi PicsArt - perfis e prompts.json").add_filter("JSON", &["json"]);
    if let Some(j) = navegador::janela(&app) {
        d = d.set_parent(&j);
    }
    let Some(destino) = d.save_file().await else { return Ok(false) };
    gravar(destino.path(), &bytes).map_err(|e| {
        falha(e);
        "gravar"
    })?;
    Ok(true)
}

/// Com `conta`, junta tudo nela. Sem, cada parte vai para o mesmo lugar da barra. Devolve quantas contas receberam.
#[tauri::command]
pub async fn importar(app: AppHandle, s: State<'_, App>, conta: Option<i64>) -> R<Option<usize>> {
    let mut d = rfd::AsyncFileDialog::new().add_filter("JSON", &["json"]);
    if let Some(j) = navegador::janela(&app) {
        d = d.set_parent(&j);
    }
    let Some(f) = d.pick_file().await else { return Ok(None) };
    if std::fs::metadata(f.path()).map_or(true, |m| m.len() > 20 * 1024 * 1024) {
        return Err("arquivo");
    }
    let (partes, novos) = abrir_arquivo(&std::fs::read(f.path()).map_err(|_| "arquivo")?)?;
    let existem: Vec<i64> = ler(&s, banco::contas)?.iter().map(|c| c.id).collect();
    let mut tocadas = std::collections::BTreeSet::new();
    for p in &partes {
        let destino = conta.unwrap_or(p.lugar);
        if existem.contains(&destino) {
            mudar(&s, |c| bib::juntar(c, destino, &p.pacote))?;
            tocadas.insert(destino);
        }
    }
    if !tocadas.is_empty() {
        ler(&s, |c| blocos::juntar(c, &novos))?;
    }
    tocadas.iter().for_each(|&c| avisar(&app, c));
    Ok(Some(tocadas.len()))
}

/// Troca de conta pedida pelo painel, com o mesmo atalho da barra.
#[tauri::command]
pub async fn painel_conta(app: AppHandle, id: i64) -> R<()> {
    ir_para(&app, id)
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn preenche_campos_numa_passada() {
        let v = |k: &str, x: &str| (k.to_string(), x.to_string());
        let vals = [v("material", "[hora]"), v("hora", "tarde ção")];
        assert_eq!(preencher("Em [material], [hora]. [outro] [ fim", &vals), "Em [hora], tarde ção. [outro] [ fim");
        assert_eq!(preencher("[ material ][[hora]]", &vals), "[hora][tarde ção]");
        assert_eq!(preencher("é]ç[", &vals), "é]ç[");
    }
    #[test]
    fn arquivo_ruim_e_recusado_inteiro() {
        let cfg = r#"{"nome":"a","modelo":"m","opcoes":{},"quantidade":1}"#;
        let arq = |f: &str, v: u32, p: &str| format!(r#"{{"formato":"{f}","versao":{v},"contas":[{{"lugar":1,"perfis":[{p}],"prompts":[]}}]}}"#);
        assert_eq!(abrir_arquivo(arq(FORMATO, 1, cfg).as_bytes()).ok().unwrap().0.len(), 1);
        let com_bloco = |g: &str| arq(FORMATO, 1, cfg).replacen('{', &format!(r#"{{"blocos":[{{"grupo":"{g}","nome":"a","texto":"b"}}],"#), 1);
        assert_eq!(abrir_arquivo(com_bloco("luz").as_bytes()).ok().unwrap().1.len(), 1);
        assert!(abrir_arquivo(com_bloco("x").as_bytes()).is_err());
        for ruim in [arq("x", 1, cfg), arq(FORMATO, 2, cfg), arq(FORMATO, 1, &cfg.replace("\"m\"", "\"m\\\"]\"")), arq(FORMATO, 1, &cfg.replace(":1}", ":0}")), "lixo".into()] {
            assert!(abrir_arquivo(ruim.as_bytes()).is_err(), "{ruim}");
        }
    }
}
