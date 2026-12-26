# Segurança

Achou uma falha? Escreva para contato@arqueirover.de, sem abrir uma issue pública. Diga a versão e os passos.

O que o app faz para se proteger:
- O site só alcança uma lista curta de comandos sobre a imagem aberta. Configurações, contas e janela ficam fora dela.
- Imagens só são aceitas de `https://*.picsart.com`, com tamanho, tipo real e dimensões conferidos.
- A sincronização vem desligada, só funciona na rede local e usa conexão cifrada com o aparelho que você conectou.
- As versões novas são conferidas antes de instalar: por assinatura no PC, e por SHA-256 e assinatura do Android no celular.
- As sessões ficam na pasta do usuário. Se a pasta portátil estiver no Google Drive, OneDrive ou Dropbox, o app usa a pasta do usuário.
