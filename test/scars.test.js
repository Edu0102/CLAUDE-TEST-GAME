import test from 'node:test';
import assert from 'node:assert/strict';
import { STUCK_MAX, wear, stick, stuck } from '../src/scars.js';
import { createWorld, spawn, tick, townsOf, orderAttack, maxHp } from '../src/sim.js';

test('o estrago cresce a cada quarto de vida perdido', () => {
  assert.deepEqual([1, 0.75, 0.74, 0.5, 0.49, 0.25, 0.1].map(wear), [0, 0, 1, 1, 2, 2, 3]);
});

test('o conserto arranca as flechas da última para a primeira', () => {
  const list = [];
  for (const f of [0.9, 0.8, 0.7]) stick(list, f, {});
  assert.equal(stuck(list, 0.7).length, 3);
  assert.deepEqual(stuck(list, 0.75).map((a) => a.frac), [0.9, 0.8]);
  assert.equal(stuck(list, 1).length, 0);
});

test('acima do limite a mais antiga dá lugar', () => {
  const list = [];
  for (let i = 0; i <= STUCK_MAX; i++) stick(list, 1 - i / 100, { i });
  assert.equal(list.length, STUCK_MAX);
  assert.equal(list[0].i, 1);
});

test('só flecha chega com o atirador em from.unit, que é como o desenho a reconhece', () => {
  for (const [type, arrow] of [['bow', true], ['axe', false]]) {
    const w = createWorld(1);
    for (const c of w.clans) c.style = undefined;
    w.units = [];
    w.weather = { type: 'clear', until: Infinity };
    for (const [a, b] of [[0, 1], [1, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: 0, warAt: null });
    const [t] = townsOf(w, 1);
    t.cd = 1e9;
    orderAttack(w, [spawn(w, type, 0, t.x, t.y + 3)], t);
    for (let i = 0; i < 100; i++) tick(w);
    const hits = w.events.filter((e) => e.type === 'hit' && e.target === t);
    assert.ok(hits.length && t.hp < maxHp(t));
    assert.ok(hits.every((e) => !!e.from.unit === arrow));
  }
});
