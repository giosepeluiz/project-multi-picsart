# Como contribuir

Precisa de Rust, das ferramentas de C++ do Visual Studio e do WebView2 (já vem no Windows 11).

```powershell
cd src-tauri
cargo run
cargo test
cargo clippy --all-targets
cargo build --release
```

Se a pasta do projeto for sincronizada com a nuvem, defina `CARGO_TARGET_DIR` para uma pasta local.

**JPEG XL:** a libjxl é compilada junto. Tenha CMake e Ninja no `PATH` e, no Windows sem o Clang do Visual Studio, `CMAKE_GENERATOR=Ninja`. A primeira compilação demora alguns minutos.

**Teste de ponta a ponta** (Node 22 ou mais novo): `testes/simulado/fluxo.mjs` (contas e imagens), `modal.mjs` (painel da foto em vários tamanhos), `formatos.mjs` (formatos do Download e contas paradas) e `geracao.mjs` (perfis, prompts e histórico) usam o app com cliques reais contra um site simulado. O primeiro substitui o conteúdo da área de transferência. Precisa de uma pasta com `cert.pem`, `chave.pem`, `previa.png`, `falso.jpg` (qualquer texto), `grande.jpg` (9984 × 6656) e `alfa.png` (4096 × 2731, com transparência), e de um `.exe` copiado para uma pasta com `dados` vazia ao lado.

Commits em português, no formato `tipo: descrição`. O app nunca deve gerar nem baixar sozinho.
