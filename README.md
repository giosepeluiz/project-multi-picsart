<div align="center">

<img src="src-tauri/icons/icon.png" width="128" alt="Ícone do Multi PicsArt">

# Multi PicsArt

### Suas contas do PicsArt AI Playground lado a lado, e a imagem original direto no seu programa.

**Um complemento para quem usa o PicsArt. Precisa de uma conta PicsArt para funcionar.**

[![Versão](https://img.shields.io/badge/versão-1.2.0_beta-FF47FF?style=for-the-badge)](https://github.com/giosepeluiz/project-multi-picsart/releases/tag/v1.2.0)
[![Windows](https://img.shields.io/badge/Windows-11-0078d4?style=for-the-badge)](https://github.com/giosepeluiz/project-multi-picsart/releases/tag/v1.2.0)
[![Linux](https://img.shields.io/badge/Linux-AppImage-fcc624?style=for-the-badge&logo=linux&logoColor=black)](https://github.com/giosepeluiz/project-multi-picsart/releases/tag/v1.2.0)
[![Android](https://img.shields.io/badge/Android-10%2B-3ddc84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/giosepeluiz/project-multi-picsart/releases/tag/android-v1.2.0)
[![Licença MIT](https://img.shields.io/badge/licença-MIT-24C7C2?style=for-the-badge)](LICENSE)

**[⬇️ Baixar](#️-download)** · **[📖 Como usar](#-como-funciona-passo-a-passo)** · **[🕰️ Versões](#️-histórico-de-versões)** · **[🤝 Contribuir](#-código-aberto-contribua)**

<a href="docs/imagens/principal.png"><img src="docs/imagens/principal.png" width="860" alt="Multi PicsArt com duas contas abertas, a grade de imagens e o painel de prompts"></a>

</div>

> 🇬🇧 **English summary:** *Multi PicsArt* is a free companion app for the PicsArt AI Playground, for Windows, Linux and Android (on a Mac, you can build it from source). **It requires your own PicsArt account** and does not generate images by itself. Keep up to 5 accounts signed in side by side, reuse prompts with fill-in fields and generation profiles, and copy, save or drag the full-resolution original instead of the preview. On Windows it can place the image straight into an Affinity shape. PC and phone sync over your own Wi-Fi. No tracking, no ads, no free credits: it is a better browser, not a way around PicsArt. In Portuguese, English and Spanish. MIT license. Not affiliated with PicsArt.

> [!IMPORTANT]
> **O Multi PicsArt depende de uma conta PicsArt.** Sozinho, ele não gera imagens: abre o site do PicsArt AI Playground e acrescenta o que falta. A conta é criada no [site do PicsArt](https://picsart.com), e cada geração usa os créditos dela. Se o PicsArt sair do ar ou mudar o site, o app sente junto.

---

## 👋 Por que eu criei este app

Eu gosto do PicsArt AI Playground e uso bastante. O que me cansava era o caminho entre a imagem pronta na tela e a imagem no meu trabalho:

- **Copiar trazia a imagem errada.** O copiar do navegador leva só a prévia. Num teste, ela tinha 1260 × 840 px, e a imagem que eu tinha gerado, 9984 × 6656 px.
- **Baixar era uma volta.** Salvar na pasta Downloads, procurar o arquivo, abrir no outro programa. Isso a cada imagem.
- **Trocar de conta era sair e entrar de novo**, com e-mail e senha toda vez.
- **Eu refazia o mesmo pedido.** O prompt era quase igual, mudando uma ou outra palavra, e era preciso escolher de novo o modelo, a resolução e a proporção.
- **O Affinity ficava longe.** Colocar a foto dentro de uma forma, no tamanho e no ângulo certos, era trabalho manual.
- **No celular eu começava do zero**, sem os prompts que já estavam prontos no PC.

O app oficial não resolvia: aceita uma conta por vez, o caminho até copiar é longo, não põe a imagem no Affinity e não deixa arrastar para outro programa.

Então fiz o **Multi PicsArt**. Ele abre o próprio site do PicsArt, com as contas lado a lado, e acrescenta os botões que faltavam. Três regras valem desde o começo:

1. **O que dá para guardar no seu aparelho fica no seu aparelho.** Não há servidor nem cadastro no app.
2. **É um complemento, não um atalho.** Quem gera é o PicsArt, com a sua conta e os seus créditos.
3. **Quem decide é você.** O app nunca aperta Generate, nunca baixa sozinho e, se não achar o original, avisa em vez de copiar a prévia.

## ✨ O que ele faz

| | |
|---|---|
| 👥 **Até 5 contas** | Começa com uma. O **+** acrescenta outra, e todas continuam logadas |
| 📋 **Copiar original** | A imagem completa na área de transferência, pronta para colar |
| 📐 **Copiar e baixar reduzido** | 10%, 25%, 50% ou o quanto você quiser a menos na largura e na altura, com a medida final na tela antes do clique |
| 💾 **Baixar em seis formatos** | O arquivo original sem recomprimir, ou PNG, JPEG, WebP, PDF e JPEG XL feitos a partir dele |
| 🖱️ **Arrastar** | Da página direto para outro programa |
| 🅰️ **Aplicar no Affinity** | A foto entra na forma selecionada, com um editor para mover, girar, recortar e espelhar antes |
| 🖼️ **Do Affinity para o PicsArt** | A seleção do Affinity vai para o campo como imagem de referência |
| 📝 **Prompts salvos** | Com campos e variáveis para completar e categoria. Dá para salvar direto da foto, com ou sem o modelo e as configurações usadas |
| 🧩 **98 blocos de prompt** | Estilos, luzes, câmeras profissionais, movimentos de câmera, filmes, épocas e preto e branco, cada um com um exemplo. Escolha vários: os textos se juntam sem repetir, e um alerta avisa quando dois não combinam |
| 🎬 **Imagem e vídeo** | Perfis, prompts, blocos e histórico funcionam nos dois modos do site. No vídeo, o Download traz o arquivo original |
| 🎛️ **Perfis de geração** | Um clique aplica modelo, resolução, proporção, pensamento e o resto |
| 🔁 **Última configuração** | Cada conta volta como você deixou, com o texto do campo |
| 🔍 **Ver em 100% e comparar** | O original em pixels reais, ou duas fotos lado a lado com o mesmo zoom |
| 🏷️ **Etiquetas nas fotos** | Aprovada, Refazer ou as suas, com cor na grade e filtro no painel |
| ✅ **Sinal de geração pronta** | A aba da conta avisa quando a geração termina, mesmo fora da tela |
| 🕘 **Histórico e últimas cópias** | O que você gerou, com busca, e as 10 últimas cópias a um clique |
| 🪙 **Créditos por conta** | O saldo do site ao lado do nome da conta |
| 🔄 **Sincronizar com o celular** | Prompts, perfis, etiquetas e preferências iguais no PC e no Android, pela sua rede |
| 📦 **Exportar e importar tudo** | Um arquivo leva os seus dados para outro PC ou celular |
| 🔳 **Modo foco** | Esconde os menus laterais do site |
| 🎨 **Do seu jeito** | Tema claro ou escuro, quatro tamanhos de texto, painel com largura ajustável, e português, inglês ou espanhol, que valem também no site |

## ⚠️ Importante

- **Tudo fica com você.** Contas, prompts, perfis, etiquetas e histórico ficam só no seu PC ou celular. O app não registra informações pessoais e não envia nada para o autor nem para terceiros. A internet serve para abrir o PicsArt, buscar nele as suas imagens e ver se há versão nova.
- **Sem créditos grátis e sem atalhos.** O Multi PicsArt é um navegador turbinado, feito para você trabalhar melhor com o PicsArt. Ele não dá créditos e não burla limites, planos nem cobranças: cada geração usa os créditos da sua conta, como no site.
- **Valem as regras do PicsArt.** O que você cria segue os termos e as políticas de geração de imagem do próprio PicsArt, que é marca registrada dos seus donos.

## ⬇️ Download

**Antes de baixar:** tenha uma conta PicsArt com e-mail e senha, porque a entrada com Google não funciona dentro de um app.

Tudo está na página da **[versão 1.2.0](https://github.com/giosepeluiz/project-multi-picsart/releases/tag/v1.2.0)**:

| Sistema | Arquivo | Como abrir |
|---|---|---|
| 🪟 **Windows 11 · instalador** | [`Multi-PicsArt-1.2.0-Windows-Setup.exe`](https://github.com/giosepeluiz/project-multi-picsart/releases/download/v1.2.0/Multi-PicsArt-1.2.0-Windows-Setup.exe) | Abra e siga as telas. Não precisa de administrador |
| 🪟 **Windows 11 · portátil** | [`Multi-PicsArt-1.2.0-Windows-Portable.zip`](https://github.com/giosepeluiz/project-multi-picsart/releases/download/v1.2.0/Multi-PicsArt-1.2.0-Windows-Portable.zip) | Extraia numa pasta fora da nuvem e abra `Multi PicsArt.exe` |
| 🐧 **Linux (x86_64)** | [`Multi-PicsArt-1.2.0-Linux.AppImage`](https://github.com/giosepeluiz/project-multi-picsart/releases/download/v1.2.0/Multi-PicsArt-1.2.0-Linux.AppImage) | Dê permissão de execução e abra (veja abaixo) |
| 🍎 **Mac** | Sem arquivo pronto | Dá para [compilar no próprio Mac](CONTRIBUTING.md). Ainda sem teste em um Mac de verdade |
| 📱 **Android 10+** | [`Multi-PicsArt-1.2.0-Android.apk`](https://github.com/giosepeluiz/project-multi-picsart/releases/download/android-v1.2.0/Multi-PicsArt-1.2.0-Android.apk) | Baixe no celular e toque para instalar |

> [!WARNING]
> **Na primeira vez, o Windows pode mostrar um aviso azul ("O Windows protegeu o computador").** Isso acontece com programas sem assinatura digital paga. Clique em **Mais informações** e **Executar assim mesmo**.
>
> 💡 **Dica:** clique com o botão direito no arquivo baixado, abra **Propriedades**, marque **Desbloquear** e só depois abra ou extraia. O `checksums.sha256` da página serve para conferir se o arquivo chegou inteiro.

### 🐧 No Linux

```bash
chmod +x Multi-PicsArt-1.2.0-Linux.AppImage
./Multi-PicsArt-1.2.0-Linux.AppImage
```

Tem tudo do Windows, menos o Affinity, que não existe para Linux. Se os vídeos do site não tocarem, instale os plugins do GStreamer da sua distribuição (`gstreamer1.0-plugins-good` e `gstreamer1.0-libav` no Ubuntu).

## 📱 Versão para Android

<div align="center"><a href="android/README.md"><img src="docs/imagens/android.png" width="860" alt="Multi PicsArt no celular: o site, a foto aberta, os campos para completar, os blocos com foto de exemplo e as fotos com etiqueta"></a></div>

Não é o PicsArt de PC encolhido: o site abre no formato de celular, e as contas, os prompts e as fotos têm telas próprias, feitas para o toque. Funciona em celular pequeno, dobrável e tablet.

📷 **Foto ou vídeo da câmera direto no campo de referência**, com zoom, flash, temporizador e troca de câmera. Também dá para escolher da galeria.

| | 🖥️ PC | 📱 Android |
|---|---|---|
| **Levar a imagem para outro app** | Copiar ou arrastar | Copiar ou compartilhar |
| **Baixar** | Para a pasta que você escolher | Direto para a galeria |
| **Affinity** | Windows e Mac | Não tem |
| **Prompts, perfis e etiquetas** | Painel ao lado | Folha que sobe com o dedo |

A comparação completa e o passo a passo estão no **[guia do Android](android/README.md)**.

## 📖 Como funciona, passo a passo

### 1. Entrar e acrescentar contas

Entre com o **e-mail e a senha da sua conta PicsArt**, como no site. Para outra conta, clique no **+**. `Ctrl+1` a `Ctrl+5` trocam de uma para a outra, e a página de uma conta parada é fechada para devolver memória, sem sair do login.

### 2. Levar a imagem original

<div align="center"><img src="docs/imagens/foto.png" width="760" alt="Foto aberta, com Copiar original e as reduções, cada uma com a medida final"></div>

Abra uma imagem gerada. **Copiar original** põe a imagem completa na área de transferência, e **Download** pergunta o formato. Os mesmos comandos estão no botão direito, e dá para arrastar a foto para outro programa.

Com um **vídeo** aberto, não há Copiar: o destaque passa para o **Download**, que traz o arquivo original.

**Precisa de uma imagem menor?** A seta ao lado de Copiar original, a linha **Baixar reduzido** do Download e o botão direito mostram as reduções, cada uma com a medida final:

| Imagem de 10000 × 8000 | Fica com |
|---|---|
| 10% menor | 9000 × 7200 |
| 25% menor | 7500 × 6000 |
| 50% menor | 5000 × 4000 |
| Outro tamanho | De 5% a 90% a menos, num controle que mostra a medida enquanto você arrasta |

A redução é feita no seu aparelho, a partir do original e só depois do clique. A proporção é mantida, e o arquivo baixado leva a medida no nome.

### 3. Prompts com campos

<div align="center"><img src="docs/imagens/prompts.png" width="760" alt="Prompts salvos, um prompt com campos para completar e a tela de salvar, com o modelo e as configurações"></div>

Ao salvar um prompt, ponha entre colchetes o que muda a cada uso:

```text
# House numbers
DOOR_NUMBER: [false]
MAIN_REFERENCE: [auto|true|false]

Obra em [cidade], fachada em [material: pedra].
```

Ao usar, o app pergunta `DOOR_NUMBER` e `MAIN_REFERENCE` com botões, e `cidade` e `material` com texto. O resto do prompt não muda. O "i" ao lado de **Transformar em campo** explica cada forma.

**Guardar o modelo e as configurações** já vem ligado ao salvar: usar o prompt traz de volta o modelo, a resolução, a proporção e o resto. Desligue para guardar só o texto.

### 4. Blocos prontos

<div align="center"><img src="docs/imagens/blocos.png" width="760" alt="Blocos de estilo, luz e época com foto de exemplo, e a lista dos escolhidos com o alerta de dois do mesmo tipo"></div>

Um clique põe o bloco no fim do prompt, e outro clique tira. São 98, com busca:

| Grupo | Exemplos |
|---|---|
| **Estilo, luz e câmera** | Fotorrealista, aquarela, Rembrandt, high key, macro, vista de cima |
| **Equipamento** | Canon EOS R5, Sony A7R V, Nikon Z8, Fujifilm GFX100 II, Leica M11, Hasselblad X2D, ARRI Alexa 35, DJI Mavic 3 Pro |
| **Filme e cor** | Kodak Portra 400, Kodak Gold 200, CineStill 800T, Ilford HP5 Plus, teal e laranja |
| **Época** | Anos 1920, máfia, dos anos 50 aos 2000, fita VHS, TV antiga, Super 8, synthwave, cyberpunk |
| **P&B** | Clássico, contrastado, noir, documental, sépia, uma só cor, cinema mudo |
| **Movimento (vídeo)** | Aproximar, afastar, órbita, travelling, grua, drone, câmera na mão, dolly zoom, câmera lenta, timelapse |

**Escolha quantos quiser.** Os textos se juntam no prompt sem repetir frase, e o painel mostra quantos estão em uso. Clique no número para ver a lista e tirar um ou todos. Se dois forem do mesmo tipo, como **Manhã** e **Fim de tarde**, aparece um alerta, porque juntos eles podem confundir o PicsArt.

**No modo Vídeo**, os movimentos vêm primeiro, com um minivídeo de exemplo, e os outros blocos trocam os termos de fotografia pelos de filmagem.

O texto de cada bloco é em inglês, detalhado, porque é o idioma que os modelos de imagem entendem melhor. O de retrato, por exemplo:

> Shot on Canon EOS R5, RF 85mm f/1.2L, ISO 100, f/1.4, 1/1000s, Portrait picture style, eyes in critical focus, smooth and realistic skin with visible pores, soft flattering light, creamy round bokeh, background far behind the subject, warm natural color

Você pode mudar, excluir e criar os seus. Quer ver melhor? A lupa no canto da miniatura abre a foto grande, com o texto inteiro. No celular, segure o dedo nela. Prefere só os nomes? Os dois ícones ao lado da busca alternam entre miniaturas e nomes, como num explorador de arquivos.

### 5. Aplicar no Affinity

1. No Affinity, ligue Configurações > Model Context Protocol e deixe o programa aberto. Testado na versão 3.3.4.
2. Selecione uma forma fechada no documento.
3. No Multi PicsArt, abra a foto e clique em **Aplicar no Affinity**.
4. Ajuste a imagem e clique em **Aplicar**.

O caminho contrário também existe: selecione uma ou mais camadas no Affinity e clique em **Seleção do Affinity**, na barra do app. A imagem entra no campo de geração como referência, com fundo branco e até 2048 px no lado maior.

### 6. Organizar

- **Etiquetas:** clique numa foto com o botão direito e escolha uma ou mais. As marcadas ficam na aba **Fotos** do painel.
- **Comparar:** botão direito, **Comparar**, e o mesmo na segunda foto. A roda do mouse aproxima, `0` mostra a foto inteira e `1` mostra em 100%.
- **Modo foco:** esconde os menus do site. Abrir o menu traz tudo de volta.

### 7. Sincronizar com o celular

<div align="center"><img src="docs/imagens/sincronizar.png" width="760" alt="QR code para conectar o celular, em Configurações, Sincronização"></div>

1. No PC, abra **Configurações > Sincronização**, ligue e clique em **Conectar um celular**. Se o Windows perguntar sobre o firewall, permita em **redes privadas**.
2. No celular, abra **Configurações > Sincronização** e leia o QR code.

Daí em diante é sozinho, com os dois abertos no mesmo Wi-Fi. O login do PicsArt não é copiado: entre uma vez em cada aparelho.

### 8. Levar tudo com você

Em **Configurações > Seus dados**, **Exportar** guarda um arquivo com todas as contas, prompts, histórico, etiquetas e preferências, sem o login. **Importar** mostra o que há no arquivo antes de juntar com o que você já tem. **Apagar todos os dados** deixa o app como no primeiro uso.

## ⌨️ Atalhos e acessibilidade

| Atalho | Ação |
|---|---|
| `Ctrl+1` a `Ctrl+5` | Trocar de conta |
| `Alt+1` a `Alt+9` | Aplicar um perfil |
| `Ctrl+↑` | Abrir os prompts salvos |
| `Ctrl+Shift+C` | Copiar o original da imagem aberta |
| `Ctrl+Shift+F` | Modo foco |
| `Ctrl+Z` e `Ctrl+Y` | Desfazer e refazer, no editor do Affinity |
| `C`, `R`, `H` e `V` | Recortar, girar 90° e espelhar, no editor do Affinity |

Tudo o que é do app funciona pelo teclado e tem nome para leitor de tela. O texto tem quatro tamanhos, e as animações param se o seu sistema pede menos movimento.

## 🔒 Privacidade

Sem coleta de dados, sem anúncios e sem estatísticas. As sessões ficam no seu aparelho e o app não vê a sua senha. O único contato fora do PicsArt é a pergunta ao GitHub se há versão nova. Detalhes em [PRIVACY.md](PRIVACY.md).

## 🕰️ Histórico de versões

### 📱 1.0 a 1.2: no PC e no celular
- **1.2.0**: câmera, galeria e vídeo como referência no Android, e botões de excluir de segurar.
- **1.1.0**: copiar e baixar reduzido, modo Vídeo, 98 blocos com exemplo, vários blocos juntos e ícones.
- **1.0.0**: Android, sincronização, exportar e importar tudo, instalador, atualização dentro do app, Linux e Mac.

### 🎨 0.4 a 0.7: criar mais rápido
- **0.7.0**: variáveis nos prompts, painel ajustável e PicsArt no idioma do app.
- **0.6.0**: blocos de prompt, créditos, modo foco, etiquetas e últimas cópias.
- **0.5.0**: seleção do Affinity como referência, sinal de geração pronta, comparar e ver em 100%.
- **0.4.0**: Aplicar no Affinity, com editor, e campos nos prompts.

### 🌱 0.1 a 0.3: o começo
- **0.3.0**: seis formatos no Download e contas paradas.
- **0.2.0**: perfis, prompts, última configuração e histórico.
- **0.1.0**: a primeira. Contas, copiar, baixar e arrastar.

Tudo o que mudou, versão por versão, está no [CHANGELOG](CHANGELOG.md).

## 🛠️ Para desenvolvedores

No PC, Rust e Tauri 2, com a tela em HTML, CSS e JavaScript puros. No Android, Kotlin e Jetpack Compose, com o mesmo código de imagem em Rust. Como compilar e testar: [CONTRIBUTING.md](CONTRIBUTING.md) e [android/README.md](android/README.md).

## 🤝 Código aberto: contribua!

O código está todo aqui, com [licença MIT](LICENSE). Achou um erro ou teve uma ideia? Abra uma [issue](https://github.com/giosepeluiz/project-multi-picsart/issues). Se for falha de segurança, siga o [SECURITY.md](SECURITY.md). As bibliotecas usadas e as licenças delas estão em [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md).

## 👤 Autor

**Giosepe Luiz dos Santos**, com colaboração do Claude Opus 5.6 (Claude Code).

[![Instagram](https://img.shields.io/badge/Instagram-giosepeluiz-E4405F?style=flat-square&logo=instagram&logoColor=white)](https://www.instagram.com/giosepeluiz)
[![GitHub](https://img.shields.io/badge/GitHub-giosepeluiz-181717?style=flat-square&logo=github)](https://github.com/giosepeluiz)
[![Facebook](https://img.shields.io/badge/Facebook-giosepeluiz-0866FF?style=flat-square&logo=facebook&logoColor=white)](https://www.facebook.com/giosepeluiz)
[![E-mail](https://img.shields.io/badge/e--mail-contato%40arqueirover.de-24C7C2?style=flat-square)](mailto:contato@arqueirover.de)

## 💬 Para terminar

Se o Multi PicsArt poupar o seu tempo, deixe uma ⭐ no repositório: ajuda outras pessoas a achar. Boas criações! ✨

---

<sub>PicsArt, Affinity e Canva são marcas registradas dos seus donos, assim como as marcas de câmeras, lentes e filmes citadas nos blocos: elas só descrevem um visual, e os exemplos foram gerados por IA, não feitos com esses equipamentos. **Projeto independente, sem vínculo com nenhuma delas.**</sub>
