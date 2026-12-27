import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, tick } from '../src/sim.js';

test('partida só de IAs termina com um vencedor', () => {
  const w = createWorld(3);
  w.clans[0].style = 'expansionista';
  while (w.winner === null && w.time < 45 * 60) {
    tick(w);
    w.events.length = 0;
    for (const u of w.units) assert.ok(Number.isFinite(u.x + u.y + u.hp));
  }
  assert.notEqual(w.winner, null);
});
