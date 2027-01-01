import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMap, idx, unfairness, deposits, SHAPES } from '../src/map.js';
import { flowField, overWater, FAR } from '../src/path.js';

test('mesma semente gera o mesmo mapa', () => {
  assert.deepEqual(makeMap(7).tiles, makeMap(7).tiles);
  assert.notDeepEqual(makeMap(7).tiles, makeMap(8).tiles);
});

// confere um mapa: ilhas separadas, portos ligados pelo mar e começo justo
function check(seed, form) {
  const m = makeMap(seed, form);
  const n = m.islands.length;
  const islets = m.islands.filter((i) => i.form === 'ilhota');
  assert.ok(n - islets.length >= 6 && n - islets.length <= 9, `${n} ilhas, semente ${seed}`);
  assert.equal(m.coast.length - 1, n, `ilhas grudadas, semente ${seed}`);
  assert.ok(unfairness(m.islands).every((d) => d <= 10), `começo injusto, semente ${seed}: ${unfairness(m.islands)}`);
  // ilhotas: nenhuma ou duas, sem cidade, com um recurso de uma estrela e a mais próxima a distância parecida para os quatro clãs
  assert.ok([0, 2].includes(islets.length));
  const sea = (a, b) => Math.min(...a.lobes.flatMap((p) => b.lobes.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) - p[2] - q[2])));
  const reach = m.islands.filter((i) => i.owner >= 0).map((h) => Math.min(...islets.map((i) => sea(h, i))));
  if (islets.length) assert.ok(Math.max(...reach) - Math.min(...reach) <= 15, `ilhotas injustas, semente ${seed}: ${reach}`);
  const bare = m.isles.filter((i) => i && !m.towns.some((t) => t.region === i.region));
  assert.equal(bare.length, islets.length);
  assert.ok(bare.every((i) => i.rich === 1 && !i.more.length));
  assert.equal(new Set(m.towns.map((t) => t.name)).size, m.towns.length, `nomes, semente ${seed}`);
  assert.ok(m.towns.every((t) => t.name), `cidade sem nome, semente ${seed}`);
  const d0 = m.towns[0].dock;
  const water = flowField(m, 0, [[d0.wx, d0.wy]]);
  for (const t of m.towns) {
    assert.ok(t.region > 0 && t.dock, `porto de ${t.name}, semente ${seed}`);
    assert.notEqual(water[idx(t.dock.wx, t.dock.wy)], FAR, `mar até ${t.name}, semente ${seed}`);
    const land = flowField(m, t.region, [[t.x, t.y + 2]]);
    assert.notEqual(land[idx(t.dock.lx, t.dock.ly)], FAR, `terra até o porto de ${t.name}, semente ${seed}`);
    assert.ok(t.plots.length >= 5, `lotes de ${t.name}: ${t.plots.length}, semente ${seed}`);
  }
  const isles = m.isles.filter(Boolean);
  assert.equal(isles.length, n);
  for (const i of isles.filter((x) => x.home >= 0)) assert.equal(m.towns.filter((t) => t.region === i.region).length, 2);
  assert.deepEqual(isles.filter((i) => i.home >= 0).map((i) => i.rich), [1, 1, 1, 1], 'ilhas natais iguais');
  assert.equal(new Set(isles.filter((i) => i.home >= 0).map((i) => i.kind)).size, 4);
  const homes = m.islands.filter((i) => i.owner >= 0);
  assert.ok(homes.every((i) => i.form === homes[0].form && i.r === homes[0].r), `ilhas natais de formas diferentes, semente ${seed}`);
  const rich = isles.filter((i) => i.home < 0).map((i) => i.rich);
  assert.ok(rich.filter((r) => r === 3).length === 1 && rich.every((r) => r >= 1), 'uma só ilha é a mais rica');
  for (const i of isles) for (const { site } of deposits(i)) assert.equal(m.region[idx(site.x - 1, site.y)], i.region, `canteiro na ilha certa, semente ${seed}`);
  // da grande, uma por mapa: três cidades e dois recursos diferentes
  const big = m.islands.filter((i) => i.form === 'grande'), full = isles.filter((i) => i.more.length);
  assert.ok(big.length <= 1 && full.length === big.length);
  for (const i of full) { assert.equal(m.towns.filter((t) => t.region === i.region).length, 3); assert.notEqual(i.more[0].kind, i.kind); }
  for (const o of [0, 1, 2, 3]) assert.equal(m.towns.filter((t) => t.owner === o).length, 1);
  return m;
}

test('todo mapa é jogável e justo: 6 a 9 ilhas com cidade e até duas ilhotas, separadas, portos ligados pelo mar', () => {
  const counts = new Set(), forms = new Set();
  for (let seed = 1; seed <= 60; seed++) { const m = check(seed); counts.add(m.islands.length); for (const i of m.islands) forms.add(i.form); }
  assert.ok(counts.size >= 3, 'número de ilhas varia');
  assert.deepEqual([...forms].sort(), Object.keys(SHAPES).sort(), 'todas as formas aparecem');
});

test('cada formato, sozinho, também dá mapas jogáveis', () => {
  for (const form of Object.keys(SHAPES).filter((f) => f !== 'grande' && f !== 'ilhota')) for (let seed = 1; seed <= 8; seed++) check(seed, form);
});

test('quem está na outra margem do fiorde fica longe, e quem está ao lado, não', () => {
  const m = makeMap(4, 'fiorde'), home = m.islands[0], [a, b] = m.towns.filter((t) => t.region === m.towns[0].region);
  assert.equal(home.form, 'fiorde');
  assert.equal(overWater(m, a, b), true);
  assert.equal(overWater(m, a, { x: a.x + 3, y: a.y + 3 }), false);
});

test('semente sem lugar para tudo ainda gera um mapa, sempre o mesmo', () => {
  for (const seed of [125, 153]) {
    assert.equal(makeMap(seed).towns.every((t) => t.pads.length === 2), true);
    assert.deepEqual(makeMap(seed).tiles, makeMap(seed).tiles);
  }
});
