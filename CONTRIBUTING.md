# Como contribuir

**Windows:** Rust, ferramentas de C++ do Visual Studio e WebView2 (já vem no Windows 11).

**Linux:** Rust, `cmake`, `ninja-build`, `libwebkit2gtk-4.1-dev` e `libgtk-3-dev`.

**Mac:** Rust, Xcode, `cmake` e `ninja`. Não há arquivo pronto: em `src-tauri`, `CMAKE_GENERATOR=Ninja npx @tauri-apps/cli@2.13.0 build --bundles dmg` monta o seu. Ainda sem teste em um Mac de verdade.

```powershell
cd src-tauri
cargo run
cargo test
cargo clippy --all-targets
cargo build --release
```

Se a pasta do projeto for sincronizada com a nuvem, defina `CARGO_TARGET_DIR` para uma pasta local.

**JPEG XL:** a libjxl é compilada junto. Tenha CMake e Ninja no `PATH` e, no Windows sem o Clang do Visual Studio, `CMAKE_GENERATOR=Ninja`. A primeira compilação demora alguns minutos.

**Android:** Android SDK 35 com NDK, JDK 17, Rust com `aarch64-linux-android` e `x86_64-linux-android`, CMake e Ninja. Na raiz do projeto:

```powershell
node android/compilar.mjs testDebugUnitTest lintDebug
node android/compilar.mjs
```

Mais no [guia do Android](android/README.md).

**Campos, blocos e textos**: `node --test testes/simulado/campos.mjs testes/simulado/textos.mjs testes/simulado/blocos.mjs`.

**Teste de ponta a ponta** (Node 22 ou mais novo): `testes/simulado/fluxo.mjs` (contas e imagens), `modal.mjs` (painel da foto em vários tamanhos), `reduzir.mjs` (copiar e baixar em medida menor), `formatos.mjs` (formatos do Download e contas paradas), `geracao.mjs` (perfis, prompts e histórico), `video.mjs` (o modo Vídeo e vários blocos juntos), `foto.mjs` (salvar pela foto, com e sem as configurações, e campos do prompt), `carregar.mjs` (telas de carregamento), `visor.mjs` (100% e comparação), `sinal.mjs` (sinal na aba da conta), `organizar.mjs` (créditos, blocos e miniaturas, modo foco e etiquetas), `variaveis.mjs` (variáveis, largura do painel e idioma do site), `idioma.mjs` (troca de idioma durante a abertura, repetida por 50 segundos), `referencia.mjs` (seleção do Affinity no campo) e `affinity.mjs` (Aplicar no Affinity) usam o app com cliques reais contra um site simulado. O `fluxo` e o `reduzir` substituem o conteúdo da área de transferência. Precisa de uma pasta com `cert.pem`, `chave.pem`, `previa.png`, `falso.jpg` (qualquer texto), `grande.jpg` (9984 × 6656) e `alfa.png` (4096 × 2731, com transparência), e de um `.exe` copiado para uma pasta com `dados` vazia ao lado.

**`affinity.mjs`** precisa do Affinity aberto com o MCP ligado. Ele cria os próprios documentos, só mexe neles e fecha no fim. Rode o `modal.mjs` sem forma selecionada no Affinity, porque o botão a mais muda o painel.

**Atualização:** `atualizar.mjs` troca a versão portátil de verdade, com um servidor local e uma chave criada na hora. **Instalador:** `instalador.mjs` instala, atualiza e desinstala. Os dois pedem programas compilados com `MP_TESTE=1`, que usam outro nome e outra pasta de dados e não tocam nos seus.

**Sincronização e dados:** `sincronia.mjs` conecta o código de verdade do Android ao app do PC, na própria máquina (precisa das ferramentas do Android). `apagar.mjs` apaga tudo e confere o que ficou. Os dois também pedem `MP_TESTE=1`.

**Linux:** `linux.mjs` roda dentro do Linux, com `webkit.mjs` no lugar da conversa com o WebView2.

## Montar uma versão

1. Mude a versão em `src-tauri/Cargo.toml` (vale para o Android também), escreva o `CHANGELOG.md`, `docs/publicar/NOTAS-X.Y.Z.md` e `docs/publicar/NOTAS-android-X.Y.Z.md`.
2. Se as bibliotecas mudaram: `node ferramentas/licencas.mjs`.
3. No Linux, em `src-tauri`: `MP_PUBLICADA=1 npx @tauri-apps/cli build --bundles appimage`.
4. No Windows: `node ferramentas/empacotar.mjs caminho/do/arquivo.AppImage`. Ele monta `releases/vX.Y.Z/` com instalador, versão portátil, Linux, lista de componentes e checksums, e `releases/android-vX.Y.Z/` com o APK. O passo a passo da publicação fica no `PUBLICAR.md` da pasta.

A atualização automática só existe quando o programa é compilado com `MP_PUBLICADA` e há uma chave pública em `src-tauri/atualizacao.pub`. A chave privada nasce, junto com a do APK, com `node ferramentas/chave.mjs`, fora do projeto, e nunca vai para o Git. Quem publica uma versão própria cria a sua chave.

Commits em português, no formato `tipo: descrição`. O app nunca deve gerar nem baixar sozinho.
