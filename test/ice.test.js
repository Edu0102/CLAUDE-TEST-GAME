import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, W, NEUTRAL } from '../src/config.js';
import { idx, iced, joined, makeMap, nearestCoast } from '../src/map.js';
import { ICE, canals, stuck, thaw } from '../src/ice.js';
import { createWorld, setMode, tick, spawn, orderMove, orderAttack } from '../src/sim.js';
import { pack, shapeOf, unpack } from '../src/partida.js';
import { think } from '../src/ai.js';

function quiet(seed = 2) {
  const w = createWorld(seed);
  for (const c of w.clans) c.style = null;
  w.units = [];
  for (const t of [...w.towns, ...w.towers]) t.cd = 1e9;
  for (const r of w.rel.flat()) if (r) r.state = 'war';
  return w;
}
const run = (w, seconds, until = () => false) => {
  for (let t = 0; t < seconds; t += DT) { tick(w); if (until()) return true; }
  return until();
};
const freeze = (w) => { w.time = w.ice.at - ICE.warn; tick(w); w.time = w.ice.at; tick(w); };
// uma cidade e outra, em ilhas ligadas pelo gelo
const pairOf = (w) => w.towns.flatMap((a) => w.towns.filter((b) => a.region !== b.region && joined(w.map, a.region, b.region)).map((b) => [a, b]))
  .sort((p, q) => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) - Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y))[0];

test('todo mapa tem ponte de gelo, e nenhum porto nem ilha fica sem saída para o mar', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const w = { map: makeMap(seed), fields: new Map(), units: [], events: [], time: 1, ice: { at: 1, now: 'open', tiles: [] } };
    const tiles = canals(w.map);
    assert.ok(tiles.length, `mapa ${seed}`);
    assert.ok(tiles.length < 1200, `mapa ${seed}: ${tiles.length} tiles`);
    const ice = new Set(tiles), seen = new Set([0]);
    for (const n of seen) for (const m of [n - 1, n + 1, n - W, n + W]) if (w.map.region[m] === 0 && !ice.has(m)) seen.add(m);
    for (const t of w.map.towns) assert.ok(seen.has(idx(t.dock.wx, t.dock.wy)), `mapa ${seed}`);
    for (const list of w.map.coast) assert.ok(!list.length || list.some((c) => seen.has(idx(c.wx, c.wy))), `mapa ${seed}`);
  }
});

test('avisa um minuto antes e fecha aos 12; no Viking, aos 5', () => {
  const w = quiet();
  w.time = 11 * 60 - 1; tick(w);
  assert.equal(w.ice.now, 'open');
  w.time = 11 * 60; tick(w);
  assert.equal(w.ice.now, 'coming');
  assert.ok(w.ice.tiles.every((i) => !iced(w.map, i)));
  w.time = 12 * 60; tick(w);
  assert.equal(w.ice.now, 'shut');
  assert.ok(w.ice.tiles.every((i) => iced(w.map, i)));
  const v = createWorld(2);
  setMode(v, 'viking');
  assert.equal(v.ice.at, 5 * 60);
});

test('tropas atravessam o gelo a pé, com ou sem drakkar livre, e passam a ser da ilha nova', () => {
  for (const ship of [false, true]) {
    const w = quiet();
    freeze(w);
    const [a, b] = pairOf(w);
    a.owner = 0; b.owner = NEUTRAL;
    if (ship) spawn(w, 'ship', 0, a.dock.wx + 0.5, a.dock.wy + 0.5);
    const u = spawn(w, 'axe', 0, a.tx + 0.5, a.ty + 3.5);
    assert.equal(orderMove(w, [u], b.tx, b.ty + 4), null);
    assert.equal(u.order.type, 'move');
    let crossed = false;
    assert.ok(run(w, 120, () => { crossed ||= iced(w.map, idx(u.x | 0, u.y | 0)); return !u.order; }));
    assert.ok(crossed);
    assert.equal(u.region, b.region);
    assert.ok(Math.hypot(u.x - b.x, u.y - b.y) < 6);
  }
});

test('sem gelo, a mesma ordem pede um drakkar', () => {
  const w = quiet();
  const [a, b] = (() => { const v = quiet(); freeze(v); return pairOf(v).map((t) => v.towns.indexOf(t)); })().map((i) => w.towns[i]);
  const u = spawn(w, 'axe', 0, a.tx + 0.5, a.ty + 3.5);
  assert.match(orderMove(w, [u], b.tx, b.ty + 4), /Sem drakkar/);
});

