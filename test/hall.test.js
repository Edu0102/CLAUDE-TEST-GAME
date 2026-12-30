import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, RAGNAROK } from '../src/config.js';
import { createWorld, setMode, tick, townsOf, damage } from '../src/sim.js';
import { propose, declareWar, surprise, willing, allyOf, foe } from '../src/diplomacy.js';
import { HALL, raiseHall, topHall, menace, victors } from '../src/hall.js';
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

test('de pé até o fim da contagem, vencem o dono e o aliado dele', () => {
  const [w, t] = rich();
  bond(w, 0, 2, true);
  bond(w, 0, 1, false);
  raiseHall(w, t);
  run(w, HALL.time + HALL.hold - 1);
  assert.equal(w.winner, null);
  run(w, 2);
  assert.deepEqual(victors(w), [0, 2]);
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
  for (const [a, b] of [[0, 2], [2, 1]]) Object.assign(w.rel[a][b], { state: 'war', since: 0 });
  assert.ok(willing(w, 2, 0, 'peace') < 0);
  raiseHall(w, t);
  assert.equal(menace(w, 2), 1);
  assert.ok(willing(w, 2, 0, 'peace') > 0);
  assert.ok(willing(w, 2, 1, 'peace') < 0);
  assert.ok(willing(w, 0, 3, 'ally') > 0);
  assert.equal(propose(w, 0, 2), null);
  assert.equal(w.rel[0][2].state, 'neutral');
});

test('romper pacto com o dono do Salão não custa honra; trair a aliança ou atacar sem aviso custa', () => {
  const [w, t] = rich(1);
  bond(w, 0, 1, false);
  raiseHall(w, t);
  declareWar(w, 0, 1);
  assert.equal(w.clans[0].honor, 50);
  bond(w, 2, 1, true);
  declareWar(w, 2, 1);
  assert.equal(w.clans[2].honor, 10);
  bond(w, 3, 1, false);
  surprise(w, 3, 1);
  assert.equal(w.clans[3].honor, 25);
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
