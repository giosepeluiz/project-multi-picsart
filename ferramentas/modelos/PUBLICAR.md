# Publicar a {versao}

As versões são enviadas à mão, por quem mantém o projeto. Nada aqui usa o GitHub Actions.

1. Envie os commits e as tags que faltarem, na pasta do projeto:

   ```powershell
   git push origin main --tags
   ```

2. Se o repositório ainda estiver privado, torne-o público em **Settings > General > Danger Zone > Change visibility**. Sem isso, só você consegue baixar os arquivos.
3. No GitHub: **Releases > Draft a new release**. Escolha a tag `v{versao}`, cole o título e o texto de `releases/v{versao}/NOTAS.md` e arraste os outros arquivos dessa pasta, menos este e o `NOTAS.md`.
4. Marque **Set as a pre-release** enquanto for beta e clique em **Publish release**.
5. Faça o mesmo com a tag `android-v{versao}` e a pasta `releases/android-v{versao}/`. **Desmarque "Set as the latest release"**: a última precisa ser sempre a do PC, senão a atualização do PC não acha os arquivos.

Um pré-lançamento **não** chega pela atualização dentro do app: é para quem baixa na página. Quando quiser que ele chegue a todos, edite a release e desmarque **pre-release**.
