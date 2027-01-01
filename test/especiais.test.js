import test from 'node:test';
import assert from 'node:assert/strict';
import { RARE, draw, feast } from '../src/especiais.js';
import { makeMap, rareOf, deposits } from '../src/map.js';
import { createWorld } from '../src/sim.js';
import { NEUTRAL, ROCK, SAND } from '../src/config.js';

const ids = Object.keys(RARE), day = (y, m, d) => new Date(y, m - 1, d);

test('em um dia comum, uma em cada quatro partidas tem ilha especial, e as raras são raras', () => {
  const n = 20000, count = { raras: 0, simbolos: 0, reais: 0 }, seen = new Set();
  for (let s = 0; s < n; s++) { const id = draw(s, day(2027, 5, 5)); if (id) { count[RARE[id].group]++; seen.add(id); } }
  for (const [group, odds] of [['raras', 1 / 50], ['simbolos', 1 / 15], ['reais', 1 / 6]]) assert.ok(Math.abs(count[group] / n - odds) < odds * 0.15, `${group} ${count[group] / n}`);
  assert.equal(seen.size, ids.length);
});

test('perto da data, a ilha dela aparece em uma de cada três partidas', () => {
  let n = 0;
  for (let s = 0; s < 6000; s++) if (draw(s, day(2027, 10, 31)) === 'abobora') n++;
  assert.ok(n / 6000 > 0.31 && n / 6000 < 0.37, n / 6000);
});

test('cada data traz a ilha certa, e a Páscoa muda com o ano', () => {
  for (const [y, m, d] of [[2024, 3, 31], [2025, 4, 20], [2026, 4, 5], [2027, 3, 28], [2028, 4, 16], [2038, 4, 25]]) {
    assert.equal(feast(day(y, m, d)), 'ovo', `${y}`);
    assert.equal(feast(day(y, m, d - 6)), 'ovo');
    assert.notEqual(feast(day(y, m, d + 1)), 'ovo');
  }
  for (const [m, d, id] of [[8, 8, 'gato'], [3, 20, 'yinyang'], [9, 22, 'yinyang'], [10, 31, 'abobora'], [12, 25, 'pinheiro'], [2, 14, 'coracao'], [6, 12, 'coracao'], [5, 5, undefined]]) assert.equal(feast(day(2027, m, d)), id, `${d}/${m}`);
});

test('a mesma semente no mesmo dia dá a mesma ilha', () => {
  for (let s = 0; s < 50; s++) assert.equal(draw(s, day(2027, 5, 5)), draw(s, new Date(2027, 4, 5, 23)));
});

for (const id of ids) test(`${RARE[id].name}: as cidades e o recurso ficam na ilha, com porto e sem dono`, () => {
  for (const seed of [3, 8]) {
    const m = makeMap(seed, undefined, id), rare = rareOf(m);
    assert.equal(rare.id, id);
    assert.equal(rare.spots.length, RARE[id].towns.length);
    const towns = rare.spots.map(([x, y]) => m.towns.find((t) => t.x === x && t.y === y));
    for (const t of towns) {
      assert.equal(t.owner, NEUTRAL);
      assert.ok(t.dock && t.plots.length >= 5);
    }
    const regions = new Set(towns.map((t) => t.region));
    assert.equal(regions.size, id === 'yinyang' ? 2 : 1);
    for (const r of regions) for (const { kind, site } of deposits(m.isles[r])) {
      assert.equal(kind, RARE[id].kind);
      assert.ok([-1, 3].some((dx) => m.region[site.y * 144 + site.x + dx] === r), 'dá para chegar ao recurso');
    }
  }
});

test('sem pedir, o mapa não tem ilha especial, e o mundo guarda qual saiu', () => {
  assert.equal(rareOf(createWorld(5).map), undefined);
  assert.equal(rareOf(structuredClone(createWorld(5, undefined, 'gato').map)).id, 'gato');
});

test('o mapa varia a ilha a cada semente, mas a serpente não perde o olho nem fecha a boca', () => {
  const shapes = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const m = makeMap(seed, undefined, 'jormungandr'), is = m.islands.find((i) => i.form === 'jormungandr'), r = m.towns.find((t) => t.x === rareOf(m).spots[0][0] && t.y === rareOf(m).spots[0][1]).region;
    const at = (x, y) => m.tiles[(is.y - 24 + y) * 144 + is.x - 22 + x];
    assert.ok([-1, 0, 1].some((a) => [-1, 0, 1].some((b) => at(17 + a, 5 + b) === ROCK)), `semente ${seed}: olho`);
    assert.ok(at(20, 24) < SAND || m.region[(is.y) * 144 + is.x - 2] !== r, `semente ${seed}: o meio do anel é mar`);
    shapes.add(Array.from({ length: 48 }, (_, y) => Array.from({ length: 44 }, (_, x) => +(at(x, y) >= SAND)).join('')).join());
  }
  assert.equal(shapes.size, 12);
});

test('as ilhas reais saem com o contorno verdadeiro em todo mapa', () => {
  for (const id of ids.filter((id) => RARE[id].group === 'reais')) for (const seed of [3, 8]) {
    const m = makeMap(seed, undefined, id), { art, towns: [[tx, ty]] } = RARE[id], [[x, y]] = rareOf(m).spots, land = m.towns.find((t) => t.x === x && t.y === y);
    const wrong = art.flatMap((row, b) => [...row].map((c, a) => c === '#' && m.tiles[(land.y - ty + b) * 144 + land.x - tx + a] < SAND)).filter(Boolean).length;
    assert.ok(wrong < 30, `${id}: ${wrong} tiles fora do contorno`); // só as ilhotinhas soltas do desenho somem
  }
});