test('ataca a cidade da outra ilha pelo gelo', () => {
  const w = quiet();
  freeze(w);
  const [a, b] = pairOf(w);
  a.owner = 0; b.owner = 1; b.hp = 20;
  for (const h of b.huts) h.hp = 0;
  const men = [0, 1, 2].map((i) => spawn(w, 'axe', 0, a.tx + i + 0.5, a.ty + 3.5));
  assert.equal(orderAttack(w, men, b), null);
  assert.ok(run(w, 150, () => b.owner === 0));
});

test('o gelo empurra o drakkar em viagem para o mar, e ele não entra mais no canal', () => {
  const w = quiet();
  w.time = w.ice.at - ICE.warn; tick(w);
  const i = w.ice.tiles.at(-1), s = spawn(w, 'ship', 0, (i % W) + 0.5, ((i / W) | 0) + 0.5);
  s.order = { type: 'move', x: 1.5, y: 1.5, fx: 1, fy: 1 };
  w.time = w.ice.at; tick(w);
  assert.ok(!iced(w.map, idx(s.x | 0, s.y | 0)));
  orderMove(w, [s], (i % W), (i / W) | 0);
  run(w, 30, () => { assert.ok(!iced(w.map, idx(s.x | 0, s.y | 0))); return !s.order; });
});

test('desembarque marcado em praia que congelou muda para uma praia aberta', () => {
  const w = quiet();
  w.time = w.ice.at - ICE.warn; tick(w);
  const ice = new Set(w.ice.tiles), c = w.map.coast.flat().find((p) => ice.has(idx(p.wx, p.wy)));
  const s = spawn(w, 'ship', 0, 1.5, 1.5), u = spawn(w, 'axe', 0, c.lx + 0.5, c.ly + 0.5);
  s.order = { type: 'pickup', pair: c, then: null };
  u.order = { type: 'board', ship: s, pair: c };
  w.time = w.ice.at; tick(w);
  assert.ok(!iced(w.map, idx(s.order.pair.wx, s.order.pair.wy)));
  assert.equal(s.order.pair, u.order.pair);
  assert.ok(run(w, 90, () => u.aboard === s));
});

test('quando o Ragnarök recua, o gelo racha por 10 segundos: quem está parado sai, e quem fica afunda', () => {
  const w = quiet();
  freeze(w);
  const i = w.ice.tiles.at(-1), at = [(i % W) + 0.5, ((i / W) | 0) + 0.5], near = nearestCoast(w.map, w.map.walk[i], ...at);
  const idle = spawn(w, 'axe', 0, ...at), busy = spawn(w, 'axe', 0, at[0], at[1]);
  idle.region = busy.region = w.map.region[idx(near.lx, near.ly)];
  w.doomAt = w.time + 900;
  thaw(w);
  assert.equal(w.ice.now, 'cracking');
  run(w, ICE.thaw + 1, () => { Object.assign(busy, { x: at[0], y: at[1] }); return w.ice.now === 'open'; });
  assert.equal(w.ice.now, 'open');
  assert.ok(idle.hp > 0);
  assert.ok(!(busy.hp > 0));
  assert.ok(w.map.root.every((v, r) => v === r));
  assert.equal(w.ice.at, w.doomAt - ICE.early);
});

// uma placa inteira no meio do gelo e um drakkar na água livre mais próxima
function scene(seed = 2) {
  const w = quiet(seed);
  freeze(w);
  const ice = new Set(w.ice.tiles), full = (i) => [0, 1, W, W + 1].every((d) => ice.has(i + d)) && !(i % 2) && !(((i / W) | 0) % 2);
  const i = w.ice.tiles.filter(full).at(-1), at = { x: (i % W) + 1, y: ((i / W) | 0) + 1 };
  const reg = w.map.walk[i], man = (owner, type = 'axe', dx = 0) => Object.assign(spawn(w, type, owner, at.x - 0.5 + dx, at.y - 0.5), { region: reg });
  let best, bd = Infinity;
  w.map.walk.forEach((v, n) => { const d = Math.hypot((n % W) - at.x, ((n / W) | 0) - at.y); if (!v && w.map.region[n] === 0 && d < bd) { bd = d; best = n; } });
  const ship = (o) => spawn(w, 'ship', o, (best % W) + 0.5, ((best / W) | 0) + 0.5);
  return { w, i, at, man, ship };
}

