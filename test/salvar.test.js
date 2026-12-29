import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setMode, tick } from '../src/sim.js';
import { pack, unpack, shapeOf } from '../src/partida.js';

const run = (w, seconds) => { for (const end = w.time + seconds; w.time < end && w.winner === null;) { tick(w); w.events.length = 0; } };
// structuredClone é a mesma cópia que o IndexedDB faz ao gravar
const reopen = (game) => unpack(structuredClone(pack(game)));

for (const [seed, mode, fog] of [[3, 'normal', false], [7, 'viking', true]]) test(`partida retomada segue igual à original (${mode})`, () => {
  const w = createWorld(seed);
  w.clans[0].style = 'expansionista';
  setMode(w, mode, fog);
  run(w, 300);
  const { w: again } = reopen({ w });
  run(w, 100);
  run(again, 100);
  assert.deepEqual(pack({ w: again }), pack({ w }));
});

test('grupos apontam para as tropas da partida retomada', () => {
  const w = createWorld(3);
  const saved = reopen({ w, groups: { 1: w.units.slice(0, 2) } });
  assert.equal(saved.groups[1][0], saved.w.units[0]);
  assert.notEqual(saved.w.units[0], w.units[0]);
});

test('a forma do mundo não depende do mapa, só da versão do jogo', () => {
  assert.equal(shapeOf(createWorld(3)), shapeOf(createWorld(8)));
  const w = createWorld(3);
  w.units[0].novo = 1;
  assert.notEqual(shapeOf(w), shapeOf(createWorld(3)));
});
