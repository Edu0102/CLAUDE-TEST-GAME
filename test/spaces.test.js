import test from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../src/config.js';
import { createWorld, tick, spawn, orderBoard, orderMove, recruit, planTraining, popCap, popUsed, seats, lengthen, townsOf } from '../src/sim.js';
import { flee } from '../src/plunder.js';
import { nearestCoast } from '../src/map.js';

function calm(seed = 1) {
  const w = createWorld(seed);
  for (const c of w.clans) { c.style = null; c.silver = 9999; }
  Object.assign(w.clans[0].tech, { shields: 1, longaxes: 1, longbows: 1 });
  w.units = [];
  for (const t of w.towns) t.cd = 1e9;
  return w;
}
const run = (w, s, until = () => false) => { for (let t = 0; t < s && !until(); t += DT) tick(w); return until(); };
const crowd = (w, types, t) => types.map((k, i) => spawn(w, k, 0, t.tx + (i % 5) - 1.5, t.ty + 3.5));

test('tropa grande ocupa dois espaços no limite, na fila também', () => {
  const w = calm(), t = townsOf(w, 0)[0], cap = popCap(w, 0);
  crowd(w, Array(cap - 3).fill('axe'), t);
  assert.equal(recruit(w, t, 'shield'), null);
  assert.equal(popUsed(w, 0), cap - 1);
  assert.match(recruit(w, t, 'dane'), /Sem espaço/);
  assert.equal(planTraining(w, 0, 'skadi', 5).n, 0);
  assert.equal(planTraining(w, 0, 'axe', 5).n, 1);
  assert.equal(recruit(w, t, 'axe'), null);
});

test('a bordo a tropa grande ocupa dois espaços, e uma pequena aproveita a sobra', () => {
  const w = calm(), t = townsOf(w, 0)[0];
  const men = crowd(w, ['axe', 'shield', 'shield', 'shield', 'dane', 'dane', 'spear'], t);
  const ship = spawn(w, 'ship', 0, t.dock.wx + 0.5, t.dock.wy + 0.5);
  assert.match(orderBoard(w, men, ship), /^1 ficaram em terra: o drakkar tem 10 espaços/);
  run(w, 90, () => ship.cargo.length === 6);
  assert.deepEqual(ship.cargo.map((u) => u.type).sort(), ['axe', 'dane', 'shield', 'shield', 'shield', 'spear']);
  assert.equal(popUsed(w, 0), 12);
});

test('Casco longo só libera: cada drakkar é alongado por 5 de madeira', () => {
  const w = calm(), t = townsOf(w, 0)[0], goal = townsOf(w, 1)[0];
  const ship = spawn(w, 'ship', 0, t.dock.wx + 0.5, t.dock.wy + 0.5), other = spawn(w, 'ship', 0, t.dock.wx + 0.5, t.dock.wy + 0.5);
  other.order = { type: 'move', x: other.x, y: other.y };
  const men = crowd(w, Array(11).fill('shield'), t);
  assert.match(orderMove(w, men, goal.tx, goal.ty + 5), /6 sem lugar/);
  for (const u of w.units) u.order = null;
  w.clans[0].stock.timber = 17;
  assert.equal(lengthen(w, [ship]), 0, 'sem a pesquisa não cresce');
  w.clans[0].tech.hull = 3;
  assert.equal(seats(ship), 10);
  for (let i = 0; i < 3; i++) assert.equal(lengthen(w, [ship]), 1);
  assert.equal(lengthen(w, [ship]), 0, 'nem passa do nível pesquisado');
  assert.deepEqual([seats(ship), seats(other), w.clans[0].stock.timber], [22, 10, 2]);
  assert.equal(lengthen(w, [other]), 0, 'falta madeira');
  other.hp = 0;
  assert.equal(orderMove(w, men, goal.tx, goal.ty + 5), null);
  assert.ok(run(w, 240, () => men.every((u) => !u.aboard && u.region === goal.region)), 'todos atravessam');
});

test('só alonga parado em porto próprio ou de clã com pacto', () => {
  const w = calm(), t = townsOf(w, 0)[0], port = townsOf(w, 1)[0], free = w.towns.find((c) => c.owner < 0);
  w.clans[0].tech.hull = 3;
  w.clans[0].stock.timber = 99;
  const ship = spawn(w, 'ship', 0, 0, 0), put = (c) => Object.assign(ship, { x: c.dock.wx + 0.5, y: c.dock.wy + 0.5 });
  put(port);
  for (const state of ['neutral', 'war']) { w.rel[0][1].state = state; assert.equal(lengthen(w, [ship]), 0, state); }
  w.rel[0][1].state = 'pact';
  assert.equal(lengthen(w, [ship]), 1);
  put(free);
  assert.equal(lengthen(w, [ship]), 0, 'aldeia livre');
  put(t);
  ship.moving = true;
  assert.equal(lengthen(w, [ship]), 0, 'de passagem');
  ship.moving = false;
  assert.equal(lengthen(w, [ship]), 1);
});

test('na fuga, a prata entra também na cidade cujo cais não é a praia mais próxima dela', () => {
  // o cais é escolhido antes de a cidade ir para o centro do tile: nestas, a praia mais próxima é outra
  let w, t;
  for (let seed = 1; !t; seed++) {
    w = calm(seed);
    t = w.towns.find((c) => { const p = nearestCoast(w.map, c.region, c.x, c.y); return Math.hypot(p.wx - c.dock.wx, p.wy - c.dock.wy) > 3; });
  }
  for (const c of w.towns) c.owner = c === t ? 0 : 1;
  w.clans[0].silver = 0;
  const ship = Object.assign(spawn(w, 'ship', 0, t.dock.wx + 0.5, t.dock.wy + 0.5), { loot: 100, robbed: 1 });
  run(w, 0.5, () => false);
  if (ship.loot) flee(w, ship);
  assert.ok(run(w, 60, () => !ship.loot), 'a prata entrou');
});
