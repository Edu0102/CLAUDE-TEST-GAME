// Só para testar a partida guiada antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { STEPS } from './guide.js';

export function testar(game, actions, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:5';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700';
    b.onclick = () => { b.blur(); run(); }; // senão a barra de espaço clicaria de novo
    bar.append(b);
  };
  const guided = (run) => () => {
    if (!game.started || game.paused || game.over || game.w.mode !== 'guia') return hud.say('Comece uma partida Guiada para testar');
    run(game.w);
  };
  add('Pular objetivo', guided((w) => { if (STEPS[w.guide]) w.guide++; }));
  add('Voltar ao primeiro', guided((w) => { w.guide = 0; }));
  add('+200 de prata', guided((w) => { w.clans[0].silver += 200; }));
  add('Menu da primeira vez', () => { localStorage.removeItem('modo'); actions.menu(); });
  document.body.append(bar);
}
