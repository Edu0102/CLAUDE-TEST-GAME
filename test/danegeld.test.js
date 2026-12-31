import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, RAGNAROK } from '../src/config.js';
import { createWorld, tick, spawn, townsOf } from '../src/sim.js';
import { foe, declareWar, surprise, propose, answer, geld, truced, relation, GELD, WARN, BETRAY } from '../src/diplomacy.js';
import { think } from '../src/ai.js';
import { HALL } from '../src/hall.js';
import { pack, unpack, shapeOf } from '../src/partida.js';

// jogador e clã 1 em guerra, sem ninguém decidindo sozinho
function war() {
  const w = createWorld(1);
  for (const c of w.clans) { c.style = null; c.silver = 1000; }
  w.units = [];
  surprise(w, 0, 1);
  for (const c of w.clans) c.honor = 50;
  return w;
}
const army = (w, o, n) => { const t = townsOf(w, o)[0]; for (let i = 0; i < n; i++) spawn(w, 'axe', o, t.x, t.y + 3); };
const run = (w, s) => { for (let t = 0; t < s; t += DT) tick(w); };

test('pagar para a guerra na hora, a trégua acaba sozinha e o próximo custa mais', () => {
  const w = war();
  assert.equal(geld(w, 0), GELD.cost);
  assert.equal(propose(w, 0, 1, false, 'geld'), null);
  assert.deepEqual([w.clans[0].silver, w.clans[1].silver], [1000 - GELD.cost, 1000 + GELD.cost]);
  assert.ok(!foe(w, 0, 1) && truced(w, 0, 1));
  assert.equal(geld(w, 0), GELD.cost * GELD.grow);
  assert.equal(geld(w, 1), GELD.cost, 'só encarece para quem paga');
  assert.match(propose(w, 0, 1, false, 'geld'), /guerra/);
  w.time += GELD.truce;
  assert.ok(!truced(w, 0, 1));
  declareWar(w, 0, 1);
  assert.equal(w.clans[0].honor, 50);
});

test('sem prata não há Danegeld', () => {
  const w = war();
  w.clans[0].silver = GELD.cost - 1;
  assert.match(propose(w, 0, 1, false, 'geld'), /Prata/);
  assert.ok(foe(w, 0, 1));
});

test('romper a trégua custa honra como um pacto, e aliado de fora não a quebra', () => {
  for (const act of [declareWar, surprise]) {
    const w = war();
    propose(w, 0, 1, false, 'geld');
    act(w, 0, 1);
    assert.equal(w.clans[0].honor, 50 - BETRAY);
  }
  const w = war();
  propose(w, 0, 1, false, 'geld');
  w.opinion[2][0] = 90;
  assert.equal(propose(w, 0, 2, false, 'ally'), null);
  declareWar(w, 1, 2);
  run(w, WARN * 2 + 2);
  assert.ok(foe(w, 1, 2) && !foe(w, 0, 1), 'a trégua segura o aliado');
});

test('só quem está perdendo aceita ser cobrado', () => {
  const w = war();
  army(w, 1, 20);
  assert.equal(propose(w, 0, 1, false, 'levy'), null);
  assert.ok(foe(w, 0, 1), 'o mais forte recusa');
  army(w, 0, 60);
  propose(w, 0, 1, false, 'levy');
  assert.ok(truced(w, 0, 1));
  assert.equal(w.clans[0].silver, 1000 + GELD.cost);
});

test('proposta ao jogador: a cobrança espera a prata, a oferta sem fundos avisa', () => {
  const w = war();
  propose(w, 1, 0, true, 'levy');
  w.clans[0].silver = 0;
  assert.match(answer(w, w.offers[0], true), /Prata/);
  assert.equal(w.offers.length, 1);
  w.clans[0].silver = 500;
  assert.equal(answer(w, w.offers[0], true), null);
  assert.equal(w.clans[0].silver, 500 - GELD.cost);
  assert.ok(truced(w, 0, 1));
  const v = war();
  propose(v, 1, 0, true, 'geld');
  v.clans[1].silver = 0;
  assert.match(answer(v, v.offers[0], true), /prata/);
  assert.ok(foe(v, 0, 1));
});

test('Grande Salão: ninguém vende trégua ao dono, e rompê-la com ele não custa honra', () => {
  const w = war();
  propose(w, 0, 1, false, 'geld');
  townsOf(w, 0)[0].hall = { work: 0, hold: HALL.hold };
  declareWar(w, 1, 0);
  assert.equal(w.clans[1].honor, 50);
  run(w, WARN + 1);
  assert.equal(propose(w, 0, 1, false, 'geld'), null);
  assert.ok(foe(w, 0, 1));
});

test('no Ragnarök não há Danegeld, nem com um Grande Salão de pé, e ele desfaz a trégua', () => {
  const w = war();
  propose(w, 0, 1, false, 'geld');
  w.time = RAGNAROK - 0.1;
  relation(w, 0, 1).truce = w.time + 60;
  run(w, 1);
  assert.ok(foe(w, 0, 1) && !truced(w, 0, 1));
  townsOf(w, 2)[0].hall = { work: 0, hold: HALL.hold };
  for (const kind of ['geld', 'levy']) assert.match(propose(w, 0, 1, false, kind), /Ragnarök/);
});

test('rival perdendo oferece prata ao jogador; rival ganhando cobra', () => {
  for (const [mine, theirs, kind] of [[60, 10, 'geld'], [14, 40, 'levy']]) {
    const w = war();
    w.clans[1].style = 'agressivo';
    army(w, 0, mine);
    army(w, 1, theirs);
    w.time = 400;
    for (let i = 0; i < 60 && !w.offers.length; i++) think(w, 1);
    assert.equal(w.offers[0]?.kind, kind);
  }
});

test('a trégua volta com a partida salva, e as salvas antigas continuam servindo', () => {
  const w = war(), shape = shapeOf(createWorld(1));
  assert.ok(!shape.includes('paid') && !shape.includes('truce'));
  propose(w, 0, 1, false, 'geld');
  const { w: back } = unpack(structuredClone(pack({ w })));
  assert.ok(truced(back, 0, 1));
  assert.equal(geld(back, 0), GELD.cost * GELD.grow);
});
