# Histórico de versões

## 1.2.0 (2026-12-28)

### Novo
- **Câmera e galeria como referência (Android):** um botão na barra tira uma foto, grava um vídeo ou abre a galeria, e o arquivo entra direto no campo do PicsArt. A câmera tem zoom, flash, lanterna, temporizador, foco no toque, luz, grade, formato e troca de câmera, e o botão de volume dispara. O vídeo aparece quando o modelo aceita, com o limite de segundos dele. Se há mais de um lugar, como início e referência, você escolhe.

### Mudou
- **Excluir é de segurar, no PC e no Android:** os botões de excluir, remover, apagar, limpar o histórico e desconectar se enchem enquanto são segurados, e soltar antes cancela. Pelo teclado, segure Enter ou Espaço no PC. Com leitor de tela, ou no teclado do Android, acione duas vezes.
- Excluir uma etiqueta e limpar o histórico não abrem mais uma segunda pergunta. Remover a conta e apagar todos os dados continuam mostrando o que se perde.

## 1.1.0 (2026-12-27)

### Novo
- **Copiar e baixar reduzido:** 10%, 25% ou 50% menor, ou outro tamanho escolhido num controle, sempre com a medida final à vista. No PC fica na seta do Copiar original, no menu Download e no botão direito. No Android, na foto aberta. A redução parte do original e só acontece depois do clique.
- **Tudo vale também para vídeo:** perfis, prompts, última configuração e histórico guardam o modelo, a resolução, a proporção, a duração e o áudio do modo Vídeo. A fileira de perfis mostra só os do modo aberto, e usar um perfil do outro modo troca o site junto. Com um vídeo aberto não há Copiar: o destaque é o Download, que traz o arquivo original.
- **98 blocos de prompt, com exemplo:** aos de estilo, luz e câmera juntam-se movimento para vídeo (órbita, travelling, drone, dolly zoom, câmera lenta), equipamento (Canon, Sony, Nikon, Fujifilm, Leica, Hasselblad, ARRI, RED, DJI), filme e cor, época (dos anos 1920 aos 2000, máfia, VHS, TV antiga, cyberpunk) e preto e branco. Dá para buscar pelo nome, pelo grupo ou pelo texto. A lupa no canto, ou segurar o dedo no celular, abre a foto grande com o texto inteiro. Dois ícones ao lado da busca alternam entre miniaturas e só os nomes. Os de movimento têm um minivídeo, que fica parado se o sistema pede menos animação.
- **Escolher vários blocos:** os textos se juntam sem repetir frase, e um contador mostra quantos estão em uso. Um clique nele abre a lista, para tirar um ou todos. Dois do mesmo tipo, como manhã e fim de tarde, dão um alerta com um botão para ficar só com um.
- **Salvar o prompt com ou sem as configurações:** ao salvar, "Guardar o modelo e as configurações" vem ligado. Desligado, fica só o texto.

### Mudou
- O texto dos blocos de exemplo ficou bem mais detalhado e agora é em inglês em todos os idiomas, como os modelos de imagem entendem melhor. O nome segue no seu idioma. Um bloco pode ter até 600 letras, o dobro de antes.
- Salvar um prompt novo ou do histórico também oferece o modelo e as opções usadas, como já acontecia ao salvar pela foto.
- Cada item da barra das Configurações ganhou um ícone.
- Os botões do painel ganharam ícones. Criar e editar etiquetas virou "+" e lápis, ao lado delas.

### Corrigido
- Com um vídeo aberto, o atalho de copiar podia levar outra foto da grade.
- Android: numa das telas de foto do PicsArt, o Voltar abria o menu dos três pontos em vez de fechar a foto, e o Download não levava o original.
- Com um menu do PicsArt aberto, os botões do app abriam por cima dele. Agora o menu se fecha.

## 1.0.0 (2026-12-26)

### Novo
- **Multi PicsArt para Android:** o PicsArt no formato de celular, com até 5 contas, perfis, prompts, blocos, fotos e histórico em telas feitas para o toque. As diferenças para o PC estão em [`android/README.md`](android/README.md).
- **Sincronizar PC e celular:** com os dois na mesma rede, contas, perfis, prompts, blocos, histórico, etiquetas e preferências ficam iguais. O PC mostra um QR code, o celular lê, e pronto. Um ícone mostra quando está sincronizando, um aviso conta o que mudou, e um interruptor nas Configurações desliga tudo. O login do PicsArt não é copiado.
- **Exportar e importar tudo:** um arquivo só leva todas as contas, com histórico, etiquetas, blocos e preferências, para outro PC ou para o celular. Ao importar, você vê o que há no arquivo antes de confirmar.
- **Apagar todos os dados:** em Configurações, Seus dados. O app volta a ser como no primeiro uso.
- **Instalador para Windows:** não pede administrador, cria os atalhos que você escolher e desinstala pelo Windows.
- **Atualização dentro do app:** procura versão nova ao abrir, baixa e aplica quando você fecha. Dá para desligar e só receber o aviso.
- **Linux e Mac:** tudo menos o Affinity no Linux. No Mac, por enquanto, só compilando o código.

