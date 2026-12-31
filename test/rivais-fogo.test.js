import test from 'node:test';
import assert from 'node:assert/strict';
import { W, FOREST, GRASS, RESEARCH, techTop } from '../src/config.js';
import { createWorld, orderAttack, orderMove, spawn, tick, townsOf } from '../src/sim.js';
import { spots } from '../src/path.js';
import * as fire from '../src/fire.js';
import { HALL } from '../src/hall.js';
import { think } from '../src/ai.js';
import { createFog } from '../src/fog.js';

const { FIRE, ignite, kindleTree } = fire;

// ilha do rival 1, em guerra com o clã 0, só com as árvores pedidas: distâncias à direita e abaixo de um canto livre, longe da cidade
function world(trees = [[0, 0]], type = 'clear') {
  const w = createWorld(1);
  for (const c of w.clans) c.style = undefined;
  w.units = [];
  w.folk = [];
  w.weather = { type, until: Infinity };
  for (const [a, b] of [[0, 1], [1, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: 0, warAt: null });
  for (const t of w.towns) t.cd = 1e9;
  const [t] = townsOf(w, 1), T = w.map.tiles;
  for (let i = 0; i < T.length; i++) if (T[i] === FOREST) T[i] = GRASS;
  const flat = (o) => Array.from({ length: 40 }, (_, k) => o + (k % 8) + Math.floor(k / 8) * W).every((i) => w.map.region[i] === t.region && w.cover[i] !== 2);
  const o = T.findIndex((_, i) => flat(i) && Math.hypot((i % W) - t.x, Math.floor(i / W) - t.y) > 12), at = trees.map(([x, y]) => o + y * W + x);
  for (const i of at) { T[i] = FOREST; w.cover[i] = 1; }
  Object.assign(w.clans[1], { style: 'defensivo', silver: 0 });
  w.clans[1].stock.timber = 100;
  for (const id in RESEARCH) w.clans[1].tech[id] = techTop(id); // sem pesquisa a pagar, a madeira fica
  return { w, t, at, x: o % W, y: Math.floor(o / W) };
}
const run = (w, s) => { for (let i = 0; i < s * 20; i++) tick(w); };
const burns = (w) => w.units.filter((u) => u.order?.type === 'burn');
// arqueiro do clã 0 dentro da árvore feriu a vítima, e arqueiros do rival estão a 5 tiles dali
function ambush(s) {
  const { w, x, y } = s, foe = spawn(w, 'bow', 0, x + 0.5, y + 0.5), hurt = spawn(w, 'axe', 1, x + 4.5, y + 0.5);
  const bows = [0, 1, 2, 3].map((i) => spawn(w, 'bow', 1, x + 4 + i, y + 4.5));
  foe.struck = hurt.hurt = w.time;
  hurt.hitBy = 0;
  return { ...s, foe, hurt, bows };
}

test('os rivais ligam o fogo com 30 de madeira, na Guarda Skadi também', () => {
  for (const [timber, lit] of [[29, false], [30, true]]) {
    const { w, x, y } = world(), men = ['bow', 'skadi'].map((k) => spawn(w, k, 1, x, y + 3));
    w.clans[1].stock.timber = timber;
    think(w, 1);
    assert.deepEqual(men.map((u) => u.torch), [lit, lit]);
  }
});

test('feridos por quem está na mata, até três arqueiros a queimam e voltam ao que faziam', () => {
  const { w, at, bows, x, y } = ambush(world());
  orderMove(w, bows, x + 6, y + 4);
  const before = bows.map((u) => u.order);
  think(w, 1);
  assert.equal(burns(w).length, 3);
  assert.equal(burns(w)[0].order.tree.i, at[0]);
  assert.ok(burns(w).every((u) => u.queue.length === 1 && before.includes(u.queue[0])));
  run(w, 1.8);
  assert.deepEqual(w.trees.map((t) => t.i), at);
  assert.equal(burns(w).length, 0);
  think(w, 1);
  assert.equal(burns(w).length, 0, 'a mesma mata não é acesa de novo');
});

test('não queima com tropas do clã a 3 tiles, na chuva, sem madeira ou em mata já queimada', () => {
  const cases = {
    perto: ({ hurt, x }) => { hurt.x = x + 3; },
    chuva: ({ w }) => { w.weather.type = 'rain'; },
    madeira: ({ w }) => { w.clans[1].stock.timber = 0; },
    queimada: ({ w, at }) => { w.ash[at[0]] = 1e6; },
    acesa: ({ w, at }) => { kindleTree(w, at[1], 0); },
  };
  for (const [name, spoil] of Object.entries(cases)) {
    const s = ambush(world([[0, 0], [0, 2]]));
    spoil(s);
    think(s.w, 1);
    assert.equal(burns(s.w).length, 0, name);
  }
});

test('quem nunca foi visto não denuncia a mata; quem foi visto e sumiu ali perto, sim', () => {
  for (const seen of [false, true]) {
    const { w, at, x, y } = world(), foe = spawn(w, 'axe', 0, x + 2.5, y + 0.5);
    spawn(w, 'bow', 1, x + 6.5, y + 4.5);
    if (seen) think(w, 1);
    Object.assign(foe, { x: x + 0.5, y: y + 0.5, hidden: true, spotted: 0 });
    think(w, 1);
    assert.deepEqual(burns(w).map((u) => u.order.tree.i), seen ? at : []);
  }
});

test('a paz com quem estava à vista não vira caça na mata', () => {
  const { w, x, y } = world();
  spawn(w, 'axe', 0, x + 2.5, y + 0.5);
  spawn(w, 'bow', 1, x + 6.5, y + 4.5);
  think(w, 1);
  for (const [a, b] of [[0, 1], [1, 0]]) w.rel[a][b].state = 'neutral';
  think(w, 1);
  assert.equal(burns(w).length, 0);
});

test('com névoa, quem só saiu da vista não conta como escondido', () => {
  const { w, x, y } = world(), foe = spawn(w, 'axe', 0, x + 2.5, y + 0.5), bow = spawn(w, 'bow', 1, x + 6.5, y + 4.5);
  w.fog = w.clans.map((_, o) => createFog(w, o));
  think(w, 1);
  assert.equal(w.clans[1].seen[0].u, foe);
  Object.assign(bow, { x: x + 7.5, y: y + 16 });
  w.fog[1].update();
  think(w, 1);
  assert.deepEqual(w.clans[1].lairs, []);
});

test('atacando a cidade do Grande Salão, os arqueiros rivais a acendem e param a contagem', () => {
  const { w } = world(), [t] = townsOf(w, 0);
  Object.assign(t, { level: 3, hp: 1500, hall: { work: 0, hold: HALL.hold } });
  const bows = [0, 1, 2].map((i) => Object.assign(spawn(w, 'bow', 1, t.x - 1 + i, t.y + 4), { hp: 1e6, maxHp: 1e6 }));
  think(w, 1);
  orderAttack(w, bows, t);
  run(w, 1);
  assert.ok(t.fire > 0);
  const { hold } = t.hall;
  run(w, 2);
  assert.equal(t.hall.hold, hold);
});

test('o dono apaga o fogo do Grande Salão mesmo sob ataque, com até quatro que não lutam', () => {
  for (const hall of [null, { work: 0, hold: HALL.hold }]) {
    const { w, t } = world();
    Object.assign(t, { level: 3, hp: 1500, hall });
    const land = spots(w.map, t.region, t.tx, t.ty + 2, 300).filter(([x, y]) => Math.hypot(x - t.tx, y - t.ty) > 7).slice(0, 8);
    const [foe, ...men] = land.map(([x, y], i) => spawn(w, 'axe', i ? 1 : 0, x + 0.5, y + 0.5));
    men[0].target = foe;
    ignite(w, t, 0, FIRE.max);
    for (let i = 0; i < 2; i++) {
      think(w, 1);
      const crew = men.filter((u) => u.order?.douse);
      assert.equal(crew.length, hall ? 4 : 0);
      assert.ok(!crew.includes(men[0]));
      assert.ok(men.filter((u) => !u.order?.douse).every((u) => u.order.defend), 'os outros defendem');
    }
  }
});

test('a Guarda Skadi mira o drakkar com prata, depois o mais próximo, e larga o que já arde', { skip: !fire.noFlame && 'a Guarda Skadi ainda não acerta drakkars' }, () => {
  const { w, t } = world(), c = w.map.coast[t.region][0], skadi = spawn(w, 'skadi', 1, c.lx + 0.5, c.ly + 0.5);
  const [near, far, out] = [3, 9, 20].map((d) => spawn(w, 'ship', 0, c.lx + 0.5 + d, c.ly + 0.5));
  out.loot = 150;
  const aim = () => { think(w, 1); return skadi.order?.target; };
  assert.equal(aim(), near);
  far.loot = 50;
  assert.equal(aim(), far);
  far.fire = FIRE.ship.max;
  assert.equal(aim(), near);
  near.fire = FIRE.ship.max;
  assert.equal(aim(), undefined);
  near.fire = far.fire = 0;
  w.weather.type = 'rain';
  assert.equal(aim(), undefined);
  w.weather.type = 'clear';
  w.clans[1].stock.timber = 0;
  assert.equal(aim(), undefined);
});
