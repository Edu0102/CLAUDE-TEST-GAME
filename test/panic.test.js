import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, spawn, tick, townsOf, orderMove } from '../src/sim.js';
import { PANIC } from '../src/panic.js';
import { nearestCoast } from '../src/map.js';

// mundo parado com a cidade do clã 1 sempre em chamas; quem ateou foi o clã 0
function world(type = 'clear') {
  const w = createWorld(1);
  for (const c of w.clans) c.style = undefined;
  w.units = [];
  w.weather = { type, until: Infinity };
  const [t] = townsOf(w, 1);
  Object.assign(t, { cd: 1e9, fire: 20, arson: 0, level: 3, hp: 1500 });
  return { w, t };
}
const run = (w, t, s, each) => { for (let i = 0; i < s * 20; i++) { if (t.fire) { t.fire = 20; t.hp = 1500; } tick(w); each?.(); } };
const near = (w, t, rank = 0) => Object.assign(spawn(w, 'axe', 1, t.x, t.y + 2), { rank });

test('pânico: só pega fogo quem fica muito tempo perto; de longe ou na chuva, não', () => {
  const { w, t } = world();
  const close = near(w, t), far = spawn(w, 'axe', 1, t.x, t.y + 6);
  let first = 0;
  run(w, t, 60, () => { if (!first && close.blaze > 0) first = w.time; assert.ok(!(far.blaze > 0)); });
  assert.ok(first >= PANIC.hold);
  const wet = world('rain'), u = near(wet.w, wet.t);
  run(wet.w, wet.t, 40);
  assert.ok(!u.blaze && u.hp === u.maxHp);
});

test('pânico: em chamas perde vida, larga as ordens e depois volta a elas', () => {
  const { w, t } = world(), u = near(w, t);
  u.blaze = PANIC.lasts;
  t.fire = 0;
  orderMove(w, [u], t.x, t.y + 6);
  const { order } = u, dirs = new Set();
  let [x, y] = [u.x, u.y];
  run(w, t, PANIC.lasts - 0.5, () => { dirs.add(Math.round(Math.atan2(u.y - y, u.x - x))); [x, y] = [u.x, u.y]; });
  assert.ok(u.blaze > 0 && u.order === order);
  assert.ok(dirs.size > 2, 'recruta troca de direção');
  run(w, t, 1);
  assert.equal(u.blaze, 0);
  assert.equal(u.hp, u.maxHp - PANIC.lasts * PANIC.dmg);
  run(w, t, 15);
  assert.ok(Math.hypot(u.x - order.x, u.y - order.y) < 1);
});

test('pânico: experiente corre para a água e se apaga antes', () => {
  const { w, t } = world(), c = nearestCoast(w.map, t.region, t.x, t.y);
  const u = Object.assign(spawn(w, 'axe', 1, t.x, t.y + 2), { rank: 1, blaze: PANIC.lasts });
  const from = Math.hypot(u.x - c.lx, u.y - c.ly);
  let splash = null;
  run(w, t, PANIC.lasts, () => { if (!splash && w.events.some((e) => e.type === 'splash')) splash = { x: u.x, y: u.y, hp: u.hp }; });
  assert.ok(splash, `não chegou à água, a ${from.toFixed(1)} tiles`);
  assert.ok(w.map.coast[t.region].some((s) => Math.hypot(s.lx + 0.5 - splash.x, s.ly + 0.5 - splash.y) < 2.6));
  assert.ok(splash.hp > u.maxHp - PANIC.lasts * PANIC.dmg);
});

test('pânico: queimar no próprio fogo não vira abate do clã', () => {
  const { w, t } = world();
  const mine = Object.assign(spawn(w, 'axe', 0, t.x, t.y + 2), { heat: PANIC.hold, hp: 3 });
  w.rng = () => 0;
  run(w, t, 3);
  assert.ok(mine.hp <= 0);
  assert.equal(w.clans[0].stats.kills, 0);
  assert.equal(w.clans[0].stats.lost, 1);
});
