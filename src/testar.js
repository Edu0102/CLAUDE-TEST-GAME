// Só para testar o fogo novo (Doom fire) antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { spawn } from './sim.js';
import { towersOf, TOWERS } from './towers.js';
import { spots } from './path.js';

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
      run(game.w);
    };
    bar.append(b);
  };
  add('Testar fogo', (w) => {
    const t = w.towns.find((o) => o.owner > 0);
    for (const [a, b] of [[0, t.owner], [t.owner, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: w.time, warAt: null, ally: false });
    for (const o of towersOf(w, t)) if (!o.hp) Object.assign(o, { altar: false, level: 1, hp: TOWERS[0].hp, work: 0 });
    w.clans[0].stock.timber += 200;
    // muita vida, para dar tempo de ver a cidade queimar
    const bows = spots(w.map, t.region, t.tx, t.ty + 5, 6).map(([x, y]) => Object.assign(spawn(w, 'bow', 0, x + 0.5, y + 0.5), { hp: 1000, maxHp: 1000, torch: true }));
    for (const u of bows) u.order = { type: 'attack', target: t };
    actions.select(bows);
    actions.look(t.x, t.y);
  });
  for (const [text, type] of [['Ventania', 'wind'], ['Chuva', 'rain'], ['Tempo limpo', 'clear']]) add(text, (w) => {
    w.weather = { type, until: w.time + 60 };
    w.events.push({ type: 'weather', now: type });
  });
  document.body.append(bar);
}
