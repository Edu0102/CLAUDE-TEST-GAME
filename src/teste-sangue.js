// Menu provisório para escolher a versão do sangue; sai do jogo junto com as versões descartadas.
import { NEUTRAL } from './config.js';
import { spawn, townsOf } from './sim.js';
import { spots } from './path.js';
import { idx, inside } from './map.js';

const LEVELS = ['Sem sangue', 'Só respingos', 'Respingos e manchas', 'Bem sangrento'];

export function bloodMenu(game, r) {
  const box = document.createElement('section');
  box.id = 'teste';
  box.className = 'plate';
  box.innerHTML = `<b>Teste: sangue</b>${LEVELS.map((name, i) => `<button data-blood="${i}">${name}</button>`).join('')}<button data-fight>Criar batalha aqui</button>`;
  document.getElementById('side').before(box); // propostas e painéis abrem por cima
  const choose = (n) => {
    r.setBlood(n);
    localStorage.setItem('sangue', n);
    for (const b of box.querySelectorAll('[data-blood]')) { b.classList.toggle('on', +b.dataset.blood === n); b.setAttribute('aria-pressed', +b.dataset.blood === n); }
  };
  choose(+(localStorage.getItem('sangue') ?? 2));
  box.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.blood) choose(+b.dataset.blood);
    else fight(game, r);
    b.blur();
  };
}

// 10 tropas suas contra 10 aldeões livres no centro da tela (no mar, vai para a sua capital)
function fight(game, r) {
  const { w } = game, home = townsOf(w, 0)[0];
  if (!home || game.over) return;
  let x = ((r.view.x + r.view.w / 2) / 16) | 0, y = ((r.view.y + r.view.h / 2) / 16) | 0;
  if (!inside(x, y) || w.map.region[idx(x, y)] <= 0) { x = home.tx; y = home.ty + 5; r.center(x, y); }
  const region = w.map.region[idx(x, y)] > 0 ? w.map.region[idx(x, y)] : home.region;
  [[0, -3], [NEUTRAL, 3]].forEach(([owner, dx]) => spots(w.map, region, x + dx, y, 10).forEach(([a, b], i) => spawn(w, ['axe', 'spear', 'bow'][i % 3], owner, a + 0.5, b + 0.5)));
}
