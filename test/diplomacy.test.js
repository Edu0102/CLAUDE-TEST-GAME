import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, RAGNAROK } from '../src/config.js';
import { createWorld, setMode, siege, tick, spawn, orderAttack, townsOf, income } from '../src/sim.js';
import { foe, declareWar, surprise, propose, answer, sendTribute, willing, unsettled, allyOf, leader, WARN } from '../src/diplomacy.js';

function calm(seed = 1) {
  const w = createWorld(seed);
  for (const c of w.clans) c.style = null;
  w.units = [];
  return w;
}
const run = (w, s) => { for (let t = 0; t < s; t += DT) tick(w); };

test('clãs neutros não se atacam sozinhos', () => {
  const w = calm(), t = townsOf(w, 0)[0];
  const a = spawn(w, 'axe', 0, t.tx + 0.5, t.ty + 3.5), b = spawn(w, 'axe', 1, t.tx + 1.5, t.ty + 3.5);
  run(w, 10);
  assert.deepEqual([a.hp, b.hp], [a.maxHp, b.maxHp]);
});

test('guerra declarada começa depois do aviso e não custa honra', () => {
  const w = calm();
  declareWar(w, 0, 1);
  run(w, WARN - 1);
  assert.equal(foe(w, 0, 1), false);
  run(w, 2);
  assert.equal(foe(w, 0, 1), true);
  assert.equal(foe(w, 0, 2), false);
  assert.equal(w.clans[0].honor, 50);
});

test('ataque sem aviso custa honra, mesmo durante o próprio aviso; o avisado pode bater primeiro', () => {
  const w = calm(), t = townsOf(w, 1)[0];
  orderAttack(w, [spawn(w, 'axe', 0, t.tx + 0.5, t.ty + 3.5)], t);
  assert.equal(foe(w, 0, 1), true);
  assert.equal(w.clans[0].honor, 25);
  declareWar(w, 2, 3);
  surprise(w, 2, 3);
  assert.equal(w.clans[2].honor, 25);
  const v = calm();
  declareWar(v, 2, 3);
  surprise(v, 3, 2);
  assert.equal(v.clans[3].honor, 50);
  assert.equal(foe(v, 2, 3), true);
});

test('pacto rende comércio; romper custa caro e ninguém mais confia', () => {
  const w = calm();
  propose(w, 1, 0, true);
  assert.equal(w.offers.length, 1);
  const before = income(w, 0);
  answer(w, w.offers[0], true);
  assert.equal(w.rel[0][1].state, 'pact');
  assert.ok(income(w, 0) > before);
  declareWar(w, 0, 1);
  assert.equal(w.clans[0].honor, 10);
  assert.equal(income(w, 0), before);
  assert.ok(willing(w, 2, 0, 'pact') < 0);
});

test('tributo melhora a opinião e proposta vencida some', () => {
  const w = calm();
  sendTribute(w, 0, 2);
  assert.equal(w.clans[0].silver, 100);
  assert.equal(w.opinion[2][0], 18);
  sendTribute(w, 0, 2);
  assert.match(sendTribute(w, 0, 2), /Prata/);
  propose(w, 3, 0, true);
  assert.match(propose(w, 3, 0, true), /última proposta/);
  run(w, 31);
  assert.equal(w.offers.length, 0);
});

test('Ragnarök rompe tudo e proíbe acordos', () => {
  const w = calm();
  propose(w, 1, 0, true);
  answer(w, w.offers[0], true);
  w.time = RAGNAROK - 0.1;
  run(w, 1);
  assert.ok(foe(w, 0, 1) && foe(w, 2, 3));
  assert.match(propose(w, 1, 0, true), /Ragnarök/);
});

test('ataque impossível por falta de drakkar não começa guerra nem custa honra', () => {
  const w = calm(), home = townsOf(w, 0)[0], t = townsOf(w, 1)[0];
  const u = spawn(w, 'axe', 0, home.tx + 0.5, home.ty + 3.5);
  assert.match(orderAttack(w, [u], t), /drakkar/);
  assert.deepEqual([foe(w, 0, 1), w.clans[0].honor], [false, 50]);
  spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
  assert.equal(orderAttack(w, [u], t), null);
  assert.deepEqual([foe(w, 0, 1), w.clans[0].honor], [true, 25]);
});

