# v1.1.0 – PC e celular, juntos

O Multi PicsArt chegou ao celular, e os dois conversam: o prompt que você salva no PC aparece no Android, e o contrário também. É a primeira versão publicada, e ela ainda é **beta**: se algo sair do lugar, abra uma [issue](https://github.com/giosepeluiz/project-multi-picsart/issues).

> **É um complemento e depende de uma conta PicsArt.** O app não gera imagens sozinho: ele abre o site do PicsArt com a sua conta, e cada geração usa os créditos dela.

## ✨ Novo na 1.1.0

- 📐 **Copiar e baixar reduzido**: 10%, 25%, 50% ou outro tamanho, com a medida final na tela antes do clique.
- 🎬 **Modo Vídeo**: perfis, prompts, blocos e histórico também para vídeo, e o Download traz o arquivo original.
- 🧩 **98 blocos de prompt com exemplo**: movimentos de câmera com minivídeo, câmeras profissionais, filmes, épocas (dos anos 1920 aos 2000, máfia, VHS, cyberpunk) e preto e branco, com textos bem mais detalhados. Um ícone alterna entre miniaturas e só os nomes.
- ➕ **Junte vários blocos**: os textos se somam sem repetir, um contador mostra quantos estão em uso, e um alerta avisa quando dois são do mesmo tipo.
- 📝 **Salvar o prompt com ou sem o modelo e as configurações** usadas na geração.
- 🎯 **Ícones** nos botões do painel e nas Configurações.

## 📱 Vindo da 1.0.0

A 1.0.0 não chegou a ser publicada, então isto também é novo por aqui:

- 📱 **App para Android**, com o PicsArt no formato de celular e telas feitas para o toque. Está na [release do Android](https://github.com/giosepeluiz/project-multi-picsart/releases/tag/android-v1.1.0).
- 🔄 **Sincronizar PC e celular** pela sua rede: contas, perfis, prompts, blocos, histórico, etiquetas e preferências. Leia o QR code uma vez e esqueça. Um interruptor desliga tudo.
- 📦 **Exportar e importar tudo** em um arquivo só, para trocar de PC ou guardar uma cópia.
- 🧹 **Apagar todos os dados** com um botão, em Seus dados.
- 🪟 **Instalador**, sem pedir administrador. A versão portátil continua.
- ⬆️ **Atualização dentro do app**, que nunca interrompe o que você está fazendo.
- 🐧 **Linux** e 🍎 **Mac**.

## 🛠️ Melhorias

- 🌍 Os exemplos de prompts e perfis vêm no idioma do app: português do Brasil e de Portugal, inglês ou espanhol.
- 🗣️ O PicsArt acompanha o idioma do app também com a conta logada.
- 🐌 Com a internet lenta, a foto aberta não perde mais o botão de salvar o prompt nem o arrastar.

## ⬇️ Downloads

| Sistema | Arquivo | Como abrir |
|---|---|---|
| 🪟 **Windows 11 · instalador** | `Multi-PicsArt-1.1.0-Windows-Setup.exe` | Abra e siga as telas |
| 🪟 **Windows 11 · portátil** | `Multi-PicsArt-1.1.0-Windows-Portable.zip` | Extraia numa pasta fora da nuvem e abra `Multi PicsArt.exe` |
| 🐧 **Linux (x86_64)** | `Multi-PicsArt-1.1.0-Linux.AppImage` | `chmod +x Multi-PicsArt-1.1.0-Linux.AppImage` e abra |
| 🍎 **Mac** | `Multi-PicsArt-1.1.0-macOS-AppleSilicon.dmg` ou `-Intel.dmg` | O GitHub anexa estes arquivos sozinho, alguns minutos depois da publicação. Ainda sem teste em um Mac de verdade |
| 📱 **Android 10+** | `Multi-PicsArt-1.1.0-Android.apk` | Na [release do Android](https://github.com/giosepeluiz/project-multi-picsart/releases/tag/android-v1.1.0) |

> [!WARNING]
> **O Windows pode mostrar um aviso azul na primeira vez.** O programa não tem assinatura digital paga. Clique em **Mais informações** e **Executar assim mesmo**. No Mac, clique com o botão direito no app e escolha **Abrir**.

## 🔐 Verificação

O `checksums.sha256` tem o SHA-256 de cada arquivo. No Windows:

```powershell
Get-FileHash .\Multi-PicsArt-1.1.0-Windows-Setup.exe
```

No Linux:

```bash
sha256sum --ignore-missing -c checksums.sha256
```

---

O app não coleta nada e não dá créditos grátis: é um navegador turbinado para quem usa o PicsArt, e valem as regras do PicsArt. Projeto independente, sem vínculo com eles.

📜 Tudo o que mudou, desde a 0.1.0: [CHANGELOG](https://github.com/giosepeluiz/project-multi-picsart/blob/main/CHANGELOG.md).
