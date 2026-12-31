import test from 'node:test';
import assert from 'node:assert/strict';
import { W, H, FOREST, GRASS, NEUTRAL } from '../src/config.js';
import { createWorld, spawn, tick, townsOf } from '../src/sim.js';
import { FIRE, ignite, kindleTree, orderBurn, wooded } from '../src/fire.js';
import { towersOf, TOWERS } from '../src/towers.js';
import { HALL } from '../src/hall.js';
import { pack, unpack } from '../src/partida.js';

// mapa sem árvores, salvo as pedidas na ilha da cidade 1: cada par é a distância à direita e abaixo de um canto livre
function world(type, trees) {
  const w = createWorld(1);
  for (const c of w.clans) c.style = undefined;
  w.units = [];
  w.folk = [];
  w.weather = { type, until: Infinity };
  for (const [a, b] of [[0, 1], [1, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: 0, warAt: null });
  for (const t of w.towns) t.cd = 1e9;
  const [t] = townsOf(w, 1), T = w.map.tiles;
  for (let i = 0; i < T.length; i++) if (T[i] === FOREST) T[i] = GRASS;
  // um trecho de 8 por 5 tiles só de terra firme, sem picos por perto
  const flat = (o) => Array.from({ length: 40 }, (_, k) => o + (k % 8) + Math.floor(k / 8) * W).every((i) => w.map.region[i] === t.region && w.cover[i] !== 2);
  const o = T.findIndex((_, i) => flat(i)), at = trees.map(([x, y]) => o + y * W + x);
  for (const i of at) { T[i] = FOREST; w.cover[i] = 1; }
  return { w, t, at, clan: w.clans[0] };
}
const run = (w, s) => { for (let i = 0; i < s * 20; i++) tick(w); };
const line = [[0, 0], [1, 0], [2, 0]];

test('arqueiro com fogo ligado acende a árvore com uma flecha só, e as outras tropas não vão', () => {
  const { w, at, clan } = world('clear', line), x = at[0] % W, y = Math.floor(at[0] / W);
  clan.stock.timber = 100;
  const bows = [0, 1, 2].map((i) => Object.assign(spawn(w, 'bow', 0, x + i + 0.5, y + 3.5), { torch: true })), axe = spawn(w, 'axe', 0, x + 0.5, y + 4.5);
  assert.equal(orderBurn(w, [...bows, axe], x + 0.4, y + 0.7), null);
  assert.equal(axe.order, null);
  run(w, 1.5);
  assert.ok(w.trees.some((t) => t.i === at[0]));
  assert.ok(clan.stock.timber >= 98 && clan.stock.timber < 98.5, `${clan.stock.timber}`);
  assert.ok(bows.every((u) => !u.order));
  assert.equal(w.events.filter((e) => e.type === 'blaze').length, 1);
});

test('sem madeira, na chuva ou de outra ilha a ordem é recusada', () => {
  const { w, at, clan } = world('clear', line), x = at[0] % W, y = Math.floor(at[0] / W), bow = Object.assign(spawn(w, 'bow', 0, x + 0.5, y + 2.5), { torch: true });
  clan.stock.timber = 0;
  assert.match(orderBurn(w, [bow], x, y), /madeira/);
  clan.stock.timber = 100;
  w.weather.type = 'rain';
  assert.match(orderBurn(w, [bow], x, y), /chuva/);
  w.weather.type = 'clear';
  bow.region = -5;
  assert.match(orderBurn(w, [bow], x, y), /ilha/);
  assert.equal(bow.order, null);
});

test('o fogo passa às vizinhas até queimar a mata, para nas clareiras e a mata rebrota', () => {
  const { w, at } = world('clear', [...line, [4, 0]]);
  kindleTree(w, at[0], 0);
  run(w, 2.1);
  assert.deepEqual(w.trees.map((t) => t.i), at.slice(0, 2));
  run(w, 2);
  assert.equal(w.trees.length, 3);
  run(w, 13);
  assert.equal(w.trees.length, 0);
  assert.deepEqual(at.map((i) => wooded(w, i)), [false, false, false, true]);
  run(w, FIRE.tree.bare);
  assert.ok(at.every((i) => wooded(w, i)));
});

test('a ventania salta clareiras só a favor do vento, e entre torre e mata', () => {
  const { w, at } = world('wind', [[0, 0], [3, 0], [6, 0]]);
  kindleTree(w, at[1], 0);
  run(w, 2.1);
  assert.deepEqual(w.trees.map((t) => t.i), at.slice(1));

  const { w: v, t, at: [left] } = world('wind', [[0, 0]]), [tower] = towersOf(v, t);
  Object.assign(tower, { level: 1, hp: TOWERS[0].hp, cd: 1e9, x: (left % W) + 3.5, y: Math.floor(left / W) + 0.5 });
  kindleTree(v, left, 0);
  run(v, 2.1);
  assert.ok(tower.fire > 0);

  // torre de quem não está em guerra com quem acendeu não pega fogo
  const { w: p, t: calm, at: [near] } = world('wind', [[0, 0]]), [safe] = towersOf(p, calm);
  for (const [a, b] of [[0, 1], [1, 0]]) p.rel[a][b].state = 'neutral';
  Object.assign(safe, { level: 1, hp: TOWERS[0].hp, cd: 1e9, x: (near % W) + 3.5, y: Math.floor(near / W) + 0.5 });
  kindleTree(p, near, 0);
  run(p, 2.1);
  assert.ok(!safe.fire);

  const { w: z, t: town, at: [right] } = world('wind', [[4, 0]]), [other] = towersOf(z, town);
  Object.assign(other, { level: 3, hp: TOWERS[2].hp, cd: 1e9, x: (right % W) - 2.5, y: Math.floor(right / W) + 0.5 });
  ignite(z, other, 0, FIRE.max);
  run(z, 5.1);
  assert.ok(!wooded(z, right));
});

test('a chuva apaga a mata e não deixa acender', () => {
  const { w, at } = world('clear', line);
  kindleTree(w, at[0], 0);
  w.weather.type = 'rain';
  run(w, 2);
  assert.equal(w.trees.length, 0);
  kindleTree(w, at[1], 0);
  assert.equal(w.trees.length, 0);
  assert.ok(wooded(w, at[1]));
});

test('a árvore em chamas revela quem se escondia e o põe em pânico em metade do tempo', () => {
  const first = (dy) => {
    const { w, at } = world('clear', [[0, 0]]), u = spawn(w, 'axe', 1, (at[0] % W) + 0.5, Math.floor(at[0] / W) + 0.5 + dy);
    u.hp = u.maxHp = 1e6;
    if (!dy) { run(w, 0.3); assert.equal(u.hidden, true); }
    w.rng = () => 0;
    kindleTree(w, at[0], 0);
    const from = w.time;
    run(w, 0.3);
    assert.equal(u.hidden, false);
    while (!u.blaze && w.time - from < 11) { u.order = null; tick(w); }
    return w.time - from;
  };
  assert.ok(Math.abs(first(0) - 4) < 0.2);
  assert.ok(Math.abs(first(1) - 8) < 0.2);
});

test('a mata acesa continua queimando na partida salva', () => {
  const { w, at } = world('clear', line);
  kindleTree(w, at[0], 0);
  run(w, 1);
  const { w: v } = unpack(structuredClone(pack({ w })));
  run(v, 1.2);
  assert.equal(v.trees.length, 2);
  assert.equal(v.trees[0].owner, NEUTRAL);
  assert.equal(v.ash.length, W * H);
});

test('o fogo na cidade pausa a contagem do Grande Salão; o da torre e a obra não param', () => {
  const { w, t } = world('clear', []), [tower] = towersOf(w, t);
  Object.assign(t, { level: 3, hp: 1500, hall: { work: 0, hold: HALL.hold } });
  Object.assign(tower, { level: 3, hp: TOWERS[2].hp, cd: 1e9 });
  ignite(w, tower, 0, FIRE.max);
  run(w, 5);
  assert.ok(Math.abs(t.hall.hold - (HALL.hold - 5)) < 0.1);
  ignite(w, t, 0, FIRE.max);
  const { hold } = t.hall;
  run(w, FIRE.max - 1);
  assert.equal(t.hall.hold, hold);
  run(w, 3);
  assert.ok(t.hall.hold < hold && t.hall.hold > hold - 3);
  Object.assign(t.hall, { work: 10 });
  ignite(w, t, 0, FIRE.max);
  run(w, 5);
  assert.ok(Math.abs(t.hall.work - 5) < 0.1);
});
