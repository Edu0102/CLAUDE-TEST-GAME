// Só para testar o idioma antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { LANG } from './lang.js';

export function testarIdioma(game, actions) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:50';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border:2px solid #a81f63;color:#2a0718;font-weight:700';
    b.onclick = () => { b.blur(); run(); };
    bar.append(b);
  };
  add(LANG === 'en' ? 'Testar em português' : 'Testar em inglês', () => actions.speak(LANG === 'en' ? 'pt' : 'en'));
  // só os avisos na tela: nenhuma guerra começa de verdade
  add('Testar avisos', () => {
    if (!game.started || game.paused || game.over) return;
    const { x, y, name } = game.w.towns[0], town = { name, owner: 0, level: 1 };
    const sets = [
      [{ type: 'declare', a: 1, b: 0 }, { type: 'join', a: 2, b: 0, ally: 1 }, { type: 'betray', a: 3, b: 1 }, { type: 'geld', a: 0, b: 1, m: 100 }, { type: 'pact', a: 0, b: 3 }],
      [{ type: 'levelup', x, y, town }, { type: 'raid', x, y, town, by: 1 }, { type: 'chest', x, y, from: 0, n: 90 }, { type: 'weather', now: 'wind' }, { type: 'hall', now: 'work', x, y, town, owner: 2 }],
    ];
    game.w.events.push(...sets[(game.testes = (game.testes ?? 0) + 1) % 2]);
  });
  document.body.append(bar);
}
