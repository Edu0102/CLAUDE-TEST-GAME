// Só para testar o ícone de trégua antes de aprovar: apagar este arquivo e as 2 linhas dele em main.js antes de juntar na main
import { callTruce, GELD } from './diplomacy.js';
import { DUEL } from './holmgang.js';

export function testar(game, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:100px;left:94px;display:flex;flex-direction:column;gap:6px;z-index:5';
  const add = (text, secs) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700;border-image:none';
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
  add('Trégua 5 s', 5);
  document.body.append(bar);
}
