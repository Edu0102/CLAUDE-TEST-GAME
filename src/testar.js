// Só para testar os sprites novos antes de aprovar: apagar este arquivo, a chamada em main.js e a opção B em sprites.js antes de juntar na main
import { spawn, townsOf } from './sim.js';
import { towersOf } from './towers.js';
import { PLUNDER } from './plunder.js';
import { clearSprites, prova } from './sprites.js';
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
      run(game.w, townsOf(game.w, 0)[0], b);
    };
    bar.append(b);
  };
  add('Base de torre: A', (w, home, b) => {
    prova.b = !prova.b;
    clearSprites();
    b.textContent = `Base de torre: ${prova.b ? 'B' : 'A'}`;
    const pad = towersOf(w, home).find((t) => !t.hp);
    if (pad) actions.look(pad.x, pad.y);
  });
  add('Casas e horta: próximo nível', (w, home) => {
    home.level = (home.level + 1) % 4;
    home.grow = 0;
    actions.look(home.x, home.y);
  });
  let ship = null;
  add('Encher a barra de prata', (w, home) => {
    if (!w.units.includes(ship)) {
      const off = (n) => ({ dock }) => Math.hypot((n % W) - dock.wx, ((n / W) | 0) - dock.wy);
      const i = w.map.region.findIndex((r, n) => r === 0 && off(n)(home) < 16 && w.towns.every((t) => off(n)(t) > 9)); // longe dos portos: em casa a prata já seria entregue
      ship = spawn(w, 'ship', 0, (i % W) + 0.5, ((i / W) | 0) + 0.5);
      ship.loot = 0;
    }
    ship.loot = ship.loot >= PLUNDER.hold ? 10 : Math.min(PLUNDER.hold, ship.loot + 20);
    actions.look(ship.x, ship.y);
  });
  document.body.append(bar);
}
