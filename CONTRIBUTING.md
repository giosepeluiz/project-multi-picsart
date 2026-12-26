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

**Campos dos prompts**: `node --test testes/simulado/campos.mjs`.

**Teste de ponta a ponta** (Node 22 ou mais novo): `testes/simulado/fluxo.mjs` (contas e imagens), `modal.mjs` (painel da foto em vários tamanhos), `formatos.mjs` (formatos do Download e contas paradas), `geracao.mjs` (perfis, prompts e histórico), `foto.mjs` (salvar pela foto e campos do prompt), `carregar.mjs` (telas de carregamento), `visor.mjs` (100% e comparação), `sinal.mjs` (sinal na aba da conta), `organizar.mjs` (créditos, blocos, modo foco e etiquetas), `variaveis.mjs` (variáveis, largura do painel e idioma do site), `referencia.mjs` (seleção do Affinity no campo) e `affinity.mjs` (Aplicar no Affinity) usam o app com cliques reais contra um site simulado. O primeiro substitui o conteúdo da área de transferência. Precisa de uma pasta com `cert.pem`, `chave.pem`, `previa.png`, `falso.jpg` (qualquer texto), `grande.jpg` (9984 × 6656) e `alfa.png` (4096 × 2731, com transparência), e de um `.exe` copiado para uma pasta com `dados` vazia ao lado.

**`affinity.mjs`** precisa do Affinity aberto com o MCP ligado. Ele cria os próprios documentos, só mexe neles e fecha no fim. Rode o `modal.mjs` sem forma selecionada no Affinity, porque o botão a mais muda o painel.

Commits em português, no formato `tipo: descrição`. O app nunca deve gerar nem baixar sozinho.
