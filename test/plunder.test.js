import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, spawn, tick, townsOf, orderAttack, orderMove } from '../src/sim.js';
import { pack, unpack } from '../src/partida.js';
import { orderRaid, flee, raiders, housesOf, standing, burden, PLUNDER } from '../src/plunder.js';

// dois clãs em guerra, sem mais ninguém pensando; a cidade do rival é uma Vila com casas
function setup({ men = 8, silver = 900 } = {}) {
  const w = createWorld(1);
  for (const c of w.clans) { c.style = undefined; c.boost = 0; }
  w.units = [];
  for (const [a, b] of [[0, 1], [1, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: 0, warAt: null });
  const home = townsOf(w, 0)[0], prey = townsOf(w, 1)[0];
  prey.level = 1;
  w.clans[1].silver = silver;
  w.clans[0].silver = 0;
  const crew = Array.from({ length: men }, (_, i) => Object.assign(spawn(w, 'axe', 0, home.x + (i % 4), home.y + 3), { hp: 900, maxHp: 900 }));
  const ship = spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
  return { w, home, prey, crew, ship };
}
const until = (w, ok, s = 240) => {
  const seen = [];
  for (let i = 0; i < s * 20 && !ok(seen); i++) { tick(w); seen.push(...w.events); w.events.length = 0; }
  assert.ok(ok(seen), 'demorou demais');
  return seen;
};

test('o bando pilha, foge sozinho e a prata só conta em casa; a cidade continua do dono', () => {
  const { w, prey, crew, ship } = setup();
  assert.equal(orderRaid(w, crew, prey), null);
  until(w, () => ship.loot > 0);
  assert.equal(w.clans[0].silver, 0);
  const taken = 900 - w.clans[1].silver;
  assert.ok(taken >= ship.loot && taken <= 300, `tirou ${taken}`);
  until(w, () => w.clans[0].silver > 0);
  assert.equal(w.clans[0].silver, 900 - w.clans[1].silver);
  assert.equal(prey.owner, 1);
  assert.equal(ship.loot, 0);
  until(w, () => crew.every((u) => !u.aboard));
});

test('fugir antes da hora embarca todos e leva o que já foi pego', () => {
  const { w, prey, crew, ship } = setup();
  orderRaid(w, crew, prey);
  until(w, () => crew.some((u) => u.loot));
  assert.deepEqual(raiders(crew), [ship]);
  flee(w, ship);
  assert.deepEqual(raiders(crew), [], 'fuga em curso não recomeça');
  until(w, () => w.clans[0].silver > 0);
  until(w, () => crew.every((u) => !u.aboard && u.region !== prey.region));
});

test('navio carregado é mais lento e, afundado, deixa um baú que qualquer drakkar pega', () => {
  const { w, home, prey, ship } = setup({ men: 0 });
  const light = spawn(w, 'ship', 0, ship.x, ship.y);
  ship.loot = PLUNDER.hold;
  const x0 = ship.x, y0 = ship.y, mid = [(home.dock.wx + prey.dock.wx) / 2, (home.dock.wy + prey.dock.wy) / 2];
  assert.ok(Math.abs(burden(ship) - (1 - PLUNDER.slow)) < 1e-9 && burden(light) === 1);
  ship.loot = 0; // no porto de casa a prata seria guardada
  orderMove(w, [ship], ...mid);
  until(w, () => Math.hypot(ship.x - x0, ship.y - y0) > 20);
  Object.assign(ship, { loot: PLUNDER.hold, hp: 1 });
  const hunter = spawn(w, 'ship', 1, ship.x, ship.y);
  orderAttack(w, [hunter], ship);
  until(w, (seen) => seen.some((e) => e.type === 'chest'), 20);
  until(w, () => hunter.loot === PLUNDER.hold, PLUNDER.float);
  assert.equal(w.chests.length, 0);
});

test('o baú afunda se ninguém o pega', () => {
  const { w, ship } = setup({ men: 0 });
  w.units = [];
  w.chests.push({ x: ship.x, y: ship.y, silver: 50, until: w.time + PLUNDER.float });
  until(w, () => !w.chests.length, PLUNDER.float + 1);
});

test('quem morre em terra com o saco devolve a prata ao dono', () => {
  const { w, prey, crew } = setup();
  orderRaid(w, crew, prey);
  until(w, () => crew.some((u) => u.loot));
  const u = crew.find((v) => v.loot), before = w.clans[1].silver, n = u.loot;
  u.hp = 0.1;
  for (const v of crew) if (v !== u) v.hp = 1e6;
  const guard = spawn(w, 'bow', 1, u.x, u.y);
  orderAttack(w, [guard], u);
  until(w, () => u.hp <= 0, 10);
  assert.ok(w.clans[1].silver >= before + n - PLUNDER.bag * 3);
  assert.equal(u.loot, 0);
});

test('casa derrubada é refeita em paz', () => {
  const { w, prey, crew } = setup();
  tick(w);
  const n = housesOf(prey);
  assert.equal(standing(prey).length, n);
  orderRaid(w, crew, prey);
  until(w, () => standing(prey).length < n);
  assert.ok(prey.down);
  w.units = [];
  until(w, () => standing(prey).length >= n && !prey.down, PLUNDER.rebuild + 20);
});

test('só se pilha clã em guerra, com tropas e drakkar', () => {
  const { w, prey, crew, ship } = setup();
  assert.match(orderRaid(w, crew, w.towns.find((t) => t.owner === -1)), /Aldeias/);
  assert.match(orderRaid(w, crew, townsOf(w, 2)[0]), /guerra/);
  assert.match(orderRaid(w, [ship], prey), /Selecione/);
  w.units = crew;
  assert.match(orderRaid(w, crew, prey), /drakkar/);
});

test('partida salva no meio da pilhagem segue igual: o bando ainda foge com a prata', () => {
  const { w, prey, crew } = setup();
  orderRaid(w, crew, prey);
  until(w, () => crew.some((u) => u.loot));
  const { w: again } = unpack(structuredClone(pack({ w })));
  for (const v of [w, again]) until(v, () => v.clans[0].silver > 0);
  assert.equal(again.clans[0].silver, w.clans[0].silver);
  assert.equal(again.time, w.time);
});
