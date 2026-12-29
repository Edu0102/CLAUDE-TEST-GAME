// Só para testar o pânico antes de aprovar: apagar este arquivo e as duas linhas dele em main.js antes de juntar na main
import { spawn, townsOf } from './sim.js';
import { spots } from './path.js';
import { PANIC } from './panic.js';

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
  // quatro tropas já aquecidas ao lado da sua cidade, que arde por 20 segundos sem ninguém conseguir apagar
  const scene = (rank) => (w) => {
    const [t] = townsOf(w, 0), until = w.time + 20;
    const men = spots(w.map, t.region, t.tx, t.ty + 3, 4).map(([x, y]) => Object.assign(spawn(w, 'axe', 0, x + 0.5, y + 0.5), { rank, heat: PANIC.hold }));
    const keep = setInterval(() => {
      if (w !== game.w || w.time > until || t.owner !== 0) return clearInterval(keep);
      if (w.weather.type !== 'rain') Object.assign(t, { fire: 20, arson: -1 });
    }, 50);
    actions.select(men);
    actions.look(t.x, t.y + 3);
  };
  add('Pânico: recrutas', scene(0));
  add('Pânico: veteranos', scene(2));
  for (const [text, type] of [['Chuva', 'rain'], ['Tempo limpo', 'clear']]) add(text, (w) => {
    w.weather = { type, until: w.time + 60 };
    w.events.push({ type: 'weather', now: type });
  });
  document.body.append(bar);
}
