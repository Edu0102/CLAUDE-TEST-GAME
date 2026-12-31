import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, SAND, W } from '../src/config.js';
import { createWorld, tick, spawn, orderAttack, orderStop, townsOf } from '../src/sim.js';
import { FIRE, ignite, noFlame } from '../src/fire.js';
import { towersOf, TOWERS } from '../src/towers.js';
import { pack, unpack } from '../src/partida.js';

const { max, burns, cost: { timber } } = FIRE.ship;

// Guarda Skadi do clã 0 na praia e um drakkar do clã 1 encostado, sem mais ninguém no mundo
function world({ type = 'clear', torch = true, wood = 1000, crew = [] } = {}) {
  const w = createWorld(1);
  for (const c of w.clans) c.style = null;
  w.units = [];
  w.folk = [];
  w.weather = { type, until: Infinity };
  for (const r of w.rel.flat()) if (r) r.state = 'war';
  for (const t of w.towns) t.cd = 1e9;
  const [home] = townsOf(w, 1), far = (c) => Math.min(...w.towns.map((t) => Math.hypot(t.x - c.lx, t.y - c.ly)));
  const at = w.map.coast[home.region].filter((c) => w.map.tiles[c.ly * W + c.lx] === SAND).reduce((a, b) => (far(b) > far(a) ? b : a));
  const boat = () => Object.assign(spawn(w, 'ship', 1, at.wx + 0.5, at.wy + 0.5), { cd: 1e9 });
  const archer = (kind = 'skadi') => Object.assign(spawn(w, kind, 0, at.lx + 0.5, at.ly + 0.5), { torch });
  const ship = boat();
  for (const kind of crew) board(w, ship, kind);
  w.clans[0].stock.timber = wood;
  return { w, ship, boat, archer, home, clan: w.clans[0] };
}
function board(w, ship, kind) {
  const u = spawn(w, kind, ship.owner, 5, 5);
  w.units.pop();
  ship.cargo.push(Object.assign(u, { aboard: ship }));
  return u;
}
const run = (w, s, until = () => false) => { for (let i = 0; i < Math.round(s / DT) && !until(); i++) tick(w); };
const events = (w, type) => w.events.filter((e) => e.type === type);
const shots = (w) => events(w, 'arrow').length;

test('uma flecha custa 12 de madeira, acende o drakkar por 12 s e não fere no impacto', () => {
  const { w, ship, archer, clan } = world(), u = archer();
  run(w, 5, () => w.arrows.length);
  assert.ok(Math.abs(clan.stock.timber - (1000 - timber)) < 1, `${clan.stock.timber}`);
  assert.deepEqual([w.arrows[0].lit, w.arrows[0].dmg], [true, 0]);
  run(w, 5, () => ship.fire);
  assert.ok(Math.abs(ship.fire - max) < 0.1);
  assert.equal(ship.hp, ship.maxHp - FIRE.dmg, 'só o primeiro segundo de fogo');
  assert.equal(ship.arson, u.owner);
  assert.deepEqual(events(w, 'blaze').map((e) => e.target), [ship]);
  assert.ok(events(w, 'hit').every((e) => e.from.fire));
});

for (const [n, secs, hull, each] of [[0, 12, 120, 0], [4, 4, 40, 16], [10, 2, 20, 8]]) for (const type of ['clear', 'wind']) {
  test(`com ${n} a bordo queima ${secs} s (${type})`, () => {
    const { w, ship } = world({ type, crew: Array(n).fill('axe') });
    run(w, 0.35);
    ignite(w, ship, 0);
    const from = w.time;
    run(w, 20, () => !ship.fire);
    assert.ok(Math.abs(w.time - from - secs) < 0.11, `${w.time - from}`);
    assert.equal(ship.maxHp - ship.hp, hull);
    assert.deepEqual(ship.cargo.map((u) => u.maxHp - u.hp), Array(n).fill(each));
  });
}

test('o Ragnarök não aumenta o dano no casco', () => {
  const { w, ship } = world();
  Object.assign(w, { doom: true, doomAt: -480 });
  ignite(w, ship, 0);
  run(w, 20, () => !ship.fire);
  assert.equal(ship.maxHp - ship.hp, 120);
});

test('a chuva apaga o drakkar e não deixa acender', () => {
  const { w, ship } = world();
  ignite(w, ship, 0);
  w.weather.type = 'rain';
  run(w, 1.2);
  assert.equal(ship.fire, 0);
  ignite(w, ship, 0);
  assert.equal(ship.fire, 0);
});

test('sem o Fogo, sem madeira ou na chuva não atira, e a ordem recusada não abre guerra', () => {
  for (const [set, why] of [[{ torch: false }, /Ligue o Fogo/], [{ wood: 5 }, /madeira/], [{ type: 'rain' }, /chuva/]]) {
    const { w, ship, archer } = world(set), u = archer(), rel = w.rel[0][1];
    run(w, 3);
    assert.equal(shots(w), 0);
    rel.state = 'neutral';
    assert.match(orderAttack(w, [u], ship), why);
    assert.deepEqual([rel.state, u.order], ['neutral', null]);
  }
});

test('ordem possível contra drakkar de clã neutro abre a guerra; no grupo, quem não pode fica de fora', () => {
  const { w, ship, archer } = world(), u = archer(), off = archer(), bow = archer('bow');
  off.torch = false;
  w.rel[0][1].state = 'neutral';
  assert.equal(orderAttack(w, [off, u, bow], ship), null);
  assert.equal(w.rel[0][1].state, 'war');
  assert.deepEqual([off, u, bow].map((v) => v.order?.type), [undefined, 'attack', 'attack']);
});

