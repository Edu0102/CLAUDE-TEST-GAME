import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, RAGNAROK } from '../src/config.js';
import { createWorld, setMode, tick, townsOf, damage, spawn } from '../src/sim.js';
import { propose, startDoom, callTruce, willing, allyOf, foe } from '../src/diplomacy.js';
import { HALL, raiseHall, fellHall, topHall, menace } from '../src/hall.js';
import { barredDuel } from '../src/holmgang.js';
import { think } from '../src/ai.js';
import { pack, unpack } from '../src/partida.js';

function rich(owner = 0, fog = false) {
  const w = createWorld(1);
  for (const c of w.clans) c.style = null;
  w.units = [];
  if (fog) setMode(w, 'normal', true);
  const t = townsOf(w, owner)[0];
  t.level = 3;
  t.hp = 1500;
  w.clans[owner].silver = HALL.cost.silver;
  return [w, t];
}
const run = (w, s) => { for (let t = 0; t < s; t += DT) tick(w); };
const bond = (w, a, b, ally) => Object.assign(w.rel[a][b], { state: 'pact', ally });

test('o Grande Salão pede Fortaleza e prata, e é um por clã', () => {
  const [w, t] = rich();
  t.level = 2;
  assert.match(raiseHall(w, t), /Fortaleza/);
  t.level = 3;
  w.clans[0].silver = HALL.cost.silver - 1;
  assert.match(raiseHall(w, t), /insuficientes/);
  w.clans[0].silver = HALL.cost.silver * 2;
  assert.equal(raiseHall(w, t), null);
  assert.equal(w.clans[0].silver, HALL.cost.silver);
  assert.match(raiseHall(w, t), /já tem/);
});

test('de pé até o fim da contagem, vence só o dono', () => {
  const [w, t] = rich();
  bond(w, 0, 2, true);
  raiseHall(w, t);
  run(w, HALL.time + HALL.hold - 1);
  assert.equal(w.winner, null);
  run(w, 2);
  assert.equal(w.winner, 0);
});

test('quem ergue o Salão entra em guerra com todos na hora, e cada acordo rompido custa honra', () => {
  const [w, t] = rich();
  bond(w, 0, 2, true);
  callTruce(w, 0, 1, 90);
  Object.assign(w.rel[0][3], { warAt: 15, by: 3 });
  w.offers.push({ from: 2, to: 0, kind: 'pact', until: 30 }, { from: 1, to: 2, kind: 'pact', until: 30 });
  raiseHall(w, t);
  for (const c of [1, 2, 3]) { assert.ok(foe(w, 0, c)); assert.equal(w.rel[0][c].warAt, null); }
  assert.equal(w.clans[0].honor, 0); // 50, menos 40 pela aliança e 40 pela trégua
  assert.deepEqual(w.offers.map((f) => f.from), [1]);
  assert.equal(foe(w, 1, 2), false);
});

test('com o dono do Salão não há acordo nem duelo que pare a guerra; quando ele cai, volta a haver', () => {
  const [w, t] = rich(1);
  raiseHall(w, t);
  for (const kind of [undefined, 'ally', 'geld', 'levy']) for (const [a, b] of [[0, 1], [1, 0]]) assert.match(propose(w, a, b, true, kind), /não faz acordos/);
  assert.match(barredDuel(w, 0, 1), /Não há trégua/);
  w.doom = true;
  assert.doesNotMatch(barredDuel(w, 0, 1) ?? '', /Não há trégua/);
  w.doom = false;
  damage(w, t, 1e6, { owner: 3 });
  assert.ok(foe(w, 0, 1));
  assert.equal(propose(w, 0, 1, true), null);
});

