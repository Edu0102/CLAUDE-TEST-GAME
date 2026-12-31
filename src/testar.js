// Só para testar o Danegeld antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { CLANS } from './config.js';
import { propose, surprise, foe, geld } from './diplomacy.js';
import { spawn, townsOf } from './sim.js';

export function testar(game, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;left:8px;display:grid;gap:6px;z-index:5';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      const { w } = game, c = CLANS.findIndex((_, i) => i && w.clans[i].alive);
      if (!foe(w, 0, c)) surprise(w, 0, c);
      run(w, c);
      game.sel = [];
      game.clan = c;
    };
    bar.append(b);
  };
  const army = (w, o) => { const t = townsOf(w, o)[0]; for (let i = 0; i < 60; i++) spawn(w, 'axe', o, t.x + (i % 10) / 3 - 1.5, t.y + 3); };
  add('Guerra e 1.000 de prata', (w) => { w.clans[0].silver += 1000; });
  add('Ficar mais forte', (w, c) => { army(w, 0); w.clans[c].silver += geld(w, c); });
  for (const [text, kind] of [['Rival oferece prata', 'geld'], ['Rival cobra prata', 'levy']]) add(text, (w, c) => {
    const payer = kind === 'geld' ? c : 0;
    w.clans[payer].silver = Math.max(w.clans[payer].silver, geld(w, payer));
    w.offers = w.offers.filter((f) => f.from !== c);
    propose(w, c, 0, true, kind);
  });
  document.body.append(bar);
}
