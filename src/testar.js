// Só para testar o jarl: apagar este arquivo e a chamada em main.js antes de juntar na main
import { damage, orderAttack, spawn, townsOf } from './sim.js';
import { jarlOf } from './jarl.js';
import { PANIC } from './panic.js';
import { spots } from './path.js';

export function testar(game, actions, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;gap:6px;z-index:5;width:max-content;max-width:70vw';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3 !important;border:2px solid #a81f63 !important;border-image:none !important;box-shadow:none !important;color:#2a0718 !important;font-weight:700';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      run(game.w, townsOf(game.w, 0)[0]);
    };
    bar.append(b);
  };
  const band = (w, types, o, t, dy) => spots(w.map, t.region, t.tx, t.ty + dy, types.length).map(([x, y], i) => spawn(w, types[i], o, x + 0.5, y + 0.5));
  // o jarl vai para junto da cidade; sem jarl, avisa
  const call = (w, t, dy) => {
    const j = jarlOf(w, 0);
    if (!j || j.aboard) { hud.say('Espere: seu jarl está a bordo ou caiu'); return null; }
    const [[x, y]] = spots(w.map, t.region, t.tx, t.ty + dy, 1);
    return Object.assign(j, { region: t.region, x: x + 0.5, y: y + 0.5, home: { x: x + 0.5, y: y + 0.5 }, hp: j.maxHp, order: null, queue: [], target: null });
  };

  add('Batalha com jarl', (w, t) => {
    const j = call(w, t, 6), o = w.clans.findIndex((c, i) => i && c.alive);
    if (!j) return;
    for (const [a, b] of [[0, o], [o, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: w.time, warAt: null, ally: false });
    const men = band(w, ['axe', 'axe', 'axe', 'spear', 'spear', 'bow', 'bow', 'bow'], 0, t, 7), foes = band(w, ['axe', 'axe', 'axe', 'spear', 'spear', 'bow', 'bow', 'bow'], o, t, 16);
    orderAttack(w, foes, t);
    actions.select([j, ...men]);
    actions.look(j.x, j.y + 3);
    hud.say('Use Avançar: o jarl fica atrás da linha');
  });
  add('Fogo perto e longe do jarl', (w, t) => {
    const j = call(w, t, 5);
    if (!j) return;
    const near = band(w, ['axe', 'axe', 'axe'], 0, t, 6), far = band(w, ['axe', 'axe', 'axe'], 0, t, 16);
    for (const u of [...near, ...far]) Object.assign(u, { blaze: PANIC.lasts, hp: 200, maxHp: 200 });
    actions.select([j]);
    actions.look(j.x, j.y + 4);
    hud.say('Dentro do círculo correm para a água; fora, sem rumo');
  });
  for (const [text, vet] of [['Jarl cai: veterano herda', true], ['Jarl cai: chega outro', false]]) add(text, (w, t) => {
    const j = call(w, t, 5);
    if (!j) return;
    for (const u of w.units) if (u.owner === 0 && u.rank === 2) u.rank = 1;
    if (vet) band(w, ['spear'], 0, t, 6).forEach((u) => Object.assign(u, { rank: 2, kills: 5 }));
    damage(w, j, 1e6, { owner: 1 });
    w.clans[0].heirAt = w.time + 10; // no jogo são 2 minutos
    actions.look(t.x, t.y + 4);
    hud.say('Herdeiro em 10 segundos neste teste');
  });
  document.body.append(bar);
  setInterval(() => { bar.style.visibility = game.started && !game.paused && !game.over ? '' : 'hidden'; }, 200); // não cobre o menu
}
