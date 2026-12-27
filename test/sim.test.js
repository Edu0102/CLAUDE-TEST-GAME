import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, UNITS } from '../src/config.js';
import {
  createWorld, tick, spawn, orderMove, orderAttack, orderBoard, orderStop, recruit, cancelRecruit, setFocus, maxHp, townsOf, popCap, popUsed, income, costOf,
} from '../src/sim.js';

// mundo sem IA e sem tropas, para testar uma regra por vez
function quiet(seed = 1) {
  const w = createWorld(seed);
  for (const c of w.clans) c.style = null;
  w.units = [];
  for (const r of w.rel.flat()) if (r) r.state = 'war';
  return w;
}
const run = (w, seconds, until = () => false) => {
  for (let t = 0; t < seconds; t += DT) { tick(w); if (until()) return true; }
  return until();
};
const at = (w, type, owner, town, dx = 0) => spawn(w, type, owner, town.tx + dx + 0.5, town.ty + 3.5);

test('cidade cresce sozinha até Fortaleza', () => {
  const w = quiet(), t = townsOf(w, 0)[0];
  run(w, 700, () => t.level === 3);
  assert.equal(t.level, 3);
});

test('triângulo de tropas: quem tem vantagem vence o duelo', () => {
  for (const type of ['axe', 'spear', 'bow']) {
    const w = quiet(), t = townsOf(w, 0)[0];
    for (const town of w.towns) { town.cd = 1e9; }
    const a = at(w, type, 1, t, -1), b = at(w, UNITS[type].beats, 2, t, 1);
    a.hurt = b.hurt = 1e9;
    run(w, 60, () => a.hp <= 0 || b.hp <= 0);
    assert.ok(a.hp > 0 && b.hp <= 0, `${type} deveria vencer ${b.type}`);
  }
});

test('ordem para outra ilha: sem navio avisa, com navio atravessa sozinha', () => {
  const w = quiet(), home = townsOf(w, 0)[0], goal = townsOf(w, 1)[0];
  const troops = Array.from({ length: 12 }, (_, i) => at(w, 'axe', 0, home, (i % 5) - 2));
  assert.match(orderMove(w, troops, goal.tx, goal.ty + 5), /drakkar/);
  for (let i = 0; i < 2; i++) spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
  goal.cd = 1e9;
  assert.equal(orderMove(w, troops, goal.tx, goal.ty + 5), null);
  assert.ok(run(w, 200, () => troops.every((u) => !u.aboard && u.region === goal.region)), 'todas desembarcam');
});

test('embarque respeita a capacidade e quem sobra fica em terra', () => {
  const w = quiet(), home = townsOf(w, 0)[0];
  const troops = Array.from({ length: 13 }, (_, i) => at(w, 'spear', 0, home, (i % 5) - 2));
  const ship = spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
  assert.match(orderBoard(w, troops, ship), /3 ficaram/);
  run(w, 90);
  assert.equal(ship.cargo.length, 10);
  assert.equal(w.units.length, 4);
});

test('navio afundado leva a tropa junto', () => {
  const w = quiet(), home = townsOf(w, 0)[0];
  const u = at(w, 'axe', 0, home);
  const ship = spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
  orderBoard(w, [u], ship);
  assert.ok(run(w, 60, () => ship.cargo.length === 1));
  ship.hp = 1;
  const foe = spawn(w, 'ship', 1, ship.x + 2, ship.y);
  assert.ok(run(w, 30, () => ship.hp <= 0) && foe.hp > 0);
  assert.equal(u.hp, 0);
  assert.equal(w.clans[0].stats.lost, 2);
});

test('conquista troca o dono, limpa a fila e derruba clã sem cidades', () => {
  const w = quiet(), t = townsOf(w, 1)[0];
  recruit(w, t, 'axe');
  const orphan = at(w, 'bow', 1, townsOf(w, 0)[0], 30);
  t.hp = 5;
  orderAttack(w, [at(w, 'axe', 0, t)], t);
  assert.ok(run(w, 20, () => t.owner === 0));
  assert.deepEqual([t.queue.length, t.level, w.clans[1].alive, orphan.hp], [0, 0, false, 0]);
});

