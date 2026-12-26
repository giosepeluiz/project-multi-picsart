# Publicar a {versao}

Nada foi enviado ainda. Estes são os passos.

1. Confira os commits e as tags, na pasta do projeto:

   ```powershell
   git log --oneline -5
   git tag
   ```

2. Se o repositório ainda não existe, crie `project-multi-picsart` no GitHub, público e vazio. Na descrição, use: *Complemento gratuito para o PicsArt AI Playground: várias contas, prompts e a imagem original. Requer conta PicsArt.* Depois ligue a pasta a ele:

   ```powershell
   git remote add origin https://github.com/giosepeluiz/project-multi-picsart.git
   ```

3. Envie:

   ```powershell
   git push -u origin main --tags
   ```

4. No GitHub: **Releases > Draft a new release**. Escolha a tag `v{versao}`, cole o título e o texto de `releases/v{versao}/NOTAS.md` e arraste os outros arquivos dessa pasta, menos este e o `NOTAS.md`.
5. Marque **Set as a pre-release** enquanto for beta e clique em **Publish release**.
6. Faça o mesmo com a tag `android-v{versao}` e a pasta `releases/android-v{versao}/`. **Desmarque "Set as the latest release"**: a última precisa ser sempre a do PC, senão a atualização do PC não acha os arquivos.
7. Espere uns 20 minutos e confira se o GitHub anexou os dois arquivos do Mac à release do PC (aba **Actions**).

Um pré-lançamento **não** chega pela atualização dentro do app: é para quem baixa na página. Quando quiser que ele chegue a todos, edite a release e desmarque **pre-release**.
