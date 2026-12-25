/// Declara os comandos do app para que o Tauri negue qualquer um que a tela não tenha permissão de chamar.
fn main() {
    let comandos = tauri_build::AppManifest::new().commands(&[
        "estado", "trocar", "adicionar", "renomear", "remover", "navegar", "copiar_atual", "modal",
        "definir", "abrir_link", "janela", "tecnicas",
        "identidade", "atalho_conta", "entrega_inicio", "entrega_parte", "entrega_fim", "entrega_cancelar",
        "copiar", "baixar", "arrastar",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(comandos)).expect("falha no tauri-build");
}
