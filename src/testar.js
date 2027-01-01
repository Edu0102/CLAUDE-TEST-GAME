// Só para testar o drakkar que solta outro: apagar este arquivo e a chamada em main.js antes de juntar na main
import { spawn, townsOf } from './sim.js';
import { spots } from './path.js';

export function testar(game, actions, hud) {
  const b = document.createElement('button');
  b.textContent = 'Drakkar preso e outro livre';
  b.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);z-index:5;background:#ff4fa3 !important;border:2px solid #a81f63 !important;border-image:none !important;box-shadow:none !important;color:#2a0718 !important;font-weight:700';
  const scene = () => {
    const { w } = game, { map, ice } = w, far = (i, t) => Math.hypot((i % 144) - t.x, ((i / 144) | 0) - t.y);
    if (ice.now === 'cracking') return hud.say('Espere o gelo derreter');
    if (ice.now !== 'shut') { ice.at = w.time; return setTimeout(scene, 300); } // congela primeiro
    // gelo a três tiles do mar aberto, perto de casa
    const sea = (i) => map.walk[i] === 0 && map.region[i] === 0, home = townsOf(w, 0)[0];
    const [c] = ice.tiles.filter((i) => map.walk[i] > 0 && [3, -3, 432, -432].some((d) => sea(i + d))).sort((a, b) => far(a, home) - far(b, home));
    const x = c % 144, y = (c / 144) | 0, [i, j] = spots(map, 0, x, y, 60).at(-1);
    spawn(w, 'ship', 0, x + 0.5, y + 0.5);
    ice.holes.push({ tiles: [], until: w.time }); // o gelo se refaz e prende quem está nele
    actions.select([spawn(w, 'ship', 0, i + 0.5, j + 0.5)]);
    actions.look(x, y);
    hud.say('Use Avançar e toque no drakkar preso');
  };
  b.onclick = () => {
    b.blur(); // senão a barra de espaço clicaria de novo
    if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
    scene();
  };
  document.body.append(b);
  setInterval(() => { b.style.visibility = game.started && !game.paused && !game.over ? '' : 'hidden'; }, 200); // não cobre o menu
}
