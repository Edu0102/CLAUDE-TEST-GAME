// Só para testar os ícones de trégua e de aliança antes de aprovar: apagar este arquivo e as 2 linhas dele em main.js antes de juntar na main
import { callTruce, GELD } from './diplomacy.js';

export function testar(game, hud) {
  const small = innerWidth < 1000; // no celular, a fileira fica entre os botões e o minimapa
  const bar = document.createElement('div');
  bar.style.cssText = `position:fixed;display:flex;z-index:5;${small ? 'top:188px;left:6px;gap:3px' : 'top:125px;left:94px;gap:6px;flex-direction:column'}`;
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700;border-image:none' + (small ? ';font-size:11px;padding:4px' : '');
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      const { w } = game, o = [1, 2, 3].find((c) => w.clans[c].alive);
      if (o) run(w, o);
    };
    bar.append(b);
  };
  add('Trégua', (w, o) => callTruce(w, 0, o, GELD.truce));
  add('5 s', (w, o) => callTruce(w, 0, o, 5));
  add('Aliança', (w, o) => Object.assign(w.rel[0][o], { state: 'pact', since: w.time, warAt: null, ally: true, truce: 0 }));
  document.body.append(bar);
}
