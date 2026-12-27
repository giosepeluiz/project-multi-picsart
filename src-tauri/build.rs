/// Declara os comandos do app para que o Tauri negue qualquer um que a tela não tenha permissão de chamar.
fn main() {
    for v in ["MP_PUBLICADA", "MP_TESTE"] {
        println!("cargo:rerun-if-env-changed={v}");
    }
    // Compila a libjxl (JPEG XL) junto; precisa de CMake e Ninja.
    jpegxl_src::build();
    let comandos = tauri_build::AppManifest::new().commands(&[
        "estado", "trocar", "adicionar", "renomear", "remover", "navegar", "modal",
        "definir", "abrir_link", "janela", "tecnicas",
        "identidade", "atalho_conta", "entrega_inicio", "entrega_parte", "entrega_fim", "entrega_cancelar",
        "copiar", "baixar", "arrastar",
        "geracao_ler", "geracao_ultima", "geracao_modo", "geracao_feita", "perfil_atualizar", "lateral",
        "painel", "perfil_salvar", "prompt_salvar", "item_excluir", "item_ordenar", "item_copiar", "inicio_definir",
        "repor_fabrica", "perfil_usar", "prompt_usar", "historico", "historico_usar", "historico_limpar",
        "exportar", "importar", "painel_conta", "painel_largura", "liberar",
        "foto_salvar", "foto_pendente", "affinity_ver", "affinity_abrir", "affinity_forma", "affinity_previa", "affinity_aplicar",
        "affinity_selecionado", "affinity_enviar", "geracao_andamento", "visor_abrir", "visor_dados", "visor_imagem",
        "creditos", "foco", "blocos_usar", "bloco_salvar", "bloco_excluir", "blocos_repor", "foto_marcar", "fotos", "etiqueta_salvar",
        "etiqueta_excluir", "foto_etiqueta", "foto_acao", "copia_repetir", "copias_limpar", "atualizacao_procurar", "atualizacao_aplicar",
        "importar_abrir", "importar_desistir", "sincronia_ver", "sincronia_ligar", "sincronia_convidar", "sincronia_cancelar", "sincronia_esquecer", "apagar_tudo",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(comandos)).expect("falha no tauri-build");
}
