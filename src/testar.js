// Só para testar a atualização do fogo: apagar este arquivo e a chamada em main.js antes de juntar na main
import { W, FOREST } from './config.js';
import { spawn, townsOf } from './sim.js';
import { FIRE, ignite } from './fire.js';
import { HALL } from './hall.js';
import { spots } from './path.js';
import { nearestCoast } from './map.js';

export function testar(game, actions, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:6px;z-index:5;width:max-content;max-width:70vw';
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
  };
  const war = (w, o) => { for (const [a, b] of [[0, o], [o, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: w.time, warAt: null, ally: false }); };
  const rival = (w) => w.clans.findIndex((c, o) => o && c.alive);
  const band = (w, type, o, n, region, x, y, more) => spots(w.map, region, x, y, n).map(([a, b]) => Object.assign(spawn(w, type, o, a + 0.5, b + 0.5), more));

  // a maior mata da ilha do jogador, com lanceiros rivais escondidos nela
  add('Mata', (w) => {
    const home = townsOf(w, 0)[0], o = rival(w), T = w.map.tiles, trees = [];
    for (let i = 0; i < T.length; i++) if (T[i] === FOREST && w.map.region[i] === home.region && w.ash[i] <= w.time) trees.push([i % W, Math.floor(i / W)]);
    if (!trees.length) return hud.say('Não sobrou mata nesta ilha');
    const crowd = ([x, y]) => trees.filter(([a, b]) => Math.hypot(a - x, b - y) < 3).length;
    const [x, y] = trees.reduce((a, b) => (crowd(b) > crowd(a) ? b : a));
    war(w, o);
    w.clans[0].stock.timber += 60;
    for (const [a, b] of trees.filter(([a, b]) => Math.hypot(a - x, b - y) < 3).slice(0, 4)) Object.assign(spawn(w, 'spear', o, a + 0.5, b + 0.5), { hp: 400, maxHp: 400 });
    const bows = band(w, 'bow', 0, 4, home.region, x, y + 6, { torch: true, hp: 400, maxHp: 400 });
    actions.select(bows);
    actions.look(x, y);
    hud.say('Use Avançar e escolha uma árvore');
  });
  // Guardas Skadi na praia e dois drakkars rivais, um vazio e um com seis tropas
  add('Drakkars', (w) => {
    const home = townsOf(w, 0)[0], o = rival(w), c = nearestCoast(w.map, home.region, home.dock.wx, home.dock.wy);
    war(w, o);
    w.clans[0].stock.timber += 120;
    const ships = spots(w.map, 0, c.wx, c.wy, 60).filter(([x, y]) => Math.hypot(x - c.wx, y - c.wy) > 3).filter((_, i) => i % 18 === 0).slice(0, 2).map(([x, y]) => spawn(w, 'ship', o, x + 0.5, y + 0.5));
    for (let i = 0; i < 6 && ships[1]; i++) { const u = spawn(w, 'spear', o, ships[1].x, ships[1].y); w.units.splice(w.units.indexOf(u), 1); u.aboard = ships[1]; ships[1].cargo.push(u); }
    actions.select(band(w, 'skadi', 0, 2, home.region, c.lx, c.ly, { torch: true, hp: 1000, maxHp: 1000 }));
    actions.look(c.wx, c.wy);
  });
  // Salão do jogador, já pronto e em chamas
  add('Salão em chamas', (w) => {
    const [t] = townsOf(w, 0);
    t.level = 3;
    t.hall ??= { work: 0, hold: HALL.hold };
    t.hall.work = 0;
    t.hp = 1500;
    ignite(w, t, rival(w), FIRE.max);
    actions.look(t.x, t.y);
  });
  for (const [text, type] of [['Ventania', 'wind'], ['Chuva', 'rain'], ['Tempo limpo', 'clear']]) add(text, (w) => {
    w.weather = { type, until: w.time + 60 };
    w.events.push({ type: 'weather', now: type });
  });
  document.body.append(bar);
}