test('último clã de pé vence', () => {
  const w = quiet();
  for (const o of [1, 2, 3]) {
    const t = townsOf(w, o)[0];
    t.hp = 1;
    orderAttack(w, [at(w, 'axe', 0, t)], t);
  }
  assert.ok(run(w, 30, () => w.winner !== null));
  assert.equal(w.winner, 0);
});

test('recrutar cobra, cancelar devolve, foco preserva a proporção de vida', () => {
  const w = quiet(), t = townsOf(w, 0)[0];
  assert.equal(recruit(w, t, 'axe'), null);
  assert.equal(w.clans[0].silver, 160);
  cancelRecruit(w, t, 0);
  assert.equal(w.clans[0].silver, 200);
  w.clans[0].silver = 10;
  assert.match(recruit(w, t, 'axe'), /Prata/);
  t.hp = maxHp(t) / 2;
  setFocus(t, 'def');
  assert.equal(t.hp, maxHp(t) / 2);
  setFocus(t, 'eco');
  assert.equal(t.hp, maxHp(t) / 2);
});

test('ordens em fila são cumpridas e parar esvazia a fila', () => {
  const w = quiet(), t = townsOf(w, 0)[0], u = at(w, 'axe', 0, t);
  orderMove(w, [u], t.tx + 3, t.ty + 2);
  orderMove(w, [u], t.tx - 3, t.ty + 2, { queue: true });
  assert.equal(u.queue.length, 1);
  run(w, 20);
  assert.ok(Math.abs(u.x - (t.tx - 2.5)) < 1, `parou em ${u.x - t.tx}`);
  orderMove(w, [u], t.tx + 3, t.ty + 2);
  orderMove(w, [u], t.tx, t.ty + 2, { queue: true });
  orderStop([u]);
  assert.deepEqual([u.order, u.queue.length], [null, 0]);
});

test('tropas mandadas a uma cidade enfrentam os guardas antes', () => {
  const w = quiet(), t = w.towns.find((v) => v.owner === -1);
  t.cd = 1e9;
  const guard = at(w, 'spear', -1, t);
  orderAttack(w, [at(w, 'axe', 0, t, 2), at(w, 'axe', 0, t, 3)], t);
  assert.ok(run(w, 20, () => guard.hp <= 0));
  assert.equal(t.owner, -1);
  assert.ok(run(w, 60, () => t.owner === 0), 'depois tomam a cidade');
});

test('exército cheio ainda consegue construir drakkar', () => {
  const w = quiet(), t = townsOf(w, 0)[0];
  while (popUsed(w, 0) < popCap(w, 0)) at(w, 'axe', 0, t);
  w.clans[0].silver = 1000;
  assert.match(recruit(w, t, 'axe'), /espaço/);
  assert.equal(recruit(w, t, 'ship'), null);
});

test('recurso da ilha rende na proporção das cidades e muda com a conquista', () => {
  const w = quiet();
  const mine = w.map.isles.find((i) => i?.kind === 'silver' && i.home >= 0), me = mine.home;
  const free = w.towns.find((t) => t.region === mine.region && t.owner === -1);
  assert.equal(w.clans[me].bonus.silver, 0.5);
  const before = income(w, me);
  free.hp = 1;
  orderAttack(w, [at(w, 'axe', me, free)], free);
  assert.ok(run(w, 20, () => free.owner === me));
  assert.equal(w.clans[me].bonus.silver, 1);
  assert.ok(income(w, me) > before + 0.45);
  const port = townsOf(w, 0)[0], full = costOf(w, port, 'ship');
  w.clans[0].bonus.timber += 2;
  assert.ok(costOf(w, port, 'ship') < full);
  assert.equal(costOf(w, port, 'axe'), 40);
});
