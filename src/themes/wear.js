// Veste a interface com um tema: as peles pequenas viram variáveis de CSS, e cada painel grande é
// desenhado do tamanho exato, para trança, runas e bordado fecharem nos cantos. Sem tema, vale o style.css
import { uri } from './paint.js';
import { logoSprite, tintRails } from '../sprites.js';

const PANELS = { card: '#card', config: '#config', dict: '#dict', duel: '#duel', panel: '#panel', sheet: '#sheet', stats: '.stats', clans: '#clans', tools: '.tools', map: '#map', nav: '#nav' };
const KEPT = 24; // tamanhos guardados por painel, para não redesenhar a cada seleção
const drawn = new Map(), panels = new Map();
const skins = document.head.appendChild(document.createElement('style'));
let theme = null, sheet = null, turn = 0;
const doomed = () => +document.body.classList.contains('ragnarok');

function dress(el) {
  const W = el.offsetWidth, H = el.offsetHeight, rag = doomed(), name = panels.get(el);
  if (!theme || !W || !H) return;
  const spec = theme.frames[name] ?? theme.frames.config, w = (W + 1) >> 1, h = (H + 1) >> 1, key = `${w},${h},${rag}`, had = drawn.get(name) ?? drawn.set(name, new Map()).get(name);
  if (!had.has(key)) {
    if (had.size >= KEPT) had.delete(had.keys().next().value);
    had.set(key, uri(theme.frame(w, h, rag, spec)));
  }
  el.style.setProperty('--art', had.get(key));
  // largura ímpar: a sobra da direita e a de baixo ganham 1 px, e o desenho continua inteiro
  const [top, right, bottom, left] = spec.outer;
  el.style.setProperty('--outer', `${top * 2}px ${right * 2 + W % 2}px ${bottom * 2 + H % 2}px ${left * 2}px`);
}
function refresh() {
  const rag = doomed(), logo = document.querySelector('#logo img');
  tintRails(theme?.rails(rag));
  logo.src = theme ? uri(theme.logo(rag)).slice(4, -1) : logoSprite().canvas.toDataURL();
  for (const el of panels.keys()) dress(el);
}

const watch = new ResizeObserver((all) => { for (const { target } of all) dress(target); });
for (const [name, sel] of Object.entries(PANELS)) {
  const el = document.querySelector(sel);
  el.dataset.frame = name;
  panels.set(el, name);
  watch.observe(el, { box: 'border-box' });
}
let was = doomed();
new MutationObserver(() => { if (was !== doomed()) { was = doomed(); refresh(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

// a folha nova só vale depois de carregada, para a tela não piscar sem estilo
const load = (id) => new Promise((ok, no) => {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `src/themes/${id}.css`, media: 'print' });
  link.onload = () => ok(link);
  link.onerror = () => { link.remove(); no(new Error(`tema ${id} não carregou`)); };
  document.head.append(link);
});
export async function wear(id) {
  const mine = ++turn, legacy = id === 'legacy';
  const [next, link] = legacy ? [null, null] : await Promise.all([import(`./${id}.js`).then((m) => m.default), load(id)]);
  if (mine !== turn) return link?.remove(); // outro tema foi escolhido enquanto este carregava
  sheet?.remove();
  sheet = link; theme = next;
  if (link) link.media = 'all';
  drawn.clear();
  skins.textContent = !theme ? '' : [0, 1].map((rag) => `body${rag ? '.ragnarok' : ''}{${Object.entries(theme.skins(rag)).map(([k, p]) => `--${k}:${uri(p)}`).join(';')}}`).join('');
  refresh();
}
