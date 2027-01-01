// Só para testar o acampamento e as ilhas especiais antes de aprovar: apagar este arquivo, a chamada em main.js e campLook em sprites.js antes de juntar na main
import { createWorld, spawn } from './sim.js';
import { campSpot, islet, CAMP } from './camp.js';
import { campLook } from './sprites.js';
import { rareOf } from './map.js';
import { RARE, draw, feast } from './especiais.js';

const LOOKS = { tenda: 'Desenho 1: tenda', bando: 'Desenho 2: bando', casco: 'Desenho 3: casco' };
export function testar(game, enter, look, toast) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:46%;right:8px;display:flex;flex-direction:column;align-items:flex-end;gap:6px;z-index:5;max-width:70vw';
  const list = document.createElement('div');
  list.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px';
  const add = (text, run, box = bar) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700;border-image:none';
    b.onclick = () => { b.blur(); run(b); }; // senão a barra de espaço clicaria de novo
    box.append(b);
  };
  const show = (on) => { list.hidden = !on; list.style.display = on ? 'flex' : 'none'; };
  add('Testar acampamento', () => show(list.hidden));
  bar.append(list);
  show(false);
  // mapa com ilhotas e um bando ferido na mais perto de casa; rival: a ilhota já tem o acampamento de um clã em guerra com você
  const begin = (rival) => {
    if (!game.started || game.paused || game.over) return;
    const { mode } = game.w;
    let w, isles;
    do { w = createWorld((Math.random() * 1e9) | 0); isles = w.map.isles.filter((i) => i && islet(w, i.region)); } while (!isles.length);
    const home = w.towns.find((t) => t.owner === 0), far = (i) => Math.hypot(i.site.x - home.x, i.site.y - home.y);
    const { region, site } = isles.sort((a, b) => far(a) - far(b))[0], [x, y] = campSpot(w, 0, region, site.x + 3, site.y + 3, 30);
    Object.assign(w.clans[0], { silver: 600 });
    w.clans[0].stock.timber = 150;
    enter(w, mode);
    const land = [];
    for (let b = y - 6; b < y + 8; b++) for (let a = x - 6; a < x + 8; a++) if (w.map.region[b * 144 + a] === region) land.push([a + 0.5, b + 0.5]);
    land.sort((p, q) => Math.hypot(p[0] - x - 1, p[1] - y - 3) - Math.hypot(q[0] - x - 1, q[1] - y - 3));
    const men = ['axe', 'axe', 'spear', 'spear', 'bow', 'bow', 'axe', 'spear'].map((type, i) => spawn(w, type, 0, ...land[i]));
    if (rival) {
      Object.assign(w.rel[0][1], { state: 'war', since: 0, warAt: null });
      w.camps.push({ id: w.nextId++, kind: 'camp', type: 'camp', owner: 1, region, tx: x, ty: y, x: x + 1, y: y + 1, hp: CAMP.hp, maxHp: CAMP.hp, work: 0, hurt: -9, lastHit: -99, fire: 0 });
    } else for (const u of men) u.hp = u.maxHp * 0.4;
    for (const u of men) { u.px = u.x; u.py = u.y; }
    game.sel = men;
    look(x + 1, y + 1);
    show(false);
  };
  add('Acampar em uma ilhota', () => begin(false), list);
  add('Derrubar acampamento rival', () => begin(true), list);
  add(LOOKS.tenda, (b) => { const all = Object.keys(LOOKS); campLook.now = all[(all.indexOf(campLook.now) + 1) % all.length]; b.textContent = LOOKS[campLook.now]; }, list);

  // ilhas especiais: escolher uma, ou sortear como se hoje fosse outro dia; sem névoa, para ver logo
  const isles = document.createElement('div'), which = document.createElement('select'), day = document.createElement('input');
  const swap = (on) => { isles.style.display = on ? 'flex' : 'none'; };
  isles.style.cssText = list.style.cssText;
  which.innerHTML = Object.entries(RARE).map(([id, r]) => `<option value="${id}">${r.name}</option>`).join('');
  day.type = 'date';
  day.value = '2027-03-28';
  for (const el of [which, day]) { el.style.cssText = 'background:#ff4fa3;border:2px solid #a81f63;color:#2a0718;font:inherit;padding:4px'; el.onkeydown = (e) => e.stopPropagation(); }
  const travel = (pickOne) => {
    if (!game.started || game.paused || game.over) return;
    const seed = (Math.random() * 1e9) | 0, id = pickOne(seed), w = createWorld(seed, undefined, id);
    enter(w, game.w.mode, false);
    swap(false);
    if (id) { const s = rareOf(w.map).spots; look(s.reduce((a, [x]) => a + x, 0) / s.length, s.reduce((a, [, y]) => a + y, 0) / s.length); } else toast('Este mapa saiu sem ilha especial. Sorteie de novo');
  };
  add('Testar ilha especial', () => swap(isles.style.display === 'none'));
  bar.append(isles);
  swap(false);
  isles.append(which);
  add('Ir para a ilha', () => travel(() => which.value), isles);
  isles.append(day);
  add('Sortear nesta data', () => {
    const date = new Date(`${day.value}T12:00`), now = feast(date);
    toast(now ? `Data especial: 1 chance em 3 de ${RARE[now].name}` : 'Dia comum');
    travel((seed) => draw(seed, date));
  }, isles);
  document.body.append(bar);
}
