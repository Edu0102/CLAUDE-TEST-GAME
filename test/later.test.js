import test from 'node:test';
import assert from 'node:assert/strict';
import { DT } from '../src/config.js';
import { createWorld, tick, spawn, orderMove, orderAttack, orderBoard, orderStop, townsOf, bound } from '../src/sim.js';
import { orderRaid } from '../src/plunder.js';
import { declareWar } from '../src/diplomacy.js';
import { pack, unpack } from '../src/partida.js';

function calm(ship = true) {
  const w = createWorld(1);
  for (const c of w.clans) c.style = null;
  w.units = [];
  for (const t of w.towns) t.cd = 1e9;
  const home = townsOf(w, 0)[0], step = { x: home.tx + 0.5, y: home.ty + 6.5 };
  const men = [0, 1, 2, 3].map((i) => spawn(w, 'axe', 0, home.tx + i - 1.5, home.ty + 3.5));
  return { w, home, step, men, ship: ship && spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5) };
}
const run = (w, s, until) => { for (let t = 0; t < s && !until(); t += DT) tick(w); return until(); };
const abroad = (w, home) => townsOf(w, 1).find((t) => t.region !== home.region);

test('travessia encadeada espera o bando inteiro e parte em um drakkar só', () => {
  const { w, home, step, men, ship } = calm(), to = abroad(w, home);
  orderMove(w, men, step.x, step.y);
  assert.equal(orderMove(w, men, to.x, to.y + 3, { queue: true }), null);
  assert.ok(men.every((u) => u.order.type === 'move' && u.queue.length === 1), 'a primeira ordem fica');
  assert.equal(ship.order, null, 'o drakkar só é chamado na hora');
  assert.ok(bound(men));
  assert.ok(run(w, 60, () => men.some((u) => u.order?.type === 'later')));
  assert.ok(run(w, 60, () => ship.order), 'o drakkar foi chamado');
  assert.ok(men.every((u) => u.order.type === 'board'), 'todos embarcam juntos');
  assert.ok(run(w, 300, () => men.every((u) => u.region === to.region && !u.aboard)), 'desembarcaram');
});

test('quem recebe outra ordem ou morre não prende o bando', () => {
  const { w, home, step, men, ship } = calm(), to = abroad(w, home);
  orderMove(w, men, step.x, step.y);
  orderAttack(w, men, to, true);
  orderStop([men[0]]);
  men[1].hp = 0;
  assert.ok(run(w, 60, () => ship.order));
  assert.equal(men[0].order, null);
  assert.ok(men.slice(2).every((u) => u.order.type === 'board'));
});

test('embarcar e pilhar entram depois da ordem atual', () => {
  for (const go of ['board', 'raid']) {
    const { w, home, step, men, ship } = calm(), to = abroad(w, home);
    declareWar(w, 0, 1);
    for (const r of w.rel[0]) if (r) r.state = 'war';
    orderMove(w, men, step.x, step.y);
    assert.equal(go === 'board' ? orderBoard(w, men, ship, null, true) : orderRaid(w, men, to, true), null);
    assert.ok(men.every((u) => u.order.type === 'move'));
    assert.ok(run(w, 120, () => ship.cargo.length === men.length), go);
  }
});

test('sem drakkar na hora de partir, o jogador é avisado e a tropa fica livre', () => {
  const { w, home, step, men } = calm(false), to = abroad(w, home);
  orderMove(w, men, step.x, step.y);
  orderMove(w, men, to.x, to.y + 3, { queue: true });
  assert.ok(run(w, 60, () => w.events.some((e) => e.type === 'halt' && /drakkar/.test(e.why))));
  assert.ok(men.every((u) => !u.order));
});

test('passo encadeado sobrevive à partida salva', () => {
  const { w, home, step, men } = calm(), to = abroad(w, home);
  orderMove(w, men, step.x, step.y);
  orderMove(w, men, to.x, to.y + 3, { queue: true });
  const again = unpack(structuredClone(pack({ w }))).w;
  assert.ok(run(again, 60, () => again.units.some((u) => u.type === 'ship' && u.order)));
});
