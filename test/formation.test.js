import test from 'node:test';
import assert from 'node:assert/strict';
import { spots } from '../src/path.js';
import { createWorld, spawn, tick, townsOf, orderFormation } from '../src/sim.js';

function army(n = 12, bows = 0, from = 3) {
  const w = createWorld(1);
  for (const c of w.clans) c.style = undefined;
  w.units = [];
  w.weather.until = Infinity;
  const t = townsOf(w, 0)[0];
  const men = spots(w.map, t.region, t.tx, t.ty + from, n).map(([x, y], i) => spawn(w, i < bows ? 'bow' : 'axe', 0, x + 0.5, y + 0.5));
  return { w, t, men };
}
const run = (w, s) => { for (let i = 0; i < s * 20; i++) tick(w); };

test('as tropas se espalham pelo traço, cada uma em um lugar, e ficam lá', () => {
  const { w, t, men } = army();
  const path = [[t.x - 6, t.y + 4], [t.x, t.y + 6], [t.x + 6, t.y + 4]];
  assert.equal(orderFormation(w, men, path), null);
  const slots = men.map((u) => ({ x: u.order.x, y: u.order.y }));
  assert.equal(new Set(slots.map((s) => `${s.x},${s.y}`)).size, 12);
  assert.ok(Math.max(...slots.map((s) => s.x)) - Math.min(...slots.map((s) => s.x)) > 11);
  run(w, 25);
  men.forEach((u, i) => assert.ok(Math.hypot(u.x - slots[i].x, u.y - slots[i].y) < 1, `tropa ${i} parou longe`));
});

test('traço curto forma fileiras, com os arcos atrás', () => {
  const { w, t, men } = army(12, 6, -3), y = t.ty + 3.5;
  assert.equal(orderFormation(w, men, [[t.x - 2, y], [t.x + 3, y]]), null);
  const back = (u) => y - u.order.y; // as tropas vêm do norte
  const bows = men.filter((u) => u.type === 'bow').map(back), axes = men.filter((u) => u.type === 'axe').map(back);
  assert.ok(Math.min(...bows) > Math.max(...axes) - 1e-6, `${bows} | ${axes}`);
});

test('recusa sem tropa em terra, traço curto e traço em outra ilha', () => {
  const { w, t, men } = army(3), far = w.towns.find((v) => v.region !== t.region);
  assert.match(orderFormation(w, [], [[0, 0], [5, 5]]), /em terra/);
  assert.match(orderFormation(w, men, [[t.x, t.y + 4]]), /Arraste/);
  assert.match(orderFormation(w, men, [[far.x, far.y + 3], [far.x + 3, far.y + 3]]), /na ilha/);
  assert.ok(men.every((u) => !u.order));
});

test('parte do traço na água vai para a terra, e quem está em outra ilha fica de fora', () => {
  const { w, t, men } = army(8), far = w.towns.find((v) => v.region !== t.region);
  const lone = spawn(w, 'axe', 0, far.x, far.y + 3), { dock } = t;
  const path = Array.from({ length: 21 }, (_, i) => [t.x + ((dock.wx - t.x) * i * 1.3) / 20, t.y + 3 + ((dock.wy - t.y - 3) * i * 1.3) / 20]);
  assert.match(orderFormation(w, [...men, lone], path), /^1 em outra ilha/);
  assert.equal(lone.order, null);
  for (const u of men) assert.equal(w.map.region[(u.order.y | 0) * 144 + (u.order.x | 0)], t.region);
});
