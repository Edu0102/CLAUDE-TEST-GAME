import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setMode, spawn, tick, townsOf, orderAttack, maxHp } from '../src/sim.js';
import { build, towersOf, TOWERS } from '../src/towers.js';
import { makeMap, idx } from '../src/map.js';

// mundo parado: sem rivais pensando nem tropas
function calm(seed = 1) {
  const w = createWorld(seed);
  for (const c of w.clans) c.style = undefined;
  w.units = [];
  Object.assign(w.clans[0], { silver: 5000 });
  w.clans[0].stock.timber = 5000;
  return w;
}
const run = (w, s) => { for (let i = 0; i < s * 20; i++) tick(w); };
const raise = (w, t, level) => { while (t.level < level) { assert.equal(build(w, t), null); run(w, TOWERS[t.level].time + 0.1); } };
const war = (w, a, b) => { for (const [x, y] of [[a, b], [b, a]]) Object.assign(w.rel[x][y], { state: 'war', since: 0, warAt: null }); };

test('toda cidade tem dois lugares de torre alcançáveis, em qualquer mapa', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const m = makeMap(seed);
    for (const t of m.towns) {
      assert.equal(t.pads.length, 2);
      for (const [x, y] of t.pads) {
        assert.ok(Math.hypot(x + 0.5 - t.x, y + 0.5 - t.y) >= 6, `perto demais, semente ${seed}`);
        for (const a of [0, 1]) for (const b of [0, 1]) assert.equal(m.blocked[idx(x + a, y + b)], 1);
        for (let d = -1; d <= 2; d++) for (const [i, j] of [[d, -1], [d, 2], [-1, d], [2, d]]) assert.equal(m.region[idx(x + i, y + j)], t.region, `cercado, semente ${seed}`);
      }
    }
  }
});

test('construir cobra prata e madeira, leva tempo e só uma por vez na cidade', () => {
  const w = calm(), [a, b] = towersOf(w, townsOf(w, 0)[0]), c = w.clans[0];
  c.stock.timber = 39;
  assert.equal(build(w, a), 'Recursos insuficientes');
  c.stock.timber = 200;
  const silver = c.silver;
  assert.equal(build(w, a), null);
  assert.deepEqual([silver - c.silver, c.stock.timber], [160, 160]);
  assert.match(build(w, b), /já tem uma torre em obra/);
  run(w, 19);
  assert.equal(a.level, 0);
  run(w, 1.1);
  assert.equal(a.level, 1);
  assert.equal(Math.round(a.hp), TOWERS[0].hp);
  c.stock.timber = 5000;
  raise(w, a, 3);
  assert.equal(Math.round(a.hp), TOWERS[2].hp);
  assert.equal(build(w, a), 'Torre já no nível máximo');
});

test('a torre pronta atira em inimigos; em obra, não', () => {
  const w = calm(), t = towersOf(w, townsOf(w, 0)[0])[0];
  war(w, 0, 1);
  build(w, t);
  const shots = () => w.events.filter((e) => e.type === 'arrow' && e.x === t.x && e.y === t.y).length;
  const foe = spawn(w, 'axe', 1, t.x, t.y + 2);
  Object.assign(foe, { hp: 1e6, maxHp: 1e6, cd: 1e6 });
  run(w, 5);
  assert.equal(shots(), 0);
  run(w, 20);
  assert.ok(shots() > 2);
});

test('tropas derrubam a torre e a base volta a ficar livre', () => {
  const w = calm(), t = towersOf(w, townsOf(w, 0)[0])[0];
  war(w, 0, 1);
  raise(w, t, 1);
  const men = Array.from({ length: 12 }, () => spawn(w, 'axe', 1, t.x, t.y + 1.5));
  orderAttack(w, men, t);
  run(w, 15);
  assert.deepEqual([t.level, t.hp, t.work], [0, 0, 0]);
  assert.ok(w.events.some((e) => e.type === 'razed'));
  assert.equal(build(w, t), null);
});

test('quem toma a cidade herda as torres um nível abaixo; as de nível 1 caem', () => {
  const w = calm(), town = townsOf(w, 0)[0], [a, b] = towersOf(w, town);
  war(w, 0, 1);
  raise(w, a, 2);
  raise(w, b, 1);
  // outra cidade mantém o clã vivo
  w.towns.find((t) => t.owner === -1).owner = 0;
  town.hp = 1;
  const men = [spawn(w, 'axe', 1, town.x, town.y + 2)];
  orderAttack(w, men, town);
  run(w, 3);
  assert.equal(town.owner, 1);
  assert.deepEqual([a.level, a.owner, b.level, b.hp], [1, 1, 0, 0]);
  assert.ok(a.hp < maxHp(a));
});

test('torre abre a névoa e a do inimigo fica na memória', () => {
  const w = calm(), t = towersOf(w, townsOf(w, 0)[0])[0];
  setMode(w, 'normal', true);
  const seen = () => w.fog[0].state.reduce((n, v) => n + (v === 2), 0);
  const before = seen();
  raise(w, t, 1);
  assert.ok(seen() > before);
  assert.equal(w.fog[1].look(t), null);
  const spy = spawn(w, 'axe', 1, t.x, t.y + 3);
  run(w, 0.4);
  assert.equal(w.fog[1].look(t).level, 1);
  w.units = w.units.filter((u) => u !== spy);
  raise(w, t, 2);
  assert.equal(w.fog[1].look(t).level, 1);
});
