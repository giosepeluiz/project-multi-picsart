//! Multi PicsArt: navegador para o AI Playground, com várias contas e a imagem original.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod affinity;
mod area;
mod atualizacao;
mod banco;
mod biblioteca;
mod blocos;
mod comandos;
mod entregas;
mod fabrica;
mod formatos;
mod fotos;
mod geracao;
mod imagem;
mod jxl;
mod mcp;
mod memoria;
mod navegador;
mod pastas;
mod reducao;
mod sincronia;
mod tudo;
mod visor;

use std::{collections::HashMap, path::PathBuf, sync::Mutex, time::Instant};
use tauri::{Manager, WindowEvent};

/// Qual conta aparece e se há um painel aberto por cima do site.
#[derive(Clone, Default)]
pub struct Tela {
    pub ativa: i64,
    pub modal: bool,
    pub lateral: bool,
    /// Parte da janela que o painel lateral ocupa, quando a pessoa escolheu.
    pub parte: Option<f64>,
    /// Contas criadas cuja página ainda não começou a chegar: a barra mostra o carregamento no lugar.
    pub abrindo: Vec<String>,
}

pub struct App {
    pub dados: PathBuf,
    pub portatil: bool,
    pub banco: Mutex<rusqlite::Connection>,
    pub tela: Mutex<Tela>,
    pub entregas: Mutex<entregas::Entregas>,
    /// Quando cada conta aberta saiu da tela.
    pub saidas: Mutex<HashMap<i64, Instant>>,
    /// Uma troca ou um fechamento de conta por vez.
    pub troca: Mutex<()>,
    pub affinity: affinity::Affinity,
    /// Originais abertos no visor: um, ou dois para comparar.
    pub visor: Mutex<Vec<std::sync::Arc<imagem::Original>>>,
    /// Situação das gerações de cada conta, para o sinal na barra.
    pub geracoes: Mutex<HashMap<i64, geracao::Andamento>>,
    /// Prompt e configuração de uma foto, a caminho do painel lateral.
    pub foto: Mutex<Option<serde_json::Value>>,
    /// Últimas imagens copiadas, para copiar de novo. Somem ao fechar o app.
    pub copias: Mutex<fotos::Copias>,
    pub atualizacao: atualizacao::Atualizacao,
    /// Arquivo aberto em Importar, à espera da confirmação.
    pub importando: Mutex<Option<tudo::Tudo>>,
    pub sincronia: sincronia::Sincronia,
    /// Idioma que cada tela de conta carrega ao abrir, e quantas aberturas ainda conferir depois de uma troca.
    pub linguas: Mutex<HashMap<String, (String, u8)>>,
}

impl App {
    pub fn temp(&self) -> PathBuf {
        self.dados.join("temp")
    }
    pub fn preferencia(&self, chave: &str) -> String {
        let v = banco::preferencia(&self.banco.lock().unwrap(), chave).ok().flatten();
        let padrao = match chave {
            "fonte" => "medio",
            "formato" => "original",
            "ultimoFormato" => "",
            "memoria" => "30",
            "ajuste" => "preencher",
            "atualizar" | "blocosImagens" => "sim",
            _ => "sistema",
        };
        v.unwrap_or_else(|| padrao.into())
    }
}

/// Cada conta ganha um perfil sorteado: remover e criar de novo nunca reaproveita uma sessão antiga.
pub fn novo_perfil() -> Result<String, getrandom::Error> {
    let mut b = [0u8; 16];
    getrandom::fill(&mut b)?;
    Ok(format!("{:032x}", u128::from_be_bytes(b)))
}

pub fn perfil_bytes(p: &str) -> Option<[u8; 16]> {
    (p.len() == 32).then(|| u128::from_str_radix(p, 16).ok()).flatten().map(u128::to_be_bytes)
}

const NAO_ABRIU: &str = "Não foi possível abrir o app. Confira se há espaço em disco, se a pasta permite gravação e se o WebView2 está instalado.";
const NAO_APAGOU: &str = "Ainda não foi possível apagar todos os dados: algum arquivo está em uso. Reinicie o computador e abra o app de novo para terminar.";

