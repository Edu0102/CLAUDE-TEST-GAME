// Só para testar a pilhagem antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { spawn, townsOf, orderMove } from './sim.js';
import { orderRaid, flee, PLUNDER } from './plunder.js';
import { spots } from './path.js';
import { W } from './config.js';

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
      const w = game.w, home = townsOf(w, 0)[0], off = (t) => Math.hypot(t.x - home.x, t.y - home.y);
      const foe = w.towns.filter((t) => t.owner > 0 && t.region !== home.region).sort((a, b) => off(b) - off(a))[0];
      for (const [x, y] of [[0, foe.owner], [foe.owner, 0]]) Object.assign(w.rel[x][y], { state: 'war', since: w.time, warAt: null, ally: false });
      for (const t of [home, foe]) t.level = Math.max(t.level, 2); // cidade com casas
      for (const o of [0, foe.owner]) w.clans[o].silver = Math.max(w.clans[o].silver, 900);
      run(w, home, foe);
    };
    bar.append(b);
  };
  const band = (w, o, t) => spots(w.map, t.region, t.dock.lx, t.dock.ly, 10).map(([x, y], i) => spawn(w, ['axe', 'axe', 'spear', 'bow'][i % 4], o, x + 0.5, y + 0.5));
  const ship = (w, o, t) => spawn(w, 'ship', o, t.dock.wx + 0.5, t.dock.wy + 0.5);
  add('Bando para pilhar', (w, home, foe) => {
    const crew = band(w, 0, foe);
    ship(w, 0, foe);
    actions.select(crew);
    actions.look(foe.x, foe.y);
  });
  add('Ser pilhado', (w, home, foe) => {
    const crew = band(w, foe.owner, home);
    ship(w, foe.owner, home);
    orderRaid(w, crew, home);
    actions.select([ship(w, 0, home), ship(w, 0, home)]);
    actions.look(home.x, home.y);
  });
  add('Perseguir ladrão', (w, home, foe) => {
    // o ladrão já está no mar, a caminho de casa
    const far = (x, y) => Math.hypot(x - home.dock.wx, y - home.dock.wy), out = (x, y) => Math.hypot(x - foe.x, y - foe.y);
    const [x, y] = w.map.region.reduce((a, r, i) => { const p = [i % W, (i / W) | 0]; return r === 0 && far(...p) > 9 && far(...p) < 12 && (!a || out(...p) < out(...a)) ? p : a; }, null);
    const thief = Object.assign(spawn(w, 'ship', foe.owner, x + 0.5, y + 0.5), { loot: PLUNDER.hold, robbed: 0 });
    flee(w, thief);
    actions.select([0, 1, 2].map(() => ship(w, 0, home)));
    orderMove(w, game.sel, home.dock.wx, home.dock.wy);
    actions.look((home.dock.wx + x) / 2, (home.dock.wy + y) / 2);
  });
  document.body.append(bar);
}
