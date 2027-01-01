// Só para testar o Grande Salão antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { createWorld, spawn, maxHp, townsOf } from './sim.js';
import { HALL, raiseHall } from './hall.js';

export function testar(game, enter, look) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:46%;right:8px;display:flex;flex-direction:column;align-items:flex-end;gap:6px;z-index:5;max-width:70vw';
  const list = document.createElement('div');
  list.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px';
  const add = (text, run, box = bar) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700;border-image:none';
    b.onclick = () => { b.blur(); run(); }; // senão a barra de espaço clicaria de novo
    box.append(b);
  };
  const show = (on) => { list.hidden = !on; list.style.display = on ? 'flex' : 'none'; };
  add('Testar Grande Salão', () => show(list.hidden));
  bar.append(list);
  show(false);
  const army = (w, o, n) => {
    const t = townsOf(w, o)[0], land = [];
    for (let y = t.ty - 7; y < t.ty + 9; y++) for (let x = t.tx - 7; x < t.tx + 9; x++) if (w.map.region[y * 144 + x] === t.region && Math.hypot(x - t.x, y - t.y) > 3) land.push([x + 0.5, y + 0.5]);
    for (let i = 0; i < n; i++) spawn(w, ['axe', 'spear', 'bow'][i % 3], o, ...land[(i * 7) % land.length]);
  };
  // partida nova, aos 8 minutos: o dono com uma Fortaleza, prata e exército, e um aliado
  const begin = (owner, ally) => {
    if (!game.started || game.paused || game.over) return;
    const { mode } = game.w, w = createWorld((Math.random() * 1e9) | 0), t = townsOf(w, owner)[0];
    Object.assign(w.rel[owner][ally], { state: 'pact', ally: true });
    enter(w, mode);
    w.time = 480;
    t.level = 3;
    t.hp = maxHp(t);
    w.clans[owner].silver = HALL.cost.silver + 300;
    for (const o of [0, 1, 2, 3]) army(w, o, o === owner ? 30 : 12);
    for (const u of w.units) { u.px = u.x; u.py = u.y; }
    if (owner) raiseHall(w, t);
    else game.sel = [t];
    look(t.x, t.y);
    show(false);
  };
  add('Erguer o meu, com um aliado', () => begin(0, 1), list);
  add('Meu aliado ergue o dele', () => begin(1, 0), list);
  add('Faltam 15 s para o Salão vencer', () => {
    const t = game.w?.towns.find((o) => o.hall);
    if (t) t.hall = { work: 0, hold: 15 };
    show(false);
  }, list);
  document.body.append(bar);
}