test('várias guardas gastam uma flecha só por drakkar e escolhem outro alvo sozinhas', () => {
  const { w, ship, boat, archer, clan } = world();
  for (let i = 0; i < 3; i++) archer();
  run(w, 4);
  assert.equal(shots(w), 1);
  assert.ok(clan.stock.timber > 1000 - timber - 1);
  const other = boat();
  run(w, 4);
  assert.equal(shots(w), 2);
  assert.ok(ship.fire && other.fire);
});

test('a tropa em terra vira alvo enquanto o drakkar queima', () => {
  const { w, ship, archer } = world(), u = archer();
  ignite(w, ship, 0);
  const foe = Object.assign(spawn(w, 'shield', 1, u.x, u.y), { cd: 1e9 });
  run(w, 5, () => foe.hp < foe.maxHp);
  assert.ok(foe.hp < foe.maxHp);
  assert.ok(events(w, 'arrow').length && !w.arrows.some((a) => a.lit));
});

test('com ordem de atacar, espera o fogo acabar e atira de novo até afundar', () => {
  const { w, ship, archer } = world(), u = archer();
  assert.equal(orderAttack(w, [u], ship), null);
  run(w, 5, () => ship.fire);
  run(w, 11);
  assert.equal(shots(w), 1);
  assert.equal(u.order.target, ship);
  run(w, 15, () => ship.hp <= 0);
  assert.equal(shots(w), 2);
  assert.ok(ship.hp <= 0);
  run(w, 0.1);
  assert.equal(u.order, null);
});

test('a ordem aceita um drakkar que já queima e não cai por falta de madeira enquanto ele arde', () => {
  const { w, ship, archer, clan } = world(), u = archer();
  ignite(w, ship, 0);
  assert.equal(orderAttack(w, [u], ship), null);
  clan.stock.timber = 0;
  run(w, 5);
  assert.deepEqual([u.order?.target, shots(w)], [ship, 0]);
  u.torch = false;
  tick(w);
  assert.equal(u.order, null);
});

test('arqueiro comum fere o drakkar e nunca o acende', () => {
  const { w, ship, archer, clan } = world();
  archer('bow');
  run(w, 5);
  assert.ok(ship.hp < ship.maxHp);
  assert.deepEqual([ship.fire, events(w, 'blaze').length, clan.stock.timber >= 1000], [0, 0, true]);
});

test('contra cidade, torre e tropa a flecha da Guarda Skadi é a comum', () => {
  const { w, home, ship, archer, clan } = world(), [tower] = towersOf(w, home);
  ship.hp = 0;
  Object.assign(tower, { level: 1, hp: TOWERS[0].hp, cd: 1e9 });
  const foe = Object.assign(spawn(w, 'shield', 1, home.x, home.y + 6), { cd: 1e9 });
  for (const t of [foe, home, tower]) {
    const u = Object.assign(archer(), { x: home.x, y: home.y + 6, home: { x: home.x, y: home.y + 6 } }), { hp } = t;
    orderAttack(w, [u], t);
    run(w, 12, () => t.hp < hp);
    assert.ok(t.hp < hp, t.kind);
    assert.ok(!t.fire);
    foe.hp = 0;
    orderStop([u]);
    u.hp = 0;
  }
  assert.ok(clan.stock.timber >= 1000);
});

test('quem morre a bordo sai do drakkar, conta como baixa e morre onde o barco está', () => {
  const { w, ship, clan } = world({ crew: ['axe', 'axe'] }), [weak, strong] = ship.cargo;
  Object.assign(weak, { hp: 4, loot: 30, robbed: 2 });
  const { silver } = w.clans[2];
  w.clans[0].faith = w.clans[1].faith = 0;
  ignite(w, ship, 0);
  run(w, 1.1);
  assert.deepEqual(ship.cargo, [strong]);
  assert.deepEqual([clan.stats.kills, w.clans[1].stats.lost], [1, 1]);
  assert.ok(clan.faith >= 1 && w.clans[1].faith >= 1);
  assert.ok(w.clans[2].silver >= silver + 30);
  assert.deepEqual(events(w, 'death').map((e) => [e.unit, e.x, e.y]), [[weak, ship.x, ship.y]]);
});

test('drakkar que afunda queimando leva a tripulação uma vez só e deixa a prata boiando', () => {
  const { w, ship, clan } = world({ crew: ['axe', 'axe', 'axe'] }), crew = ship.cargo.slice();
  crew[0].hp = 1;
  Object.assign(ship, { hp: 5, loot: 40, robbed: 0 });
  ignite(w, ship, 0);
  tick(w);
  run(w, 1);
  assert.ok(ship.hp <= 0 && !w.units.includes(ship));
  assert.ok(crew.every((u) => u.hp <= 0));
  assert.deepEqual([clan.stats.kills, w.clans[1].stats.lost], [4, 4]);
  assert.equal(w.chests[0].silver, 40);
});

test('drakkar em chamas segue queimando igual na partida salva', () => {
  const { w, ship, archer } = world({ crew: ['axe'] });
  orderAttack(w, [archer()], ship);
  run(w, 5, () => ship.fire);
  run(w, 1.3);
  const { w: v } = unpack(structuredClone(pack({ w })));
  for (const x of [w, v]) run(x, 15);
  assert.deepEqual(pack({ w: v }), pack({ w }));
  assert.equal(noFlame(v, v.units.find((u) => u.type === 'skadi')), null);
});
