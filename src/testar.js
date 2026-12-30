// Só para testar as marcas na capital antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { spawn, townsOf, maxHp, orderAttack } from './sim.js';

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
  let hold;
  // arqueiros de um rival em guerra atiram na sua capital
  const siege = (type) => (w, home) => {
    const foe = w.clans.findIndex((c, o) => o && c.alive);
    for (const [a, b] of [[0, foe], [foe, 0]]) Object.assign(w.rel[a][b], { state: 'war', warAt: null });
    const men = [-3, -1.5, 1.5, 3].map((dx) => spawn(w, type, foe, home.x + dx, home.y + 4));
    orderAttack(w, men, home);
    // a capital do teste não cai: senão a partida acaba antes de dar para olhar
    clearInterval(hold);
    hold = setInterval(() => { if (game.w === w && home.owner === 0) home.hp = Math.max(home.hp, maxHp(home) * 0.15); }, 20);
    actions.look(home.x, home.y);
  };
  add('Arcos atacam a capital', siege('bow'));
  add('Guarda Skadi ataca', siege('skadi'));
  add('Tirar 1/4 da vida', (w, home) => { home.hp = Math.max(maxHp(home) * 0.05, home.hp - maxHp(home) / 4); home.lastHit = w.time; actions.look(home.x, home.y); });
  add('Consertar', (w, home) => { home.hp = maxHp(home); actions.look(home.x, home.y); });
  add('Próximo nível', (w, home) => { const f = home.hp / maxHp(home); home.level = (home.level + 1) % 4; home.grow = 0; home.hp = f * maxHp(home); actions.look(home.x, home.y); });
  document.body.append(bar);
}
