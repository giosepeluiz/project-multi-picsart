// Transforma as notas de uma versão nas novidades que o app mostra na tela de atualização, que é texto simples.
// Ficam só os itens antes da tabela de downloads; dos links, só o nome.
export const novidades = (md) => md.replace(/\r\n/g, '\n').split('## ⬇️')[0].split('\n').filter((l) => l.startsWith('- '))
  .map((l) => l.replace(/^- /, '• ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '')).join('\n');
