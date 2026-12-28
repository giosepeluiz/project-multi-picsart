<div align="center">

<img src="../src-tauri/icons/icon.png" width="112" alt="Ícone do Multi PicsArt">

# Multi PicsArt para Android 📱

### O PicsArt no formato do celular, com as suas contas, os seus prompts e a imagem original.

![Versão](https://img.shields.io/badge/versão-1.2.0_beta-FF47FF?style=for-the-badge)
![Android](https://img.shields.io/badge/Android-10%2B-3ddc84?style=for-the-badge&logo=android&logoColor=white)
[![Licença MIT](https://img.shields.io/badge/licença-MIT-24C7C2?style=for-the-badge)](../LICENSE)

<img src="../docs/imagens/android.png" width="860" alt="Telas do app: o PicsArt no celular, a foto aberta, os prompts, os campos para completar e as fotos com etiqueta">

</div>

> [!IMPORTANT]
> **É um complemento e depende de uma conta PicsArt.** O app não gera imagens sozinho: ele abre o site do PicsArt com a sua conta, e cada geração usa os créditos dela.

> 🇬🇧 **English summary:** the Android version of *Multi PicsArt*, an add-on that needs your own PicsArt account. It opens the mobile layout of the PicsArt AI Playground, keeps up to 5 accounts signed in, and brings your prompts, profiles and tags to screens made for touch. It syncs with the PC app over your own Wi-Fi. No ads, no tracking, no Google services required. Not affiliated with PicsArt.

## 👋 O que muda em relação ao PC?

O celular não mostra o PicsArt de PC encolhido: ele abre a versão do site feita para celular, e o resto são telas próprias. Os dados são os mesmos e podem ficar sincronizados.

| | 🖥️ PC (Windows, Linux e Mac) | 📱 Android |
|---|---|---|
| **Contas** | Até 5, em abas | Até 5, na faixa de cima, ou na lateral com o celular deitado |
| **Prompts, blocos, perfis, fotos e histórico** | Painel ao lado do site | Folha que sobe de baixo. Em tablet, painel ao lado |
| **Copiar original** | Pronta para colar em qualquer programa | Pronta para colar em apps que aceitam imagem |
| **Copiar e baixar reduzido** | Na seta do Copiar, no menu Download e no botão direito | Na seta do Copiar e no menu Download |
| **Baixar** | Para a pasta que você escolher | Direto para a galeria. PDF, JPEG XL e vídeos vão para Downloads |
| **Ver o bloco grande** | Lupa na miniatura | Segurar o dedo na miniatura |
| **Levar para outro app** | Arrastar | **Compartilhar** |
| **Pôr uma referência no campo** | Colar, arrastar ou trazer a seleção do Affinity | Botão da câmera: foto, vídeo ou galeria |
| **Affinity** | Aplicar na forma e trazer a seleção (menos no Linux) | Não tem |
| **Ver em 100% e comparar** | Roda do mouse | Dois dedos ou dois toques |
| **Modo foco** | Sim | Não precisa: o site de celular já não tem menus laterais |
| **Sinal de geração pronta** | Na aba da conta | Na foto da conta, com o app aberto. Em segundo plano, não avisa |
| **Ditar o prompt** | Microfone do site | Microfone do teclado |
| **Atualização** | Baixa e aplica ao fechar | Baixa, e o Android pede a sua confirmação |

## ⬇️ Instalar

1. Baixe o `Multi-PicsArt-1.2.0-Android.apk` no celular.
2. Toque nele. Na primeira vez, o Android pede para **permitir a instalação de apps desta fonte**: permita e volte.
3. Abra e entre com o **e-mail e a senha da sua conta PicsArt**. Ainda não tem uma? Crie no [site do PicsArt](https://picsart.com). A entrada com Google não funciona dentro de um app.

Precisa do **Android 10 ou mais novo**, com o Android System WebView atualizado. Em WebView antigo, o app abre uma conta só.

## 📷 Câmera e galeria como referência

Toque na câmera, na barra de cima. Tire a foto, grave o vídeo ou escolha da galeria, confira e toque em **Usar**: o arquivo entra no campo do PicsArt.

- **Na foto:** zoom, flash, temporizador, luz, grade, formato (4:3, 16:9 e 1:1) e troca de câmera. Toque na imagem para focar. O botão de volume também dispara.
- **No vídeo:** lanterna, microfone, pausa e zoom. A gravação para sozinha no limite de segundos do modelo.
- **O que aparece depende do modelo.** Se ele não aceita vídeo, só há foto. Se aceita início e fim, você escolhe onde usar.

A foto e o vídeo feitos aqui não vão para a galeria. O app nunca aperta Gerar: isso é com você.

## 🔄 Sincronizar com o PC

1. No PC, abra **Configurações > Sincronização**, ligue e clique em **Conectar um celular**.
2. No celular, abra **Configurações > Sincronização** e toque em **Conectar**.
3. Leia o QR code do PC, ou digite o código que aparece embaixo dele.

Daí em diante é sozinho: com os dois abertos no mesmo Wi-Fi, o que muda em um aparece no outro. O ícone ao lado das contas gira enquanto troca dados, e tocar nele sincroniza na hora.

> 💡 **O celular não acha o PC?** Os dois precisam estar no mesmo Wi-Fi, e a rede precisa estar como **Privada** no Windows. Redes de hotel e de visitantes costumam separar os aparelhos.

O que vai: contas, apelidos, perfis, prompts, blocos, histórico, etiquetas e preferências. O **login não vai**: entre uma vez em cada aparelho. Se você mudar o mesmo prompt nos dois antes de sincronizar, ficam as duas versões.

## 🔒 Privacidade

Sem coleta, sem anúncios e sem serviços do Google. Permissões:

| Permissão | Para quê |
|---|---|
| Internet e estado da rede | Abrir o PicsArt, sincronizar e procurar versão nova |
| Câmera | Tirar a foto ou gravar o vídeo de referência e ler o QR code do PC. É opcional |
| Microfone | Som do vídeo de referência. É opcional, e dá para gravar sem ele |
| Instalar apps | Entregar a versão nova ao instalador do Android |

Detalhes em [PRIVACY.md](../PRIVACY.md).

## 🛠️ Para desenvolvedores

Kotlin, Jetpack Compose e Room. O código que conversa com o site (`src-tauri/pagina.js`), os textos (`ui/textos.json`) e os exemplos são os mesmos do PC, juntados na compilação. A leitura e a conversão das imagens usam o mesmo Rust do PC, em `nativo/`.

```bash
node android/compilar.mjs                          # APK de entrega
node android/compilar.mjs testDebugUnitTest        # testes
node android/compilar.mjs lintDebug                # Android Lint
MP_SEM_NATIVO=1 node android/compilar.mjs assembleDebug   # sem recompilar o Rust
```

Precisa do Android SDK 35 com NDK, do JDK 17, do Rust com `aarch64-linux-android` e `x86_64-linux-android`, e de CMake e Ninja no `PATH`.

`TelasTest` abre todas as telas em cinco tamanhos, de um celular pequeno com letra muito grande a um tablet, e recusa texto cortado, botão sem nome ou menor que um dedo. Com `MP_FOTOS=<pasta>` ele guarda as capturas.

**Num aparelho de verdade ou no emulador**, com o site simulado: `ADB=<caminho do adb> node testes/simulado/celular.mjs <app-debug.apk> <pasta com o certificado e as imagens> <pasta de saída>`. Ele confere os textos, a cópia e os downloads do original, as contas separadas, a câmera e a galeria como referência, a tela deitada e a de dobrável. Precisa de um Android de testes, como o do emulador, porque troca o endereço do site. Rode com o adb sem root (`adb unroot`): apagado pelo root, um arquivo continua no índice da galeria e o app não consegue gravar outro com o mesmo nome.

A chave de assinatura nasce com `node ferramentas/chave.mjs` e fica fora do projeto, em `~/.multi-picsart/android.properties` (`arquivo`, `nome` e `senha`). Sem ela, o APK sai com a chave de teste do SDK. O Android só atualiza um app assinado com a mesma chave.

| Pasta | O que tem |
|---|---|
| `web/` | As páginas do site, uma por conta, e a lista do que elas podem pedir ao app |
| `dados/` | Banco, exportar e importar |
| `sincronia/` | Conversa com o PC e a junção dos dois lados |
| `atualizacao/` | Procurar, baixar e conferir a versão nova |
| `camera/` | A câmera e a entrega do arquivo ao campo do PicsArt |
| `imagem/` | Originais, conversão, miniaturas |
| `tela/` | As telas |

## ❤️ Autor

Giosepe Luiz dos Santos, com colaboração do Claude Opus 5.6 (Claude Code). [Licença MIT](../LICENSE), como o resto do projeto. PicsArt é marca registrada dos seus donos: projeto independente, sem vínculo com eles.
