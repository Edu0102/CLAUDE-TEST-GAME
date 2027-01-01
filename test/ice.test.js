import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, W, NEUTRAL } from '../src/config.js';
import { idx, iced, joined, makeMap, nearestCoast } from '../src/map.js';
import { ICE, canals, thaw } from '../src/ice.js';
import { createWorld, setMode, tick, spawn, orderMove, orderAttack, townsOf } from '../src/sim.js';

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

test('todo mapa tem ponte de gelo, e nenhum porto fica preso', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const w = { map: makeMap(seed), fields: new Map(), units: [], events: [], time: 1, ice: { at: 1, now: 'open', tiles: [] } };
    const tiles = canals(w.map);
    assert.ok(tiles.length, `mapa ${seed}`);
    assert.ok(tiles.length < 1200, `mapa ${seed}: ${tiles.length} tiles`);
    const ice = new Set(tiles), seen = new Set([0]);
    for (const n of seen) for (const m of [n - 1, n + 1, n - W, n + W]) if (w.map.region[m] === 0 && !ice.has(m)) seen.add(m);
    for (const t of w.map.towns) assert.ok(seen.has(idx(t.dock.wx, t.dock.wy)), `mapa ${seed}`);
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

test('o gelo empurra o drakkar para o mar, e ele não entra mais no canal', () => {
  const w = quiet();
  w.time = w.ice.at - ICE.warn; tick(w);
  const i = w.ice.tiles.at(-1), s = spawn(w, 'ship', 0, (i % W) + 0.5, ((i / W) | 0) + 0.5);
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