test('avançar sobre o gelo quebra a placa, afunda quem está nela e custa vida ao drakkar; mover só contorna', () => {
  const { w, i, at, man, ship } = scene();
  const foeMan = man(1), own = man(0, 'jarl', 1), s = ship(0);
  foeMan.hp = foeMan.maxHp = own.hp = own.maxHp = 1e9;
  orderMove(w, [s], i % W, (i / W) | 0);
  run(w, 20);
  assert.equal(s.hp, s.maxHp);
  assert.ok(foeMan.hp > 0);
  orderMove(w, [s], i % W, (i / W) | 0, { attack: true });
  assert.equal(s.order.type, 'ram');
  for (const u of [foeMan, own]) Object.assign(u, { x: at.x, y: at.y, home: { x: at.x, y: at.y } });
  assert.ok(run(w, 40, () => !(foeMan.hp > 0)));
  assert.ok(!(own.hp > 0), 'as tropas do próprio clã e o jarl também afundam');
  assert.ok(s.maxHp - s.hp >= ICE.hull && (s.maxHp - s.hp) % ICE.hull === 0);
});

test('o buraco fecha em 10 segundos e prende o drakkar; quatro tropas o soltam em 3', () => {
  const { w, i, at, man, ship } = scene(), s = ship(0);
  orderMove(w, [s], i % W, (i / W) | 0, { attack: true });
  assert.ok(run(w, 60, () => stuck(s)));
  const { x, y } = s;
  orderMove(w, [s], 1, 1);
  run(w, 5);
  assert.ok(stuck(s) && s.x === x && s.y === y && s.order, 'preso, espera com a ordem');
  const hp = s.hp, men = [-1, 0, 1, 2].map((d) => Object.assign(man(0), { x: s.x + d * 0.4, y: s.y, region: s.region }));
  for (const u of men) u.home = { x: u.x, y: u.y };
  assert.ok(run(w, ICE.dig / 4 + 0.5, () => !stuck(s)));
  assert.ok(run(w, 60, () => Math.hypot(s.x - 1, s.y - 1) < 3), 'sai do gelo e segue a viagem');
  assert.ok(s.hp >= hp);
  assert.ok(men.every((u) => u.hp > 0));
  assert.ok(at);
});

test('de um drakkar preso as tropas descem no gelo, e ele pode ser atacado a pé', () => {
  const { w, i, at, man } = scene(), s = spawn(w, 'ship', 1, at.x, at.y);
  w.ice.holes = [{ tiles: [i, i + 1, i + W, i + W + 1], until: w.time }];
  tick(w);
  assert.ok(stuck(s));
  const u = man(1); u.aboard = s; w.units = w.units.filter((v) => v !== u); s.cargo.push(u);
  const t = w.towns.find((v) => w.map.root[v.region] === w.map.root[s.region]);
  assert.equal(orderMove(w, [s], t.x, t.y + 3), null);
  tick(w);
  assert.ok(!s.cargo.length && !u.aboard && u.order);
  w.units = w.units.filter((v) => v !== u);
  const axe = man(0);
  Object.assign(axe, { x: s.x + 1.5 }); s.hp = 30;
  assert.equal(orderAttack(w, [axe], s), null);
  assert.ok(run(w, 30, () => !(s.hp > 0)));
});

test('afundar tropas de quem não está em guerra abre a guerra', () => {
  const { w, i, man, ship } = scene();
  w.rel[0][1].state = w.rel[1][0].state = 'neutral';
  const u = man(1), s = ship(0);
  u.hp = u.maxHp = 1e9;
  orderMove(w, [s], i % W, (i / W) | 0, { attack: true });
  run(w, 40, () => !(u.hp > 0));
  assert.equal(w.rel[0][1].state, 'war');
});

test('o rival quebra o gelo sob um bando inimigo e poupa as próprias tropas', () => {
  for (const friend of [false, true]) {
    const { w, man, ship } = scene();
    w.clans[1].style = 'agressivo';
    for (let k = 0; k < 4; k++) man(0, 'axe', k * 0.3);
    if (friend) man(1);
    const s = ship(1);
    think(w, 1);
    assert.equal(s.order?.type === 'ram', !friend);
  }
});

