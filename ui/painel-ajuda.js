// Explicação dos campos dos prompts, aberta pelo "i" ao lado de "Transformar em campo".
import { el } from './comum.js';

const PARTES = ['Variavel', 'Opcoes', 'Frase', 'Sugestao', 'Grupo', 'Varias'];
/** Texto de exemplo com o que está entre colchetes em destaque, colchetes incluídos. */
const exemplo = (texto, classe) => el('pre', { className: classe }, ...texto.split(/(\[[^\]]*\])/).map((p, i) => (i % 2 ? el('mark', {}, p) : p)));

export const ajudaCampos = (t) => el('section', { id: 'ajuda-campos', className: 'ajuda', hidden: true, ariaLabel: t('ajuda') },
  el('p', {}, t('ajudaInicio')),
  el('div', { className: 'ajudas' }, ...PARTES.map((p) => el('article', {},
    el('h3', {}, t(`ajuda${p}`)),
    exemplo(t(`ajuda${p}Ex`), 'exemplo'),
    ...(t(`ajuda${p}Sai`) ? [el('small', {}, t('ajudaVira')), exemplo(t(`ajuda${p}Sai`), 'exemplo sai')] : []),
    el('p', {}, t(`ajuda${p}Texto`))))),
  el('h3', {}, t('ajudaSaber')),
  el('ul', {}, ...['A', 'B', 'C'].map((x) => el('li', {}, t(`ajudaSaber${x}`)))));
