// Só para testar o jogo no celular: apagar este arquivo e as duas linhas em main.js antes de juntar na main
import { spawn, townsOf } from './sim.js';
import { spots } from './path.js';

export function testar(game, r, actions, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:100px;right:4px;display:flex;gap:4px;z-index:1';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      run(game.w);
    };
    bar.append(b);
    return b;
  };
  let far = false;
  add('Zoom', () => { far = !far; r.zoomTo(far ? 0 : 3, innerWidth / 2, innerHeight / 2); });
  add('Batalha', (w) => {
    const t = townsOf(w, 0)[0];
    for (const [a, b] of [[0, 1], [1, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: w.time, warAt: null, ally: false });
    spots(w.map, t.region, t.tx, t.ty + 5, 80).forEach(([x, y], i) => spawn(w, ['axe', 'spear', 'bow'][i % 3], i % 2, x + 0.5, y + 0.5));
    actions.look(t.x, t.y);
  });
  const fps = add('', () => {});
  let n = 0, since = performance.now();
  (function count(now) {
    n++;
    if (now - since > 500) { fps.textContent = `${Math.round((n * 1000) / (now - since))} fps`; n = 0; since = now; }
    requestAnimationFrame(count);
  })(since);
  document.body.append(bar);
}
