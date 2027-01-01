// Só para testar o holmgang antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { jarlOf } from './jarl.js';
import { challenge } from './holmgang.js';
import { startDoom } from './diplomacy.js';

export function testar(game, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:5';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700;border-image:none';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      run(game.w);
    };
    bar.append(b);
  };
  // em guerra com o primeiro rival que tiver jarl, sem esperar os cinco minutos
  const foe = (w) => {
    const o = [1, 2, 3].find((c) => w.clans[c].alive && jarlOf(w, c));
    if (o === undefined || !jarlOf(w, 0)) return hud.say('Falta um jarl: espere o herdeiro');
    Object.assign(w.rel[0][o], { state: 'war', since: w.time, warAt: null, ally: false, truce: 0 });
    for (const c of w.clans) { c.dared = {}; for (const k of Object.keys(c.stock)) c.stock[k] = Math.max(c.stock[k], 40); c.silver = Math.max(c.silver, 250); }
    return o;
  };
  add('Desafiar', (w) => { const o = foe(w); if (o) hud.say(challenge(w, 0, o)); });
  add('Ser desafiado', (w) => { const o = foe(w); if (o) challenge(w, o, 0); });
  add('Ragnarök', (w) => { if (!w.doom) startDoom(w, true); });
  document.body.append(bar);
}
