// Só para testar a pausa congelada antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { spawn, townsOf } from './sim.js';
import { spots } from './path.js';

export function testar(game, actions, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;right:8px;display:grid;gap:6px;z-index:1';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      const home = townsOf(game.w, 0)[0];
      const put = (k, o, x, y) => Object.assign(spawn(game.w, k, o, x, y), { px: x, py: y });
      const crew = (types, o, dy) => spots(game.w.map, home.region, home.tx, home.ty + dy, types.length).map(([x, y], i) => put(types[i], o, x + 0.5, y + 0.5));
      run(home, crew, put);
    };
    bar.append(b);
  };
  add('Emboscada', (home, crew) => {
    for (const r of [game.w.rel[0][1], game.w.rel[1][0]]) r.state = 'war';
    const men = crew(['axe', 'axe', 'spear', 'spear', 'bow', 'bow', 'bow', 'axe'], 0, 4);
    crew(['axe', 'spear', 'spear', 'bow', 'axe', 'bow'], 1, 10);
    actions.select(men);
    actions.look(home.x, home.y + 5);
    actions.freeze(true);
  });
  add('Drakkar e tropas', (home, crew, put) => {
    put('ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
    actions.select(crew(['axe', 'axe', 'spear', 'bow'], 0, 4));
    actions.look(home.x, home.y);
  });
  document.body.append(bar);
}
