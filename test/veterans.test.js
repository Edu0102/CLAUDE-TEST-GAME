import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, UNITS } from '../src/config.js';
import { createWorld, tick, spawn, damage, setFocus, orderMove, townsOf } from '../src/sim.js';
import { DRILL, LOOKS, lookOf, nameOf, prowess, ranksOf } from '../src/veterans.js';

function calm() {
  const w = createWorld(1);
  for (const c of w.clans) c.style = null;
  w.units = [];
  return w;
}
const run = (w, s) => { for (let t = 0; t < s; t += DT) tick(w); };
const at = (w, o, type = 'axe') => { const t = townsOf(w, o)[0]; return spawn(w, type, o, t.tx + 0.5, t.ty + 3.5); };

test('abates promovem: 2 para Guerreiro, 5 para Veterano, com mais vida e dano', () => {
  const w = calm(), u = at(w, 0), base = UNITS.axe.hp;
  const slay = () => damage(w, at(w, 1), 1e4, u);
  slay();
  assert.equal(u.rank, 0);
  slay();
  assert.equal(u.rank, 1);
  assert.ok(Math.abs(u.maxHp - base * 1.1) < 1e-6 && Math.abs(u.hp - u.maxHp) < 1e-6);
  slay(); slay();
  assert.equal(u.rank, 1);
  slay();
  assert.equal(u.rank, 2);
  assert.ok(Math.abs(prowess(u) - 1.2) < 1e-9);
  assert.equal(ranksOf([u, at(w, 0)]), '1 veterano');
});

test('a flecha dá o abate ao arqueiro, em combate de verdade', () => {
  const w = calm(), a = at(w, 0, 'bow'), b = spawn(w, 'axe', 1, a.x + 3, a.y);
  w.rel[0][1].state = 'war';
  Object.assign(b, { hp: 1, cd: 1e6 });
  townsOf(w, 0)[0].cd = 1e6;
  run(w, 5);
  assert.ok(b.hp <= 0);
  assert.equal(a.kills, 1);
});

test('drakkar e tropa morta não ganham experiência', () => {
  const w = calm(), dead = at(w, 0), ship = spawn(w, 'ship', 0, 1, 1);
  dead.hp = 0;
  for (const u of [dead, ship]) for (let i = 0; i < 3; i++) damage(w, at(w, 1), 1e4, u);
  assert.deepEqual([dead.rank, ship.rank], [0, 0]);
});

test('treino só em cidade Militar, parada, e só até Guerreiro', () => {
  const w = calm(), t = townsOf(w, 0)[0], u = at(w, 0);
  run(w, 5);
  assert.equal(u.drill, 0);
  setFocus(t, 'mil');
  run(w, 5);
  assert.ok(u.drill >= 4);
  u.drill = DRILL - 1;
  u.hurt = w.time;
  run(w, 5);
  assert.equal(u.rank, 0, 'em combate não treina');
  run(w, 10);
  assert.equal(u.rank, 1);
  u.drill = DRILL * 5;
  run(w, 5);
  assert.equal(u.rank, 1);
});

test('rival recua o experiente muito ferido e não o recruta', () => {
  const w = createWorld(1), t = townsOf(w, 1)[0];
  w.units = [];
  const far = [];
  for (let dy = -20; dy <= 20; dy++) for (let dx = -20; dx <= 20; dx++) if (Math.hypot(dx, dy) > 13) far.push([t.tx + dx, t.ty + dy]);
  const isle = far.map(([x, y]) => spawn(w, 'axe', 1, x + 0.5, y + 0.5)).filter((u) => u.region === t.region);
  w.units = isle.slice(0, 2);
  const [vet, raw] = w.units;
  Object.assign(vet, { rank: 1, hp: 10 });
  raw.hp = 10;
  run(w, 3);
  assert.equal(vet.order?.rest, true);
  assert.ok(!raw.order?.rest);
});

test('marcas e nome variam por tropa, não mudam na partida e só vêm com a experiência', () => {
  const w = calm(), men = Array.from({ length: 400 }, () => at(w, 0));
  assert.ok(men.every((u) => lookOf(w, u) === 0 && nameOf(w, u) === null));
  for (const u of men) u.rank = 1;
  assert.ok(men.every((u) => nameOf(w, u) === null));
  const looks = men.map((u) => lookOf(w, u));
  assert.deepEqual([...new Set(looks)].sort((a, b) => a - b), Array.from({ length: LOOKS }, (_, i) => i));
  for (const u of men) u.rank = 2;
  assert.deepEqual(men.map((u) => lookOf(w, u)), looks, 'o veterano guarda o sorteio do guerreiro');
  const names = men.map((u) => nameOf(w, u));
  assert.ok(names.every((n) => /^\S+ \S+/.test(n) && !n.includes('undefined')) && new Set(names).size > 150);
  const again = structuredClone({ seed: w.seed, u: men[0] });
  assert.equal(nameOf(again, again.u), names[0]);
});