fn iniciar(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let (dados, portatil) = pastas::dados()?;
    pastas::apagar_se_pedido(&dados, 40).map_err(|_| NAO_APAGOU)?;
    let mut banco = banco::abrir(&dados.join("multi-picsart.db"))?;
    if banco::contas(&banco)?.is_empty() {
        banco::adicionar(&mut banco, &novo_perfil()?)?;
    }
    fabrica::traduzir(&banco)?; // o idioma do sistema pode ter mudado
    let contas = banco::contas(&banco)?;
    let ultima = banco::preferencia(&banco, "ativa")?.and_then(|v| v.parse().ok());
    let conta = contas.iter().find(|c| Some(c.id) == ultima).unwrap_or(&contas[0]).clone();
    let parte = banco::preferencia(&banco, "painel")?.and_then(|v| v.parse::<f64>().ok()).filter(|p| (0.0..1.0).contains(p));
    let estado = App {
        dados,
        portatil,
        banco: Mutex::new(banco),
        tela: Mutex::new(Tela { ativa: conta.id, parte, ..Default::default() }),
        entregas: Default::default(),
        saidas: Default::default(),
        troca: Default::default(),
        affinity: Default::default(),
        visor: Default::default(),
        geracoes: Default::default(),
        foto: Default::default(),
        copias: Default::default(),
        atualizacao: Default::default(),
        importando: Default::default(),
        sincronia: Default::default(),
        linguas: Default::default(),
    };
    pastas::limpar_temporarios(&estado.temp());
    if let Ok(mesa) = app.path().desktop_dir() {
        affinity::limpar_sobras(&mesa);
    }
    app.manage(estado);
    let h = app.handle();
    navegador::criar_janela(h)?;
    navegador::abrir_conta(h, &conta)?;
    navegador::arrumar(h);
    memoria::vigiar(h.clone());
    atualizacao::vigiar(h.clone());
    sincronia::iniciar(h);
    Ok(())
}

fn main() {
    use affinity::*;
    use atualizacao::*;
    use blocos::*;
    use comandos::*;
    use fotos::*;
    use geracao::*;
    use sincronia::*;
    use tudo::*;
    use visor::*;
    let r = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(j) = navegador::janela(app) {
                let _ = j.unminimize();
                let _ = j.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            estado, trocar, adicionar, renomear, remover, navegar, modal, definir, abrir_link, janela,
            tecnicas, identidade, atalho_conta, entrega_inicio, entrega_parte, entrega_fim, entrega_cancelar, copiar,
            baixar, arrastar, geracao_ler, geracao_ultima, geracao_modo, geracao_feita, perfil_atualizar, lateral, painel,
            perfil_salvar, prompt_salvar, item_excluir, item_ordenar, item_copiar, inicio_definir, repor_fabrica, perfil_usar,
            prompt_usar, historico, historico_usar, historico_limpar, exportar, importar, painel_conta, painel_largura, liberar,
            foto_salvar, foto_pendente, affinity_ver, affinity_abrir, affinity_forma, affinity_previa, affinity_aplicar,
            affinity_selecionado, affinity_enviar, geracao_andamento, visor_abrir, visor_dados, visor_imagem,
            creditos, foco, blocos_usar, bloco_salvar, bloco_excluir, blocos_repor, foto_marcar, fotos::fotos, etiqueta_salvar,
            etiqueta_excluir, foto_etiqueta, foto_acao, copia_repetir, copias_limpar, atualizacao_procurar,
            atualizacao_aplicar, importar_abrir, importar_desistir, sincronia_ver, sincronia_ligar, sincronia_convidar,
            sincronia_cancelar, sincronia_esquecer, apagar_tudo
        ])
        .setup(iniciar_ou_avisar)
        .on_window_event(|j, e| match e {
            WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. } => navegador::arrumar(j.app_handle()),
            WindowEvent::Destroyed => {
                pastas::limpar_temporarios(&j.state::<App>().temp());
                atualizacao::ao_fechar(j.app_handle());
            }
            _ => {}
        })
        .run(tauri::generate_context!());
    if r.is_err() {
        falha_ao_abrir(NAO_ABRIU);
    }
}

fn iniciar_ou_avisar(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    if let Err(e) = iniciar(app) {
        eprintln!("falha ao iniciar: {e}");
        falha_ao_abrir(if e.to_string() == NAO_APAGOU { NAO_APAGOU } else { NAO_ABRIU });
        std::process::exit(1);
    }
    Ok(())
}

/// Sem janela ainda não há tela para avisar: usa a mensagem do sistema.
fn falha_ao_abrir(texto: &str) {
    rfd::MessageDialog::new()
        .set_level(rfd::MessageLevel::Error)
        .set_title("Multi PicsArt")
        .set_description(texto)
        .show();
}

#[cfg(test)]
mod testes {
    #[test]
    fn perfil_sorteado_ida_e_volta() {
        let (a, b) = (super::novo_perfil().unwrap(), super::novo_perfil().unwrap());
        assert_ne!(a, b);
        assert!(super::perfil_bytes(&a).is_some());
        assert!(super::perfil_bytes("../../x").is_none());
    }
}