test('o rival só ergue o Salão com força para enfrentar todos, e aí larga até o aliado', () => {
  for (const [n, rises] of [[10, false], [60, true]]) {
    const [w, t] = rich(1);
    w.clans[1].style = 'expansionista';
    bond(w, 1, 2, true);
    for (let i = 0; i < n; i++) spawn(w, 'axe', 1, t.x, t.y + 3);
    for (const o of [0, 2, 3]) for (let i = 0; i < 20; i++) spawn(w, 'axe', o, townsOf(w, o)[0].x, townsOf(w, o)[0].y + 3);
    think(w, 1);
    assert.equal(!!t.hall, rises);
    assert.equal(foe(w, 1, 2), rises);
  }
});

test('se a cidade cai, o Salão cai junto e não passa para quem a tomou', () => {
  const [w, t] = rich();
  raiseHall(w, t);
  damage(w, t, 1e6, { owner: 1 });
  assert.equal(t.owner, 1);
  assert.equal(topHall(w), undefined);
  assert.equal(w.events.find((e) => e.now === 'fell').owner, 0);
});

test('todos veem o Salão na névoa, e deixam de ver quando ele cai', () => {
  const [w, t] = rich(1, true);
  assert.equal(w.fog[0].sees(t.x, t.y), false);
  raiseHall(w, t);
  run(w, 1);
  assert.ok(w.fog.every((f) => f.sees(t.x, t.y)));
  t.hall = null;
  run(w, 1);
  assert.equal(w.fog[0].sees(t.x, t.y), false);
});

test('os ameaçados fazem as pazes entre si e recusam o dono', () => {
  const [w, t] = rich(1);
  Object.assign(w.rel[0][2], { state: 'war', since: 0 });
  assert.ok(willing(w, 2, 0, 'peace') < 0);
  raiseHall(w, t);
  assert.equal(menace(w, 2), 1);
  assert.ok(willing(w, 2, 0, 'peace') > 0);
  assert.ok(willing(w, 2, 1, 'peace') < 0);
  assert.ok(willing(w, 1, 2, 'peace') < 0);
  assert.ok(willing(w, 0, 3, 'ally') > 0);
  assert.equal(propose(w, 0, 2), null);
  assert.equal(w.rel[0][2].state, 'neutral');
});

test('no Ragnarök definitivo o Salão reabre os acordos, e a queda dele os desfaz', () => {
  const [w, t] = rich(1);
  w.time = RAGNAROK;
  run(w, 0.1);
  assert.equal(w.final, true);
  assert.match(propose(w, 0, 2), /Ragnarök/);
  raiseHall(w, t);
  assert.equal(propose(w, 0, 2), null);
  assert.equal(foe(w, 0, 2), false);
  w.rel[0][2].askAt = 0;
  propose(w, 0, 2, false, 'ally');
  assert.equal(allyOf(w, 0), 2);
  damage(w, t, 1e6, { owner: 3 });
  run(w, 0.1);
  assert.equal(foe(w, 0, 2), true);
});

test('a contagem continua de onde parou na partida salva', () => {
  const [w, t] = rich();
  raiseHall(w, t);
  run(w, HALL.time + 10);
  const { w: v } = unpack(pack({ w }));
  assert.equal(topHall(v).hall.hold, t.hall.hold);
  assert.notEqual(topHall(v).hall, t.hall);
});

test('partida salva com um Salão e um aliado: o dono passa a enfrentar todos', () => {
  const [w, t] = rich();
  t.hall = { work: 0, hold: 100 };
  bond(w, 0, 2, true);
  const { w: v } = unpack(pack({ w }));
  for (const c of [1, 2, 3]) assert.ok(foe(v, 0, c));
});

test('quando o Salão cai no Ragnarök, as propostas que ele permitia somem da tela', () => {
  const [w, t] = rich(2);
  startDoom(w, true);
  assert.equal(raiseHall(w, t), null);
  assert.equal(propose(w, 1, 0, true), null);
  assert.equal(w.offers.length, 1);
  fellHall(w, t, 2, 1);
  tick(w);
  assert.equal(w.offers.length, 0);
});
