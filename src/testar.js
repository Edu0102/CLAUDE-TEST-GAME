// Só para testar o ícone de trégua antes de aprovar: apagar este arquivo e as 2 linhas dele em main.js antes de juntar na main
import { callTruce, GELD } from './diplomacy.js';
import { DUEL } from './holmgang.js';

export function testar(game, hud) {
  const small = innerWidth < 1000; // no celular, a fileira fica entre os botões e o minimapa
  const bar = document.createElement('div');
  bar.style.cssText = `position:fixed;display:flex;z-index:5;${small ? 'top:188px;left:6px;gap:3px' : 'top:125px;left:94px;gap:6px;flex-direction:column'}`;
  const add = (text, secs) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700;border-image:none' + (small ? ';font-size:11px;padding:4px' : '');
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      const { w } = game, o = [1, 2, 3].find((c) => w.clans[c].alive);
      if (o) callTruce(w, 0, o, secs);
    };
    bar.append(b);
  };
  add('Danegeld', GELD.truce);
  add('Holmgang', DUEL.truce);
  add('5 s', 5);
  document.body.append(bar);
}
