// Só para testar os veteranos antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { spawn, townsOf } from './sim.js';
import { UNITS } from './config.js';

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
  const rise = (u, rank) => Object.assign(u, { rank, kills: [0, 2, 5][rank], maxHp: UNITS[u.type].hp * (1 + rank / 10), hp: UNITS[u.type].hp * (1 + rank / 10) });
  const types = ['axe', 'spear', 'bow', 'dane', 'shield', 'skadi'];
  const band = (rank) => (w, home) => {
    types.forEach((type, i) => rise(spawn(w, type, 0, home.x - 5 + i * 2, home.y + 3 + rank), rank));
    actions.look(home.x, home.y + 3);
  };
  add('Criar recrutas', band(0));
  add('Criar guerreiros', band(1));
  add('Criar veteranos', band(2));
  add('Promover selecionadas', () => { for (const u of game.sel) if (u.kind === 'unit' && u.type !== 'ship' && u.rank < 2) rise(u, u.rank + 1); });
  document.body.append(bar);
}
