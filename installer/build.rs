fn main() {
    println!("cargo:rerun-if-changed=payload");
    println!("cargo:rerun-if-changed=dist");
    println!("cargo:rerun-if-changed=../src-tauri/Cargo.toml");
    println!("cargo:rerun-if-env-changed=MP_TESTE");
    let app = std::fs::read_to_string("../src-tauri/Cargo.toml").expect("Cargo.toml do app");
    let versao = app.lines().find_map(|l| l.strip_prefix("version = \"")?.strip_suffix('"')).expect("versão do app");
    // A mesma versão vai para a tela, o registro do Windows e as propriedades do .exe.
    let config = format!("{{\"version\":\"{versao}\"}}");
    std::env::set_var("TAURI_CONFIG", &config);
    println!("cargo:rustc-env=TAURI_CONFIG={config}");
    println!("cargo:rustc-env=VERSAO={versao}");
    tauri_build::build();
}
