// Só para testar o equilíbrio antes de aprovar: apagar este arquivo e as duas linhas dele em main.js antes de juntar na main
import { UNITS, GRASS, W, H } from './config.js';
import { idx } from './map.js';
import { spawn, townsOf, orderMove } from './sim.js';

const SILVER = 600;
// campo mais aberto da ilha do jogador, fora do alcance das cidades e torres
function meadow(w) {
  const [home] = townsOf(w, 0);
  let best = null, top = -Infinity;
  for (let y = 4; y < H - 4; y++) for (let x = 9; x < W - 9; x++) {
    if (w.map.region[idx(x, y)] !== home.region || [...w.towns, ...w.towers].some((t) => Math.hypot(t.x - x, t.y - y) < 10)) continue;
    let free = 0;
    for (let j = -3; j <= 3; j++) for (let i = -8; i <= 8; i++) if (w.map.tiles[idx(x + i, y + j)] === GRASS && w.map.region[idx(x + i, y + j)] === home.region) free++;
    const score = free - Math.hypot(home.x - x, home.y - y) * 0.2;
    if (score > top) { top = score; best = [x, y]; }
  }
  return best;
}

export function testar(game, actions, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:6px;z-index:5';
  const add = (text, foes) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      const w = game.w, at = meadow(w), rival = w.clans.findIndex((c, o) => o && c.alive);
      if (!at || rival < 0) return hud.say('Sem campo livre para a batalha');
      for (const [a, c] of [[0, rival], [rival, 0]]) Object.assign(w.rel[a][c], { state: 'war', since: w.time, warAt: null, ally: false });
      const [x, y] = at;
      const army = (o, mix, side) => {
        const men = Object.entries(mix).flatMap(([type, share]) => Array.from({ length: Math.round((SILVER * share) / UNITS[type].cost) }, () => type)).map((type, i) => {
          let px = x + side * (4 + (i % 3)), py = y - 2 + ((i / 3) | 0);
          if (w.map.region[idx(px, py)] !== w.map.region[idx(x, y)]) [px, py] = [x + side, y];
          return spawn(w, type, o, px + 0.5, py + 0.5);
        });
        orderMove(w, men, x, y, true);
        return men;
      };
      const mine = army(0, { shield: 0.3, dane: 0.7 }, -1);
      army(rival, foes, 1);
      actions.select(mine);
      actions.look(x, y);
    };
    bar.append(b);
  };
  add('Dupla × Machado e Lança', { axe: 0.5, spear: 0.5 });
  add('Dupla × Escudo e Lança', { shield: 0.3, spear: 0.7 });
  add('Dupla × Arco e Machado', { bow: 0.5, axe: 0.5 });
  document.body.append(bar);
}
