# v1.2.0 – Segure para excluir

No PC, excluir ficou mais seguro. No celular, chegou a câmera. O app continua **beta**: se algo sair do lugar, abra uma [issue](https://github.com/giosepeluiz/project-multi-picsart/issues).

> **É um complemento e depende de uma conta PicsArt.** O app não gera imagens sozinho: ele abre o site do PicsArt com a sua conta, e cada geração usa os créditos dela.

## ✨ Novidades

- 🗑️ **Segure para excluir**: os botões vermelhos se enchem enquanto você segura. Soltou antes, nada acontece. Pelo teclado, segure Enter ou Espaço.
- 🏷️ **Menos perguntas**: limpar o histórico e excluir uma etiqueta não abrem mais uma segunda confirmação.
- 📱 **No Android, câmera e galeria como referência**: foto ou vídeo direto no campo do PicsArt. Está na [release do Android](https://github.com/giosepeluiz/project-multi-picsart/releases/tag/android-v1.2.0).

Já usa a 1.1.0? O app avisa e atualiza sozinho ao fechar, se a atualização automática estiver ligada.

## ⬇️ Downloads

| Sistema | Arquivo | Como abrir |
|---|---|---|
| 🪟 **Windows 11 · instalador** | `Multi-PicsArt-1.2.0-Windows-Setup.exe` | Abra e siga as telas |
| 🪟 **Windows 11 · portátil** | `Multi-PicsArt-1.2.0-Windows-Portable.zip` | Extraia numa pasta fora da nuvem e abra `Multi PicsArt.exe` |
| 🐧 **Linux (x86_64)** | `Multi-PicsArt-1.2.0-Linux.AppImage` | `chmod +x Multi-PicsArt-1.2.0-Linux.AppImage` e abra |
| 🍎 **Mac** | Sem arquivo pronto | Dá para [compilar no próprio Mac](https://github.com/giosepeluiz/project-multi-picsart/blob/main/CONTRIBUTING.md). Ainda sem teste em um Mac de verdade |
| 📱 **Android 10+** | `Multi-PicsArt-1.2.0-Android.apk` | Na [release do Android](https://github.com/giosepeluiz/project-multi-picsart/releases/tag/android-v1.2.0) |

> [!WARNING]
> **O Windows pode mostrar um aviso azul na primeira vez.** O programa não tem assinatura digital paga. Clique em **Mais informações** e **Executar assim mesmo**.

## 🔐 Verificação

O `checksums.sha256` tem o SHA-256 de cada arquivo. No Windows:

```powershell
Get-FileHash .\Multi-PicsArt-1.2.0-Windows-Setup.exe
```

No Linux:

```bash
sha256sum --ignore-missing -c checksums.sha256
```

---

O app não coleta nada e não dá créditos grátis: é um navegador turbinado para quem usa o PicsArt, e valem as regras do PicsArt. Projeto independente, sem vínculo com eles.

📜 Tudo o que mudou, desde a 0.1.0: [CHANGELOG](https://github.com/giosepeluiz/project-multi-picsart/blob/main/CHANGELOG.md).