### Mudou
- Os exemplos de perfis, prompts e blocos aparecem no idioma do app. Os que você já mudou ficam como estão.
- O idioma do PicsArt acompanha o do app também com a conta logada.
- A barra das Configurações ganhou Sincronização e Atualizações.

### Corrigido
- Trocar o idioma enquanto o PicsArt ainda abria podia deixar o site no idioma antigo até fechar a conta.
- Com a internet lenta, a foto às vezes abria sem o botão de salvar o prompt e sem poder ser arrastada.

## 0.7.0 (2026-12-26)

### Novo
- **Variáveis nos prompts:** `DOOR_NUMBER: [false]` e `[DOOR_NUMBER: false]` viram um campo com o nome da variável, e a linha inteira vai para o prompt. Valores como true e false, ou opções separadas por `|`, aparecem como botões. Títulos com `#` separam os campos em grupos.
- **Várias variáveis de uma vez:** selecione as linhas e clique em Transformar em campo.
- **Explicação dos campos:** um "i" ao lado de Transformar em campo, com exemplos do que se escreve e do que sai no prompt.
- **Painel lateral com largura ajustável:** arraste a borda esquerda. Clique duplo volta ao automático.
- **PicsArt no idioma do app:** trocar o idioma nas configurações troca também o do site. Se houver texto ou geração em andamento, a troca espera a próxima recarga.

### Mudou
- O painel lateral e a caixa de geração crescem junto com a janela, e a caixa mostra mais linhas do prompt.
- A frase embaixo do campo Texto saiu: a explicação agora está no "i".
- O Sobre explica o que fica no PC, que o app não dá créditos nem burla o PicsArt, e que valem as regras do site.

### Corrigido
- Três variáveis com o mesmo valor apareciam como um campo só, sem nome.
- O nome comprido de um perfil passava da borda do botão. Agora termina em "…", com o nome completo na dica.

## 0.6.0 (2026-12-25)

### Novo
- **Blocos de prompt:** estilo, luz e câmera em botões que entram e saem do fim do texto com um clique. Dá para criar, mudar e excluir, e eles vão junto na exportação.
- **Créditos por conta:** o saldo que o site mostra aparece ao lado do nome da conta, com a data de renovação na dica. Nas outras contas vale o último saldo visto.
- **Modo foco:** um botão na barra ou `Ctrl+Shift+F` esconde o menu lateral e o agente do site, e sobra mais espaço para as fotos.
- **Etiquetas nas fotos:** pelo botão direito, marque Aprovada, Refazer ou crie as suas. A foto ganha uma faixa de cor na grade e entra na aba Fotos do painel, com filtro. O PicsArt não vê as etiquetas.
- **Últimas 10 cópias:** na aba Fotos, um clique copia de novo sem buscar no site. Ficam só na memória e somem ao fechar o app.

### Mudou
- O painel lateral tem cinco abas, com ícone e nome: Prompts, Blocos, Perfis, Fotos e Histórico.
- Remover uma conta avisa que o histórico e as etiquetas dela também saem do PC.

## 0.5.0 (2026-12-25)

### Novo
- **Seleção do Affinity como referência:** com algo selecionado no Affinity, um botão na barra põe a seleção no campo de geração. Gerar continua sendo com você.
- **Sinal na aba da conta:** um anel enquanto a geração anda e um ✓ quando ela termina com a conta fora da tela. Voltar à conta apaga o sinal.
- **Comparar duas fotos:** lado a lado, com o zoom e a posição andando juntos. Pelo botão direito ou pelo menu Use photo.
- **Ver em 100%:** abre o original com os pixels reais, não a prévia. A roda do mouse aproxima até 800%.

### Mudou
- O aviso de troca de conta mostra só o nome, sem a foto.
- Uma conta com geração em andamento não é fechada para poupar memória.

### Corrigido
- O nome da conta aparecia girado no aviso de troca.
- Abrir outra cópia do app não interrompe mais uma imagem que está entrando no Affinity.

## 0.4.0 (2026-12-25)

### Novo
- **Aplicar no Affinity:** com uma forma selecionada no Affinity, a foto entra dentro dela em tamanho original, recortada e no ângulo da forma. Um `Ctrl+Z` no Affinity desfaz tudo. Se a forma já tem uma imagem posta pelo app, o botão vira **Alterar na forma** e troca a imagem.
- **Editor antes de aplicar:** preencher, caber ou esticar; mover, redimensionar pelos cantos, girar, espelhar, recortar com proporção livre ou fixa, zoom, desfazer e refazer. A prévia mostra o que será cortado e a resolução final.
- **Salvar prompt e modelo pela foto:** um botão ao lado do Copy prompt guarda o texto, o modelo de IA e as opções daquela imagem.
- **Campos para completar:** no prompt salvo, selecione um trecho e clique em Transformar em campo. Ao usar, o app pede só o que muda, já com o texto inicial.

### Mudou
- O carregamento com as estrelas aparece sempre que algo está chegando: conta abrindo, página recarregando, botões da foto e imagem original.
- O menu Use photo tem um fundo só.

### Observação
- O Affinity só lê imagens da Área de Trabalho. Um arquivo temporário aparece ali por instantes e é apagado em seguida.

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
