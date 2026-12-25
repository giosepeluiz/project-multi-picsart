# Histórico de versões

## 0.3.0 (2026-12-25)

### Novo
- **Seis formatos no Download:** Original, PNG, JPEG (Baixa, Média ou Alta), WebP, PDF e JPEG XL, sempre a partir do original. A seta do botão mostra todos, e o último usado fica marcado.
- **JPEG XL reversível:** um JPG fica menor e dá para recuperar o arquivo original byte a byte.
- **PDF** de uma página, a 300 dpi, com o JPG intacto dentro.
- Em Configurações, Downloads: o formato do botão Download.
- **Contas paradas:** depois de 30 minutos fora da tela, a página é fechada e devolve memória. O login fica guardado. Dá para mudar o tempo, desligar ou usar o botão Liberar.
- Contas com texto digitado, imagem anexada ou geração recente não são fechadas sozinhas.

### Observação
- JPEG e PDF não têm transparência: ela vira fundo branco, com aviso.

## 0.2.1 (2026-12-25)

### Mudou
- **Painel da foto:** Copiar original fica junto dos botões do site, em destaque. Os outros ficam em cinza, e o Animate foi para o menu Use photo.
- **Um Download só:** o botão baixa o original, e a seta mostra o original e os formatos do site.
- Em janelas baixas, título, data, prompt e tamanho vão para uma faixa embaixo da foto. Com altura de sobra, ficam na coluna do site.
- Publicidade do PicsArt escondida: faixa do topo, janela de oferta e convite de notificações. O aviso de cookies continua.
- Tela de carregamento enquanto o site e a última configuração ficam prontos.

### Corrigido
- O menu de formatos do Download aparecia cortado na esquerda.

## 0.2.0 (2026-12-25)

### Novo
- **Perfis de geração** acima do campo de prompt: um clique, ou `Alt+1` a `Alt+9`, aplica modelo, resolução, proporção, pensamento e o resto. O app confere cada opção e avisa o que o site não aceitou.
- **Prompts salvos**, com perfil ligado, categoria, favorito e campos `[assim]` que lembram os 10 últimos valores. `Ctrl+↑` abre a lista.
- **Última configuração** de cada conta, com o texto do campo, reposta ao abrir e ao recarregar. Ou sempre começar em um perfil.
- **Histórico** local do que você gerou, com busca e sem as imagens.
- Copiar perfis e prompts entre contas, exportar e importar em um arquivo.
- Ao remover uma conta, dá para levar os perfis e prompts para outra.

### Mudou
- O botão Copiar original saiu da barra: fica só na imagem, no botão direito e em `Ctrl+Shift+C`.

## 0.1.0 (2026-12-25)

### Novo
- AI Playground do PicsArt em uma janela própria. Abre com uma conta, e o **+** acrescenta uma por vez, até 5.
- Cada conta tem a própria sessão, cor, nome e foto. Troca por clique ou `Ctrl+1` a `Ctrl+5`.
- **Copiar original**: PNG e bitmap com transparência, fora do histórico do Windows.
- **Baixar original**: os mesmos bytes do servidor, onde você escolher.
- **Arrastar** a imagem original para outro programa.
- Apelido e remoção de contas, tema, tamanho do texto, quatro idiomas, privacidade e Sobre.
