// Só para testar as tropas grandes e o Casco longo antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { spawn, townsOf, popCap, popUsed, orderMove } from './sim.js';

export function testar(game, actions, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:5';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      run(game.w, townsOf(game.w, 0)[0]);
    };
    bar.append(b);
  };
  const free = (w) => Object.assign(w.clans[0].tech, { longaxes: 1, shields: 1, longbows: 1 });
  add('Liberar tropas grandes e prata', (w, home) => { free(w); w.clans[0].silver += 2000; actions.select([home]); });
  add('Drakkar e 6 tropas grandes', (w, home) => {
    const ship = spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
    const men = ['shield', 'shield', 'dane', 'dane', 'skadi', 'skadi'].map((k, i) => spawn(w, k, 0, home.tx + (i % 3) - 1, home.ty + 3 + (i > 2 ? 1 : 0)));
    actions.select(men);
    actions.look(ship.x, ship.y);
  });
  add('Liberar Casco longo e madeira', (w, home) => {
    w.clans[0].tech.hull = 3;
    w.clans[0].stock.timber += 30;
    const ship = w.units.find((u) => u.owner === 0 && u.type === 'ship') ?? spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
    actions.select([ship]);
    actions.look(ship.x, ship.y);
  });
  add('Drakkar longe do porto', (w, home) => {
    const ship = w.units.find((u) => u.owner === 0 && u.type === 'ship');
    if (!ship) return hud.say('Crie um drakkar antes');
    const { wx, wy, lx, ly } = home.dock;
    orderMove(w, [ship], wx + (wx - lx) * 11, wy + (wy - ly) * 11);
    actions.select([ship]);
  });
  add('Deixar só 1 espaço', (w, home) => {
    free(w);
    while (popUsed(w, 0) < popCap(w, 0) - 1) spawn(w, 'axe', 0, home.tx + (Math.random() * 6 - 3), home.ty + 4);
    actions.select([home]);
  });
  document.body.append(bar);
}
