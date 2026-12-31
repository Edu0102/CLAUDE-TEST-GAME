// Idioma do jogo: o escolhido nas Configurações ou, sem escolha, o do aparelho.
// Todo texto que o jogador lê passa por tr, com as duas versões lado a lado. O idioma é fixo até a página recarregar,
// então as tabelas do jogo podem usar tr ao nascer
export const LANGS = { pt: 'Português', en: 'English' };
const KEY = 'idioma';
export const choose = (saved, device) => (Object.hasOwn(LANGS, saved) ? saved : /^pt/i.test(device) ? 'pt' : 'en');
const read = () => { try { return globalThis.localStorage?.getItem(KEY); } catch { return null; } };
export const LANG = choose(read(), globalThis.document ? navigator.language : 'pt'); // fora do navegador, português

export const tr = (pt, en) => (LANG === 'en' ? en : pt);
export const num = (n, digits = 2) => n.toLocaleString(tr('pt-BR', 'en-US'), { maximumFractionDigits: digits });

export function speak(lang) {
  try { localStorage.setItem(KEY, lang); } catch { /* sem armazenamento, fica o do aparelho */ }
  location.reload();
}

// index.html: data-en-title="..." é a versão em inglês do atributo title, e assim por diante
export function translatePage() {
  document.documentElement.lang = tr('pt-BR', 'en');
  if (LANG !== 'en') return;
  for (const el of document.querySelectorAll('*')) for (const { name, value } of [...el.attributes]) if (name.startsWith('data-en-')) el.setAttribute(name.slice(8), value);
}
