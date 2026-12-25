//! Contas paradas: fechar a página devolve a memória. O login fica no perfil da conta.
use crate::{banco, comandos, navegador, App};
use std::{
    sync::mpsc,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};

pub fn abertas(app: &AppHandle) -> Vec<i64> {
    let mut v: Vec<i64> = app.webviews().keys().filter_map(|r| r.strip_prefix("conta-")?.parse().ok()).collect();
    v.sort_unstable();
    v
}

/// Pergunta à página se há texto, anexo ou geração. Sem resposta, conta como ocupada.
fn ocupada(app: &AppHandle, id: i64) -> bool {
    let Some(w) = app.get_webview(&navegador::rotulo(id)) else { return false };
    let (envia, recebe) = mpsc::channel();
    let pergunta = "window.__multiPicsart ? window.__multiPicsart.ocupada() : false";
    if w.eval_with_callback(pergunta, move |r| drop(envia.send(r))).is_err() {
        return true;
    }
    recebe.recv_timeout(Duration::from_secs(3)).map_or(true, |r| r.trim() != "false")
}

/// Espera a página sumir: só depois o lugar pode ser reusado.
pub fn fechar(app: &AppHandle, id: i64) -> tauri::Result<()> {
    let nome = navegador::rotulo(id);
    let s = app.state::<App>();
    s.entregas.lock().unwrap().esquecer(&nome);
    if let Some(g) = s.geracoes.lock().unwrap().get_mut(&id) {
        g.andando = false; // sem a página, ninguém acompanha
    }
    if let Some(w) = app.get_webview(&nome) {
        w.close()?;
    }
    for _ in 0..40 {
        if app.get_webview(&nome).is_none() {
            break;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    Ok(())
}

/// Fecha uma conta que não está na tela. `false` quando há algo em andamento e a pessoa não confirmou.
pub fn liberar(app: &AppHandle, id: i64, forcar: bool) -> Result<bool, &'static str> {
    if !forcar && ocupada(app, id) {
        return Ok(false);
    }
    let s = app.state::<App>();
    // Ninguém volta a esta conta no meio do fechamento.
    let _vez = s.troca.lock().unwrap();
    if s.tela.lock().unwrap().ativa == id {
        return Err("em_uso");
    }
    fechar(app, id).map_err(comandos::falha)?;
    s.saidas.lock().unwrap().remove(&id);
    Ok(true)
}

fn limite(preferencia: &str) -> Option<Duration> {
    let minutos: f64 = preferencia.parse().ok()?;
    Duration::try_from_secs_f64(minutos * 60.0).ok()
}

/// Olha de tempos em tempos quem passou do limite sem uso.
pub fn vigiar(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(15));
        let s = app.state::<App>();
        let Some(limite) = limite(&s.preferencia("memoria")) else { continue };
        let agora = Instant::now();
        let paradas: Vec<i64> = s.saidas.lock().unwrap().iter().filter(|(_, t)| agora.duration_since(**t) >= limite).map(|(id, _)| *id).collect();
        for id in paradas {
            if liberar(&app, id, false) == Ok(true) {
                comandos::avisar_barra(&app);
            }
        }
    });
}

/// Anota a hora em que a conta saiu da tela e tira a que entrou.
pub fn trocou(s: &App, saiu: i64, entrou: i64) {
    let existe = banco::contas(&s.banco.lock().unwrap()).is_ok_and(|c| c.iter().any(|c| c.id == saiu));
    let mut m = s.saidas.lock().unwrap();
    if saiu != entrou && existe {
        m.insert(saiu, Instant::now());
    }
    m.remove(&entrou);
}

#[cfg(test)]
mod testes {
    #[test]
    fn limite_em_minutos_ou_nunca() {
        assert_eq!(super::limite("30").unwrap().as_secs(), 1800);
        assert!(super::limite("nunca").is_none());
        assert!(super::limite("-5").is_none());
    }
}