test('Viking começa em guerra, a honra cai e a paz com todos encerra o Ragnarök', () => {
  const w = calm();
  setMode(w, 'viking');
  w.clans[0].silver = 5000;
  assert.ok(foe(w, 0, 1) && foe(w, 2, 3));
  run(w, 60);
  assert.ok(Math.abs(w.clans[0].honor - 45) < 0.1 && Math.abs(w.clans[2].honor - 45) < 0.1);
  assert.ok(siege(w) > 1.2);
  assert.ok(willing(w, 1, 0, 'peace') < 0, 'ninguém dá paz de graça');
  for (const c of [1, 2, 3]) {
    assert.equal(unsettled(w).length, 4 - c);
    assert.ok(w.doom);
    while (willing(w, c, 0, 'peace') <= 0) assert.equal(sendTribute(w, 0, c), null);
    assert.equal(propose(w, 0, c), null);
    assert.ok(!foe(w, 0, c));
  }
  run(w, 1);
  assert.deepEqual([w.doom, siege(w)], [false, 1]);
  // o próximo é definitivo
  w.time = w.doomAt;
  run(w, 0.1);
  assert.ok(w.doom && w.final && foe(w, 0, 1));
  assert.match(propose(w, 0, 1), /Ragnarök/);
});

test('no Difícil só os rivais ganham vantagem', () => {
  const w = calm();
  setMode(w, 'hard');
  const s = w.clans.map((c) => c.silver);
  run(w, 1);
  const got = w.clans.map((c, i) => (c.silver - s[i]) / income(w, i));
  assert.ok(Math.abs(got[0] - 1) < 0.06 && got[1] > 1.3);
  assert.ok(!foe(w, 0, 1));
});

test('aliança: cada um entra nas guerras do outro, com aviso; quem tem pacto com os dois fica de fora', () => {
  const w = calm();
  w.opinion[1][0] = 80;
  declareWar(w, 0, 2);
  run(w, WARN + 1);
  assert.equal(propose(w, 0, 1, false, 'ally'), null);
  assert.equal(allyOf(w, 0), 1);
  assert.equal(foe(w, 1, 2), false, 'primeiro o aviso');
  run(w, WARN + 1);
  assert.equal(foe(w, 1, 2), true);
  assert.equal(w.clans[1].honor > 49, true, 'entrar pelo aliado não custa honra');
  // guerra nova contra o aliado também chama o jogador
  declareWar(w, 3, 1);
  run(w, 2 * WARN + 2);
  assert.equal(foe(w, 0, 3), true);
  assert.match(propose(w, 2, 0, false, 'ally'), /pazes/);
});

test('aliança recusada quando há pacto com o inimigo do outro ou outro aliado', () => {
  const w = calm();
  w.opinion[1][0] = w.opinion[2][0] = w.opinion[3][0] = 90;
  assert.equal(propose(w, 0, 2), null);
  declareWar(w, 1, 2);
  run(w, WARN + 1);
  assert.match(propose(w, 0, 1, false, 'ally'), /pacto com um inimigo/);
  assert.equal(propose(w, 0, 3, false, 'ally'), null);
  assert.equal(allyOf(w, 0), 3);
  assert.match(propose(w, 0, 2, false, 'ally'), /já tem um aliado/);
  // romper custa honra e desfaz a aliança
  const { honor } = w.clans[0];
  declareWar(w, 0, 3);
  assert.equal(allyOf(w, 0), undefined);
  assert.ok(w.clans[0].honor < honor - 30);
});

test('proposta de aliança que ficou impossível avisa em vez de valer', () => {
  const w = calm();
  assert.equal(propose(w, 1, 0, true, 'ally'), null);
  const [offer] = w.offers;
  w.opinion[2][0] = 90;
  propose(w, 0, 2, false, 'ally');
  assert.match(answer(w, offer, true), /aliado/);
  assert.equal(allyOf(w, 0), 2);
});

test('quem dispara na frente vira alvo: os rivais param de brigar entre si e vão contra ele', () => {
  const w = createWorld(6);
  w.time = 500;
  w.clans[0].style = null;
  w.units = w.units.filter((u) => u.owner !== 2);
  const t = townsOf(w, 2)[0];
  for (let i = 0; i < 90; i++) Object.assign(spawn(w, 'axe', 2, t.x, t.y + 3), { cd: 1e9 });
  assert.equal(leader(w), 2);
  for (const o of [1, 3]) for (let i = 0; i < 8; i++) spawn(w, 'axe', o, townsOf(w, o)[0].x, townsOf(w, o)[0].y + 3);
  let hit = false;
  for (let i = 0; i < 20 * 60 && !hit; i++) { tick(w); hit = w.events.some((e) => ['declare', 'join'].includes(e.type) && e.b === 2); w.events.length = 0; }
  assert.ok(hit, 'ninguém enfrentou o líder em 1 minuto');
});
