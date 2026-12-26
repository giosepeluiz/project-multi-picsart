<div align="center">

<img src="src-tauri/icons/icon.png" width="112" alt="Ícone do Multi PicsArt">

# Multi PicsArt

### Suas contas do PicsArt AI Playground lado a lado, e a imagem original direto no seu programa.

![Versão](https://img.shields.io/badge/versão-0.7.0_beta-FF47FF?style=for-the-badge)
![Windows](https://img.shields.io/badge/Windows-11-0078d4?style=for-the-badge)
[![Licença MIT](https://img.shields.io/badge/licença-MIT-24C7C2?style=for-the-badge)](LICENSE)

</div>

> 🇬🇧 **English summary:** a small Windows browser for the PicsArt AI Playground. Keep up to 5 accounts signed in, and reuse generation profiles and prompts, and copy, save or drag the full-resolution original instead of the preview. Independent project, not affiliated with PicsArt.

## 👋 Olá!

Copiar a imagem da tela do PicsArt traz só a prévia. Para ter a imagem completa, é preciso baixar e procurar na pasta Downloads. E trocar de conta exige sair e entrar de novo. O Multi PicsArt resolve essas três coisas.

<!-- PREENCHER: a história do Giosepe, em primeira pessoa -->

## ✨ O que ele faz

| | |
|---|---|
| 👥 **Até 5 contas** | Começa com uma. O **+** acrescenta outra, e todas continuam logadas |
| 📋 **Copiar original** | A imagem completa na área de transferência, pronta para colar |
| 💾 **Baixar em seis formatos** | O arquivo original sem recomprimir, ou PNG, JPEG, WebP, PDF e JPEG XL feitos a partir dele |
| 🧹 **Contas paradas** | A página de uma conta sem uso é fechada e devolve memória, sem sair do login |
| 🖱️ **Arrastar** | Da página direto para outro programa |
| 🅰️ **Aplicar no Affinity** | A foto entra na forma selecionada, com um editor para mover, girar, recortar e espelhar antes |
| 🖼️ **Do Affinity para o PicsArt** | A seleção do Affinity vai para o campo como imagem de referência |
| 🔍 **Ver em 100% e comparar** | O original em pixels reais, ou duas fotos lado a lado com o mesmo zoom |
| ✅ **Sinal de geração pronta** | A aba da conta avisa quando a geração termina, mesmo fora da tela |
| 🎛️ **Perfis de geração** | Um clique aplica modelo, resolução, proporção, pensamento e o resto |
| 📝 **Prompts salvos** | Com campos e variáveis para completar, categoria e perfil ligado. Dá para salvar direto da foto, com o modelo usado |
| 🧩 **Blocos de prompt** | Estilo, luz e câmera entram e saem do texto com um clique |
| 🔁 **Última configuração** | Cada conta volta como você deixou, com o texto do campo |
| 🕘 **Histórico** | O que você gerou, com busca, só no seu PC |
| 🏷️ **Etiquetas nas fotos** | Aprovada, Refazer ou as suas, com cor na grade e filtro no painel, só no seu PC |
| 📚 **Últimas 10 cópias** | Copie de novo com um clique, direto da memória |
| 🪙 **Créditos por conta** | O saldo do site ao lado do nome da conta |
| 🔳 **Modo foco** | Esconde os menus laterais do site |
| 🎨 **Do seu jeito** | Tema claro ou escuro, quatro tamanhos de texto, painel com largura ajustável e quatro idiomas, que valem também no site |

O app **nunca aperta Generate** nem baixa nada sozinho.

## ⚠️ Importante

- **Tudo fica no seu PC.** Contas, prompts, perfis, etiquetas e histórico ficam só na sua máquina. O app não coleta informações pessoais e não envia nada para o autor nem para terceiros. A internet serve só para abrir o PicsArt e buscar nele as suas imagens.
- **Sem créditos grátis e sem atalhos.** O Multi PicsArt é um navegador turbinado, feito para você trabalhar melhor com o PicsArt. Ele não dá créditos e não burla limites, planos nem cobranças: cada geração usa os créditos da sua conta, como no site.
- **Valem as regras do PicsArt.** O que você cria segue os termos e as políticas de geração de imagem do próprio PicsArt, que é marca registrada dos seus donos.

## ⬇️ Download

| Sistema | Arquivo | Como abrir |
|---|---|---|
| Windows 11 | `Multi-PicsArt-0.7.0-Windows-Portable.zip` | Extraia numa pasta fora da nuvem e abra `Multi PicsArt.exe` |

> [!WARNING]
> O programa não tem assinatura digital, então o Windows pode avisar na primeira vez. Clique em **Mais informações** e **Executar assim mesmo**.

## 📖 Como usar

1. Entre com **e-mail e senha**. A entrada com Google não funciona dentro de um app.
2. Clique no **+** para acrescentar outra conta.
3. Abra uma imagem gerada. Os botões do app ficam acima do Download do site e também no botão direito.

### Aplicar no Affinity

1. No Affinity, ligue Configurações > Model Context Protocol e deixe o programa aberto. Testado na versão 3.3.4.
2. Selecione uma forma fechada no documento.
3. No Multi PicsArt, abra a foto e clique em **Aplicar no Affinity**.
4. Ajuste a imagem e clique em **Aplicar**.

No editor: `Ctrl+Z` e `Ctrl+Y` desfazem e refazem, `C` recorta, `R` gira 90°, `H` e `V` espelham, a roda do mouse aproxima, espaço arrasta a vista e `Ctrl+0` enquadra.

### Do Affinity para o PicsArt

Com o Model Context Protocol ligado, selecione uma ou mais camadas no Affinity. O botão **Seleção do Affinity** aparece na barra do Multi PicsArt e põe a imagem no campo de geração, com fundo branco e até 2048 px no lado maior. O modelo escolhido precisa aceitar imagem.

### Comparar

Clique numa foto com o botão direito e escolha **Comparar**. Depois faça o mesmo na segunda. No visor, a roda do mouse aproxima, `0` mostra a foto inteira e `1` mostra em 100%.

### Variáveis nos prompts

Ao salvar um prompt, ponha entre colchetes o que muda a cada uso:

```text
# House numbers
DOOR_NUMBER: [false]
MAIN_REFERENCE: [auto|true|false]

Obra em [cidade], fachada em [material: pedra].
```

Ao usar, o app pergunta `DOOR_NUMBER` e `MAIN_REFERENCE` com botões, e `cidade` e `material` com texto. O resto do prompt não muda. O "i" ao lado de **Transformar em campo** explica cada forma.

### Etiquetas e modo foco

Clique numa foto com o botão direito e escolha uma ou mais etiquetas. As fotos marcadas ficam na aba **Fotos** do painel.

No modo foco, abrir o menu do site traz tudo de volta. Se o agente do site estava aberto, o primeiro clique no botão dele fecha e o segundo abre.

### Atalhos

| Atalho | Ação |
|---|---|
| `Ctrl+1` a `Ctrl+5` | Trocar de conta |
| `Alt+1` a `Alt+9` | Aplicar um perfil |
| `Ctrl+↑` | Abrir os prompts salvos |
| `Ctrl+Shift+C` | Copiar o original da imagem aberta |
| `Ctrl+Shift+F` | Modo foco |

## 🔒 Privacidade

Sem coleta de dados. As sessões ficam no seu PC e o app não vê a sua senha. Detalhes em [PRIVACY.md](PRIVACY.md).

## 🕰️ Histórico de versões

- **0.7.0**: variáveis nos prompts, painel ajustável e PicsArt no idioma do app.
- **0.6.0**: blocos de prompt, créditos, modo foco, etiquetas e últimas cópias.
- **0.5.0**: seleção do Affinity como referência, sinal de geração pronta, comparar e ver em 100%.
- **0.4.0**: Aplicar no Affinity, com editor, e campos nos prompts.
- **0.3.0**: seis formatos no Download e contas paradas.
- **0.2.0**: perfis, prompts, última configuração e histórico.
- **0.1.0**: a primeira. Contas, copiar, baixar e arrastar. Veja o [CHANGELOG](CHANGELOG.md).

## 🛠️ Para desenvolvedores

Rust, Tauri 2 e WebView2, com a tela em HTML, CSS e JavaScript puros. Como compilar e testar: [CONTRIBUTING.md](CONTRIBUTING.md).

## 👤 Autor

Desenvolvido por Giosepe Luiz dos Santos, com colaboração do Claude Opus 5.6 (Claude Code). [Instagram](https://www.instagram.com/giosepeluiz) · [GitHub](https://github.com/giosepeluiz) · [Facebook](https://www.facebook.com/giosepeluiz) · contato@arqueirover.de

PicsArt, Affinity e Canva são marcas registradas dos seus donos. **Projeto independente, sem vínculo com o PicsArt, o Affinity ou o Canva.** Código aberto, [licença MIT](LICENSE).
