import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, POP_MAX } from '../src/config.js';
import { createWorld, tick, spawn, townsOf, popCap } from '../src/sim.js';
import { foe, surprise, startDoom, declareWar, truced, relation, answer, propose, BETRAY, OFFER_TIME } from '../src/diplomacy.js';
import { DUEL, barredDuel, challenge, replyDuel, strikeDuel, driftDuel, endDuel } from '../src/holmgang.js';
import { jarlOf, heirIn, JARL } from '../src/jarl.js';
import { HALL } from '../src/hall.js';
import { think } from '../src/ai.js';
import { pack, unpack, shapeOf } from '../src/partida.js';

// jogador e clã 1 em guerra; os rivais têm temperamento, mas ninguém pensa porque o teste chama as regras na mão
function war(seed = 1) {
  const w = createWorld(seed);
  w.units = w.units.filter((u) => u.type === 'jarl');
  surprise(w, 0, 1);
  for (const c of w.clans) { c.honor = 50; c.silver = 500; c.stock = { iron: 40, timber: 21, fertile: 10 }; }
  w.events.length = 0;
  return w;
}
const army = (w, o, n) => { const t = townsOf(w, o)[0]; for (let i = 0; i < n; i++) spawn(w, 'axe', o, t.x, t.y + 3); };
const run = (w, s) => { for (let t = 0; t < s; t += DT) tick(w); };
const duel = (w, won) => { assert.equal(challenge(w, 0, 1), null); w.duel.won = won; endDuel(w); };

test('só em guerra, com os dois jarls vivos e cinco minutos entre desafios', () => {
  const w = war();
  assert.match(barredDuel(w, 0, 2), /guerra/);
  duel(w, 0);
  surprise(w, 0, 1);
  assert.match(challenge(w, 0, 1), /Novo desafio/);
  w.time += DUEL.rest;
  assert.equal(barredDuel(w, 0, 1), null);
  w.units = w.units.filter((u) => u !== jarlOf(w, 1));
  assert.match(barredDuel(w, 0, 1), /sem jarl/);
});

test('o mundo para durante o duelo, o desafiado bate primeiro e o sangue só sai sem escudos', () => {
  const w = war();
  challenge(w, 0, 1);
  const { time } = w, d = w.duel;
  run(w, 2);
  assert.equal(w.time, time);
  assert.deepEqual([d.who, d.turn, d.shields], [[0, 1], 1, [3, 3]]);
  for (let n = 0; d.won === null; n++) {
    const before = [...d.shields], s = d.turn;
    assert.equal(s, n % 2 ? 0 : 1);
    strikeDuel(w, n % 3 ? 1 : 0);
    const { held, blood, hit, guard } = d.last;
    assert.equal(held, hit === guard);
    assert.equal(blood, !held && before[1 - s] === 0);
    assert.equal(before[1 - s] - d.shields[1 - s], held || blood ? 0 : 1);
  }
  endDuel(w);
  run(w, 1);
  assert.ok(w.time > time);
});

test('o perdedor paga, sobrevive ferido, e a trégua não toca nos aliados nem sai de graça', () => {
  const w = war();
  duel(w, 0);
  assert.deepEqual([w.clans[0].silver, w.clans[1].silver], [700, 300]);
  assert.deepEqual([w.clans[0].stock, w.clans[1].stock], [{ iron: 60, timber: 31, fertile: 15 }, { iron: 20, timber: 11, fertile: 5 }]);
  assert.equal(w.clans[0].honor, 50 + DUEL.honor);
  const j = jarlOf(w, 1);
  assert.equal(j.hp, j.maxHp * DUEL.wound);
  assert.ok(truced(w, 0, 1) && Math.abs(relation(w, 0, 1).truce - w.time - DUEL.truce) < 1e-9);
  declareWar(w, 0, 1);
  assert.equal(w.clans[0].honor, 50 + DUEL.honor - BETRAY);
  const v = war();
  v.clans[0].silver = 30.5;
  duel(v, 1);
  assert.equal(v.clans[0].silver, 0.5, 'paga a prata que tem');
});

test('no Ragnarök o perdedor morre, perde 7 espaços por derrota e a guerra segue, mesmo no definitivo', () => {
  const w = war();
  startDoom(w, true);
  const cap = popCap(w, 1), ship = spawn(w, 'ship', 1, 5, 5), j = jarlOf(w, 1);
  w.units = w.units.filter((u) => u !== j);
  Object.assign(j, { aboard: ship });
  ship.cargo.push(j);
  duel(w, 0);
  assert.ok(foe(w, 0, 1) && !jarlOf(w, 1) && !ship.cargo.length);
  assert.equal(heirIn(w, 1), JARL.heir);
  assert.equal(popCap(w, 1), Math.min(cap, Math.max(DUEL.floor, cap - DUEL.maim)));
  w.clans[1].bonus.fertile = 99;
  assert.equal(popCap(w, 1), POP_MAX - DUEL.maim);
  w.clans[1].maimed = 40;
  assert.equal(popCap(w, 1), DUEL.floor);
  w.clans[1].bonus.fertile = -99;
  assert.ok(popCap(w, 1) < DUEL.floor, 'o piso não aumenta o limite de quem já tem menos');
});

