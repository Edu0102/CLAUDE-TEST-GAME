// Só para testar as novas vantagens antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { UNITS } from './config.js';
import { spawn, townsOf, orderMove } from './sim.js';
import { spots } from './path.js';

export function testar(game, actions, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;right:8px;display:grid;gap:6px;z-index:1';
  for (const mine of ['axe', 'bow', 'spear']) {
    const prey = UNITS[mine].beats, b = document.createElement('button');
    b.textContent = `${UNITS[mine].plural} x ${UNITS[prey].plural}`;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      const { w } = game, home = townsOf(w, 0)[0];
      for (const r of [w.rel[0][1], w.rel[1][0]]) r.state = 'war';
      // longe da cidade, para as flechas dela não decidirem a luta, no lado da ilha com mais espaço
      const at = (n, [dx, dy]) => spots(w.map, home.region, Math.round(home.tx + dx * n), Math.round(home.ty + dy * n), 8);
      const off = (d) => [9, 15].reduce((s, n) => s + Math.hypot(at(n, d)[0][0] - home.tx - d[0] * n, at(n, d)[0][1] - home.ty - d[1] * n), 0);
      const side = [[0, 1], [0, -1], [1, 0], [-1, 0], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].sort((a, b) => off(a) - off(b))[0];
      const crew = (k, o, n) => at(n, side).map(([x, y]) => Object.assign(spawn(w, k, o, x + 0.5, y + 0.5), { px: x + 0.5, py: y + 0.5 }));
      const men = crew(mine, 0, 9), foes = crew(prey, 1, 15);
      orderMove(w, men, foes[0].x, foes[0].y, { attack: true });
      orderMove(w, foes, men[0].x, men[0].y, { attack: true });
      actions.select(men);
      actions.look((men[0].x + foes[0].x) / 2, (men[0].y + foes[0].y) / 2);
    };
    bar.append(b);
  }
  document.body.append(bar);
}
