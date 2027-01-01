// Só para testar o mar congelado: apagar este arquivo e a chamada em main.js antes de juntar na main
import { spawn, townsOf } from './sim.js';
import { ICE } from './ice.js';
import { joined } from './map.js';
import { spots } from './path.js';

export function testar(game, actions, hud) {
  Object.assign(window, { game, actions });
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:6px;z-index:5;width:max-content;max-width:70vw';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3 !important;border:2px solid #a81f63 !important;border-image:none !important;box-shadow:none !important;color:#2a0718 !important;font-weight:700';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      run(game.w);
    };
    bar.append(b);
  };
  // adianta só o relógio do gelo, não o do Ragnarök
  const soon = (w, s) => {
    if (w.ice.now === 'shut') return hud.say('O mar já está congelado');
    if (w.ice.now === 'cracking') return hud.say('Espere o gelo derreter');
    w.ice.at = w.time + s;
  };
  add('Ver o gelo chegar (1 min)', (w) => soon(w, ICE.warn));
  add('Congelar agora', (w) => soon(w, 0));
  add('Derreter', (w) => {
    if (w.ice.now !== 'shut') return hud.say('Congele o mar antes');
    w.ice.thawAt = w.time + ICE.thaw;
    w.ice.now = 'cracking';
    w.ice.at = Infinity;
    w.events.push({ type: 'ice', now: 'cracking' });
  });
  add('Batalha no gelo', (w) => {
    if (w.ice.now !== 'shut') return hud.say('Congele o mar antes');
    const o = w.clans.findIndex((c, i) => i && c.alive), { map } = w;
    for (const [a, b] of [[0, o], [o, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: w.time, warAt: null, ally: false });
    // a ponte mais perto de uma cidade do jogador
    const home = townsOf(w, 0)[0], [c] = w.ice.tiles.toSorted((a, b) => far(a, home) - far(b, home));
    const ends = map.towns.filter((t) => joined(map, t.region, map.walk[c])).sort((a, b) => far(c, a) - far(c, b));
    const a = ends[0], b = ends.find((t) => t.region !== a.region), x = c % 144, y = (c / 144) | 0;
    const band = (who, t) => {
      const s = map.coast[t.region].toSorted((p, q) => Math.hypot(p.lx - x, p.ly - y) - Math.hypot(q.lx - x, q.ly - y))[0];
      return spots(map, t.region, s.lx, s.ly, 12).map(([i, j], k) => spawn(w, ['axe', 'spear', 'bow'][k % 3], who, i + 0.5, j + 0.5));
    };
    const men = band(0, a), foes = band(o, b);
    for (const u of foes) u.order = { type: 'move', attack: true, x: men[0].x, y: men[0].y, fx: men[0].x | 0, fy: men[0].y | 0 };
    actions.select(men);
    actions.look(x, y);
    hud.say('Use Avançar e toque do outro lado');
  });
  // drakkar cheio de vida no mar, ao lado da ponte mais perto, e inimigos parados no gelo
  add('Inimigos no gelo e um drakkar', (w) => {
    if (w.ice.now !== 'shut') return hud.say('Congele o mar antes');
    const o = w.clans.findIndex((c, i) => i && c.alive), { map } = w, home = townsOf(w, 0)[0];
    for (const [a, b] of [[0, o], [o, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: w.time, warAt: null, ally: false });
    const sea = (i) => map.walk[i] === 0 && map.region[i] === 0;
    const [c] = w.ice.tiles.filter((i) => [3, -3, 3 * 144, -3 * 144].some((d) => sea(i + d))).sort((a, b) => far(a, home) - far(b, home));
    const x = c % 144, y = (c / 144) | 0;
    for (const [i, j] of spots(map, map.walk[c], x, y, 5)) spawn(w, 'axe', o, i + 0.5, j + 0.5);
    const [i, j] = spots(map, 0, x, y, 90).at(-1), ship = spawn(w, 'ship', 0, i + 0.5, j + 0.5);
    actions.select([ship]);
    actions.look(x, y);
    hud.say('Use Avançar e toque nas tropas no gelo');
  });
  add('Drakkar preso', (w) => {
    if (w.ice.now !== 'shut') return hud.say('Congele o mar antes');
    const { map } = w, home = townsOf(w, 0)[0], [c] = w.ice.tiles.filter((i) => map.walk[i] > 0).sort((a, b) => far(a, home) - far(b, home));
    const x = c % 144, y = (c / 144) | 0, ship = spawn(w, 'ship', 0, x + 0.5, y + 0.5);
    w.ice.holes.push({ tiles: [], until: w.time }); // o gelo se refaz e prende quem está nele
    for (const [i, j] of spots(map, map.walk[c], x, y + 5, 4)) spawn(w, 'axe', 0, i + 0.5, j + 0.5);
    actions.look(ship.x, ship.y);
    hud.say('Leve tropas para perto do drakkar');
  });
  const far = (i, t) => Math.hypot((i % 144) - t.x, ((i / 144) | 0) - t.y);
  document.body.append(bar);
  setInterval(() => { bar.style.visibility = game.started && !game.paused && !game.over ? '' : 'hidden'; }, 200); // não cobre o menu
}
