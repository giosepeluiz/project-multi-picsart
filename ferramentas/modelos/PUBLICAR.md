# Publicar a {versao}

As versões são enviadas à mão, por quem mantém o projeto. Nada aqui usa o GitHub Actions.

1. Envie os commits e as tags que faltarem, na pasta do projeto:

   ```powershell
   git push origin main --tags
   ```

2. Se o repositório ainda estiver privado, torne-o público em **Settings > General > Danger Zone > Change visibility**. Sem isso, só você consegue baixar os arquivos.
3. No GitHub: **Releases > Draft a new release**. Escolha a tag `v{versao}`, cole o título e o texto de `releases/v{versao}/NOTAS.md` e arraste os outros arquivos dessa pasta, menos este e o `NOTAS.md`.
4. Em **Release label**, escolha **Latest**. Se só aparecerem **None** e **Pre-release**, deixe **None**. Clique em **Publish release**.
5. Faça o mesmo com a tag `android-v{versao}` e a pasta `releases/android-v{versao}/`, com **None** em **Release label**.
6. Na página de releases, confira se o selo **Latest** está na versão do PC. O GitHub pode passá-lo para a última publicada, e aí o app do PC não acha a atualização. Se ele estiver na do Android, edite a `v{versao}`, escolha **Latest** e clique em **Update release**.

Para uma versão de teste, escolha **Pre-release** nas duas. Ela **não** chega pela atualização dentro do app: é para quem baixa na página. Quando quiser que chegue a todos, edite a release do PC e escolha **Latest**.
