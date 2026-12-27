import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, spawn, townsOf } from '../src/sim.js';
import { createFog } from '../src/fog.js';

const setup = () => {
  const w = createWorld(1);
  w.units = [];
  return { w, fog: createFog(w), home: townsOf(w, 0)[0], far: townsOf(w, 1)[0] };
};

test('só o entorno do próprio clã começa à vista', () => {
  const { w, fog, home, far } = setup();
  assert.ok(fog.sees(home.x, home.y));
  assert.equal(fog.known(far.x, far.y), false);
  assert.equal(fog.look(far), null);
  assert.equal(fog.shows(spawn(w, 'axe', 1, far.tx + 0.5, far.ty + 3.5)), false);
});

test('cidade fora de vista fica como foi vista até alguém voltar', () => {
  const { w, fog, far } = setup();
  const scout = spawn(w, 'axe', 0, far.tx + 0.5, far.ty + 3.5);
  fog.update();
  assert.equal(fog.look(far), far);
  scout.hp = 0;
  fog.update();
  Object.assign(far, { owner: 2, level: 3 });
  assert.deepEqual([fog.sees(far.x, far.y), fog.known(far.x, far.y)], [false, true]);
  assert.deepEqual([fog.look(far).owner, fog.look(far).level, fog.look(far).real], [1, 0, far]);
  scout.hp = 10;
  fog.update();
  assert.equal(fog.look(far).owner, 2);
});

test('perder a própria cidade revela quem a tomou', () => {
  const { fog, home } = setup();
  home.owner = 3;
  fog.update();
  fog.update();
  assert.equal(fog.sees(home.x, home.y), false);
  assert.equal(fog.look(home).owner, 3);
});

test('visão na borda do mapa não vaza para o outro lado', () => {
  const { w, fog } = setup();
  spawn(w, 'ship', 0, 1.5, 0.5);
  fog.update();
  assert.ok(fog.sees(0.5, 0.5));
  assert.equal(fog.sees(143.5, 0.5), false);
  assert.equal(fog.sees(143.5, 1.5), false);
});
