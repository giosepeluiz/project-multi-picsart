<div align="center">

<img src="src-tauri/icons/icon.png" width="112" alt="Ícone do Multi PicsArt">

# Multi PicsArt

### Suas contas do PicsArt AI Playground lado a lado, e a imagem original direto no seu programa.

![Versão](https://img.shields.io/badge/versão-0.3.0_beta-FF47FF?style=for-the-badge)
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
| 🎛️ **Perfis de geração** | Um clique aplica modelo, resolução, proporção, pensamento e o resto |
| 📝 **Prompts salvos** | Com campos `[assim]` para preencher, categoria e perfil ligado |
| 🔁 **Última configuração** | Cada conta volta como você deixou, com o texto do campo |
| 🕘 **Histórico** | O que você gerou, com busca, só no seu PC |
| 🎨 **Do seu jeito** | Tema claro ou escuro, quatro tamanhos de texto e quatro idiomas |

O app **nunca aperta Generate** nem baixa nada sozinho.

## ⬇️ Download

| Sistema | Arquivo | Como abrir |
|---|---|---|
| Windows 11 | `Multi-PicsArt-0.3.0-Windows-Portable.zip` | Extraia numa pasta fora da nuvem e abra `Multi PicsArt.exe` |

> [!WARNING]
> O programa não tem assinatura digital, então o Windows pode avisar na primeira vez. Clique em **Mais informações** e **Executar assim mesmo**.

## 📖 Como usar

1. Entre com **e-mail e senha**. A entrada com Google não funciona dentro de um app.
2. Clique no **+** para acrescentar outra conta.
3. Abra uma imagem gerada. Os botões do app ficam acima do Download do site e também no botão direito.

| Atalho | Ação |
|---|---|
| `Ctrl+1` a `Ctrl+5` | Trocar de conta |
| `Alt+1` a `Alt+9` | Aplicar um perfil |
| `Ctrl+↑` | Abrir os prompts salvos |
| `Ctrl+Shift+C` | Copiar o original da imagem aberta |

## 🔒 Privacidade

Sem coleta de dados. As sessões ficam no seu PC e o app não vê a sua senha. Detalhes em [PRIVACY.md](PRIVACY.md).

## 🕰️ Histórico de versões

- **0.2.0**: perfis, prompts, última configuração e histórico.
- **0.1.0**: a primeira. Contas, copiar, baixar e arrastar. Veja o [CHANGELOG](CHANGELOG.md).

## 🛠️ Para desenvolvedores

Rust, Tauri 2 e WebView2, com a tela em HTML, CSS e JavaScript puros. Como compilar e testar: [CONTRIBUTING.md](CONTRIBUTING.md).

## 👤 Autor

Desenvolvido por Giosepe Luiz dos Santos, com colaboração do Claude Opus 5.6 (Claude Code). [Instagram](https://www.instagram.com/giosepeluiz) · [GitHub](https://github.com/giosepeluiz) · [Facebook](https://www.facebook.com/giosepeluiz) · contato@arqueirover.de

"PicsArt" é marca de sua dona. **Projeto independente, sem vínculo com o PicsArt.** Código aberto, [licença MIT](LICENSE).