test('recusar custa honra, menos ao dono do Salão; no Ragnarök leva um quarto dos recursos', () => {
  const ask = (w) => { challenge(w, 1, 0); assert.equal(replyDuel(w, w.offers[0], false), null); };
  const w = war();
  ask(w);
  assert.equal(w.clans[0].honor, 50 - DUEL.refuse);
  assert.equal(w.clans[0].stock.iron, 40);
  const h = war();
  townsOf(h, 1)[0].hall = { work: 0, hold: HALL.hold };
  h.doom = true;
  ask(h);
  assert.equal(h.clans[0].honor, 50);
  const r = war();
  startDoom(r, true);
  ask(r);
  assert.deepEqual([r.clans[0].stock, r.clans[1].stock.iron], [{ iron: 30, timber: 16, fertile: 8 }, 50]);
});

test('sem resposta é recusa, no Ragnarök definitivo também; sem o jarl ou com a paz, o desafio some', () => {
  for (const doom of [false, true]) {
    const w = war();
    if (doom) startDoom(w, true);
    challenge(w, 1, 0);
    w.clans.forEach((c) => { c.style = null; });
    run(w, OFFER_TIME + 1);
    assert.equal(w.offers.length, 0);
    assert.ok(Math.abs(w.clans[0].honor - 50 + DUEL.refuse) < 1);
  }
  const w = war();
  challenge(w, 1, 0);
  w.units = w.units.filter((u) => u !== jarlOf(w, 1));
  run(w, 1);
  assert.deepEqual([w.offers.length, Math.round(w.clans[0].honor)], [0, 50]);
  const p = war();
  challenge(p, 1, 0);
  propose(p, 1, 0, true);
  answer(p, p.offers.find((f) => f.kind === 'peace'), true);
  assert.equal(p.offers.length, 0);
});

test('o rival recusa com 1,5 vez a força, e fora do Ragnarök ninguém duela com o dono do Salão', () => {
  const w = war();
  army(w, 1, 30);
  challenge(w, 0, 1);
  assert.ok(!w.duel && w.clans[1].honor === 50 - DUEL.refuse);
  const h = war();
  townsOf(h, 0)[0].hall = { work: 0, hold: HALL.hold };
  for (const [a, b] of [[0, 1], [1, 0]]) assert.match(challenge(h, a, b), /Não há trégua/);
  assert.ok(!h.duel && h.clans[1].honor === 50);
});

test('ler o lado preferido do rival vence mais que a sorte, e ele aprende quem repete o golpe', () => {
  const rate = (play) => {
    const w = war(3);
    let won = 0;
    for (let i = 0; i < 1500; i++) {
      const d = w.duel = { who: [0, 1], shields: [3, 3], turn: 1, blows: [[], []], last: null, won: null };
      play(w, d);
      won += d.won === 0;
    }
    return won / 1500;
  };
  const side = (w) => (jarlOf(w, 1).side ??= 1), coin = (w) => +(w.rng() < 0.5);
  const play = (hit, guard) => (w, d) => { side(w); while (d.won === null) strikeDuel(w, d.turn ? guard(w) : hit(w)); };
  const luck = rate((w, d) => { while (d.won === null) driftDuel(w); }), read = rate(play(coin, side)), stuck = rate(play(() => 1, coin));
  assert.ok(Math.abs(luck - 0.445) < 0.05, `sorte ${luck}`);
  assert.ok(read > 0.64 && read < 0.78, `lendo ${read}`);
  assert.ok(stuck < luck - 0.1, `repetindo ${stuck}`);
});

test('rivais: desafiam em guerra arrastada, e entre si resolvem na hora, sem tela', () => {
  const w = war();
  w.time = 400;
  for (let i = 0; i < 60 && !w.offers.some((f) => f.kind === 'holmgang'); i++) { think(w, 1); w.time += 0.5; }
  assert.ok(w.offers.some((f) => f.kind === 'holmgang' && f.from === 1 && f.to === 0));
  surprise(w, 2, 3);
  challenge(w, 2, 3);
  assert.ok(!w.duel && truced(w, 2, 3));
  assert.equal(w.events.at(-1).now, 'end');
});

test('o duelo volta com a partida salva, e as salvas antigas continuam servindo', () => {
  const w = war(), shape = shapeOf(createWorld(1));
  for (const k of ['duel', 'dared', 'maimed']) assert.ok(!shape.includes(k));
  challenge(w, 0, 1);
  strikeDuel(w, 1);
  const { w: back } = unpack(structuredClone(pack({ w })));
  assert.deepEqual(back.duel, w.duel);
  while (back.duel.won === null) driftDuel(back);
  endDuel(back);
  assert.ok(truced(back, 0, 1));
});
