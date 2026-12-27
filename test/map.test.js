import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMap, idx } from '../src/map.js';
import { flowField, FAR } from '../src/path.js';

test('mesma semente gera o mesmo mapa', () => {
  assert.deepEqual(makeMap(7).tiles, makeMap(7).tiles);
  assert.notDeepEqual(makeMap(7).tiles, makeMap(8).tiles);
});

test('todo mapa é jogável: 7 ilhas, 12 cidades, portos ligados pelo mar', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const m = makeMap(seed);
    assert.equal(m.towns.length, 12, `cidades, semente ${seed}`);
    assert.equal(m.coast.length - 1, 7, `ilhas, semente ${seed}`);
    const d0 = m.towns[0].dock;
    const sea = flowField(m, 0, [[d0.wx, d0.wy]]);
    for (const t of m.towns) {
      assert.ok(t.region > 0 && t.dock, `porto de ${t.name}, semente ${seed}`);
      assert.notEqual(sea[idx(t.dock.wx, t.dock.wy)], FAR, `mar até ${t.name}, semente ${seed}`);
      const land = flowField(m, t.region, [[t.x, t.y + 2]]);
      assert.notEqual(land[idx(t.dock.lx, t.dock.ly)], FAR, `terra até o porto de ${t.name}, semente ${seed}`);
      assert.ok(t.plots.length >= 5, `lotes de ${t.name}: ${t.plots.length}, semente ${seed}`);
    }
    const isles = m.isles.filter(Boolean);
    assert.equal(isles.length, 7);
    assert.deepEqual(isles.filter((i) => i.home >= 0).map((i) => i.rich), [1, 1, 1, 1], 'ilhas natais iguais');
    assert.equal(new Set(isles.filter((i) => i.home >= 0).map((i) => i.kind)).size, 4);
    assert.deepEqual(isles.filter((i) => i.home < 0).map((i) => i.rich).sort(), [2, 2, 3]);
    for (const i of isles) assert.equal(m.region[idx(i.site.x - 1, i.site.y)], i.region, `canteiro na ilha certa, semente ${seed}`);
    for (const o of [0, 1, 2, 3]) assert.equal(m.towns.filter((t) => t.owner === o).length, 1);
  }
});