test('a partida de antes do gelo continua, e a de depois guarda os buracos', () => {
  const w = createWorld(2), old = pack({ w });
  for (const k of ['walk', 'root', 'era']) delete old.w.map[k];
  delete old.w.ice;
  assert.equal(shapeOf(old.w), shapeOf(w));
  old.w.time = 14 * 60;
  const { w: back } = unpack(old);
  assert.ok(back.ice.at > back.time + ICE.warn);
  tick(back);
  const { w: v, i } = scene();
  v.ice.holes = [{ tiles: [i], until: v.time + 5 }];
  const again = unpack(pack({ w: v })).w;
  run(again, 6);
  assert.equal(again.ice.holes.length, 0);
});

test('tropa ilhada entre buracos não trava o degelo', () => {
  const w = quiet();
  freeze(w);
  const i = w.ice.tiles[0], u = spawn(w, 'axe', 0, (i % W) + 0.5, ((i / W) | 0) + 0.5);
  u.region = w.map.walk[i] = 127;
  w.doomAt = w.time + 900;
  thaw(w);
  tick(w);
  assert.equal(w.ice.now, 'cracking');
});

test('outro drakkar que quebra a placa solta o preso, de qualquer clã; parado ali, ele fica preso de novo', () => {
  const { w, i, at, man, ship } = scene(), held = spawn(w, 'ship', 1, at.x, at.y), s = ship(0);
  w.ice.holes = [{ tiles: [], until: w.time }];
  tick(w);
  assert.ok(stuck(held));
  const u = man(1); u.aboard = held; w.units = w.units.filter((v) => v !== u); held.cargo.push(u);
  held.dig = 0.5; held.hp = held.maxHp = s.hp = s.maxHp = 1e9;
  orderMove(w, [s], i % W, (i / W) | 0, { attack: true });
  assert.ok(run(w, 60, () => !stuck(held)));
  assert.ok(held.region === 0 && held.dig === 0 && held.cargo[0] === u && !held.order);
  orderMove(w, [s], 1, 1);
  assert.ok(run(w, ICE.hole + 1, () => stuck(held)));
  assert.equal(held.cargo[0], u);
});

test('drakkar solto no meio do gelo sai para o mar antes de obedecer, e só desembarca quando chega', () => {
  const w = quiet(1), probe = quiet(1);
  freeze(probe);
  // um tile cercado de gelo por todos os lados
  const i = probe.ice.tiles.find((n) => [-2, -1, 0, 1, 2, 3].every((b) => [-2, -1, 0, 1, 2, 3].every((a) => {
    const m = idx(((n % W) & ~1) + a, (((n / W) | 0) & ~1) + b);
    return probe.map.region[m] !== 0 || iced(probe.map, m);
  })));
  w.time = w.ice.at - ICE.warn; tick(w);
  const s = spawn(w, 'ship', 0, (i % W) + 0.5, ((i / W) | 0) + 0.5);
  w.time = w.ice.at; tick(w);
  const c = spawn(w, 'axe', 0, s.x, s.y);
  w.units.pop();
  c.aboard = s;
  s.cargo.push(c);
  for (let n = 0; n < 4; n++) spawn(w, 'axe', 0, s.x, s.y);
  assert.ok(stuck(s));
  assert.ok(run(w, 8, () => !stuck(s)));
  const far = w.towns.toSorted((a, b) => Math.hypot(b.x - s.x, b.y - s.y) - Math.hypot(a.x - s.x, a.y - s.y))[0];
  orderMove(w, [s], far.x, far.y + 3);
  assert.ok(run(w, 90, () => !c.aboard));
  assert.ok(!stuck(s), 'preso de novo');
  assert.ok(Math.hypot(c.x - s.x, c.y - s.y) < 8, 'a tropa pulou o mar');
  assert.equal(c.region, far.region);
});

test('cidadão não pega atalho pelo gelo', () => {
  let w = createWorld(102);
  for (const c of w.clans) c.style = null;
  w.units = [];
  freeze(w);
  w = unpack(structuredClone(pack({ w }))).w; // a partida lida refaz os caminhos, já com o gelo
  assert.ok(!run(w, 60, () => w.folk.some((f) => w.map.region[idx(f.x | 0, f.y | 0)] === 0)));
});
