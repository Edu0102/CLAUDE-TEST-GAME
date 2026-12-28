import test from 'node:test';
import assert from 'node:assert/strict';
import { CLANS, HOUSES, playAs } from '../src/config.js';
import { createWorld, spawn, tick, townsOf } from '../src/sim.js';
import { faithRate, ritesOf, altarOf, RITES } from '../src/rituals.js';
import { think } from '../src/ai.js';

test.afterEach(() => playAs('corvo'));

test('o clã escolhido fica com o jogador, com ritual e vantagens, e os rivais seguem com os três temperamentos', () => {
  for (const { id, devout } of HOUSES) {
    playAs(id);
    const w = createWorld(1);
    assert.equal(CLANS[0].id, id);
    assert.equal(new Set(CLANS.map((c) => c.id)).size, 4);
    assert.equal(w.clans[0].style, undefined);
    assert.deepEqual(w.clans.slice(1).map((c) => c.style).sort(), ['agressivo', 'defensivo', 'expansionista']);
    assert.deepEqual([0, 1, 2, 3].map((o) => ritesOf(o).at(-1)), CLANS.map((c) => c.id));
    assert.equal(!!altarOf(w, 0), !!devout);
    assert.equal(Math.round(faithRate(w, 0) * 60), devout ? 18 : 0);
    for (let i = 0; i < 200; i++) tick(w);
  }
  playAs('nada disso');
  assert.equal(CLANS[0].id, 'corvo');
});

test('o Corvo rival voa para defender a cidade atacada', () => {
  playAs('lobo');
  const w = createWorld(1), home = townsOf(w, 1)[0], far = w.towns.find((t) => t.region !== home.region && t.owner === -1);
  assert.equal(CLANS[1].id, 'corvo');
  w.units = [];
  far.owner = 1;
  Object.assign(w.towers.find((t) => t.owner === 1), { altar: true, level: 1, hp: 500 });
  w.clans[1].faith = 100;
  for (const [a, b] of [[0, 1], [1, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: 0, warAt: null });
  for (let i = 0; i < 6; i++) spawn(w, 'axe', 1, far.x + (i % 3), far.y + 3 + (i / 3 | 0));
  for (let i = 0; i < 4; i++) spawn(w, 'axe', 0, home.x + i, home.y + 3);
  think(w, 1);
  assert.deepEqual(w.rites.map((r) => [r.id, r.arg]), [['corvo', home]]);
  assert.equal(RITES.corvo.clan, 'corvo');
});
