import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, tick, townsOf, popCap, growth } from '../src/sim.js';
import { declareWar } from '../src/diplomacy.js';
import { research, researchCost, have, yieldOf, buy, sell, priceToBuy, priceToSell, offerToBuy, answerTrade, refuses, manage } from '../src/economy.js';

function calm() {
  const w = createWorld(1);
  for (const c of w.clans) c.style = null;
  w.units = [];
  return w;
}
const total = (w, k) => w.clans.reduce((s, _, o) => s + have(w, o, k), 0);

test('ilhas enchem o estoque do dono na medida das cidades que ele tem', () => {
  const w = calm(), isle = w.map.isles.find((i) => i?.kind === 'iron' && i.home >= 0), me = isle.home;
  for (let i = 0; i < 20 * 30; i++) tick(w);
  // metade das cidades de uma ilha de riqueza 1
  assert.ok(Math.abs(yieldOf(w, me, 'iron') - 0.265) < 1e-9);
  assert.ok(Math.abs(have(w, me, 'iron') - 7.95) < 0.1, have(w, me, 'iron'));
  // o resto vem só do básico da cidade
  for (const k of ['timber', 'fertile']) assert.ok(Math.abs(have(w, me, k) - 4.2) < 0.1, have(w, me, k));
  // uma cidade só paga duas torres básicas em 10 minutos
  assert.ok(yieldOf(w, me, 'timber') * 600 >= 80);
});

test('pesquisa cobra, sobe de nível, tem efeito e para no máximo', () => {
  const w = calm(), t = townsOf(w, 0)[0], cap = popCap(w, 0), g = growth(w, t);
  assert.equal(research(w, 0, 'barns'), 'Recursos insuficientes');
  Object.assign(w.clans[0].stock, { iron: 999, timber: 999, fertile: 999 });
  assert.deepEqual(researchCost(w, 0, 'barns'), { fertile: 30 });
  assert.equal(research(w, 0, 'barns'), null);
  assert.equal(have(w, 0, 'fertile'), 969);
  assert.equal(popCap(w, 0), cap + 6);
  assert.deepEqual(researchCost(w, 0, 'barns'), { fertile: 60, timber: 30 });
  research(w, 0, 'feasts');
  assert.ok(growth(w, t) > g);
  research(w, 0, 'barns');
  research(w, 0, 'barns');
  assert.match(research(w, 0, 'barns'), /máximo/);
});

test('troca move os recursos sem criar nem sumir com nada', () => {
  const w = calm();
  Object.assign(w.clans[1].stock, { iron: 100 });
  w.clans[0].silver = 500;
  const [iron, silver] = [total(w, 'iron'), total(w, 'silver')], price = priceToBuy(w, 1, 0, 'iron', 20, 'silver');
  assert.equal(buy(w, 0, 1, 'iron', 20, 'silver'), null);
  assert.deepEqual([have(w, 0, 'iron'), have(w, 1, 'iron'), have(w, 0, 'silver')], [20, 80, 500 - price]);
  assert.deepEqual([total(w, 'iron'), total(w, 'silver')], [iron, silver]);
  assert.equal(buy(w, 0, 1, 'iron', 200, 'silver'), 'Recursos insuficientes');
});

test('comprar e revender ao mesmo clã nunca dá lucro', () => {
  for (const stock of [20, 60, 100, 300]) for (const op of [0, 100]) {
    const w = calm();
    w.clans[1].stock.iron = stock;
    w.clans[0].silver = w.clans[1].silver = 5000;
    w.opinion[1][0] = op;
    for (let i = 0; i < 10; i++) { buy(w, 0, 1, 'iron', 10, 'silver'); sell(w, 0, 1, 'iron', 10); }
    assert.ok(have(w, 0, 'silver') <= 5000, `estoque ${stock}, opinião ${op}: ${have(w, 0, 'silver')}`);
  }
});

test('trocar um recurso por outro e destrocar também não dá lucro', () => {
  for (const [iron, timber] of [[100, 20], [20, 100], [60, 60], [300, 300]]) {
    const w = calm();
    Object.assign(w.clans[1].stock, { iron, timber });
    Object.assign(w.clans[0].stock, { iron: 500, timber: 500 });
    w.opinion[1][0] = 100;
    for (let i = 0; i < 6; i++) {
      const paid = priceToBuy(w, 1, 0, 'iron', 10, 'timber'), had = have(w, 0, 'timber');
      if (buy(w, 0, 1, 'iron', 10, 'timber')) break;
      if (buy(w, 0, 1, 'timber', paid, 'iron')) break;
      assert.ok(have(w, 0, 'timber') === had && have(w, 0, 'iron') <= 500, `${iron}/${timber}: ${have(w, 0, 'iron')}`);
    }
  }
});

test('sem comércio em guerra ou com quem odeia você', () => {
  const w = calm();
  w.clans[1].stock.iron = 100;
  w.clans[0].silver = 900;
  w.opinion[1][0] = -50;
  assert.match(refuses(w, 1, 0), /odeia/);
  assert.match(buy(w, 0, 1, 'iron', 10, 'silver'), /comércio/);
  w.opinion[1][0] = 0;
  declareWar(w, 0, 1);
  assert.match(buy(w, 0, 1, 'iron', 10, 'silver'), /comércio/);
});

test('proposta de compra de um rival: aceitar entrega e recebe', () => {
  const w = calm();
  w.clans[0].stock.timber = 50;
  w.clans[2].silver = 300;
  offerToBuy(w, 2, 0, 'timber', 20);
  const [f] = w.offers, s = have(w, 0, 'silver');
  assert.equal(f.m, priceToSell(w, 2, 0, 'timber', 20));
  assert.equal(answerTrade(w, f, true), null);
  assert.deepEqual([have(w, 0, 'timber'), have(w, 0, 'silver'), w.offers.length], [30, s + f.m, 0]);
});

test('IA pesquisa quando pode e compra o que falta', () => {
  const w = calm();
  w.clans.forEach((c, i) => { if (i) c.style = 'agressivo'; });
  w.clans[1].stock.iron = 30;
  manage(w, 1, 'agressivo');
  assert.equal(w.clans[1].tech.blades, 1);
  w.clans[2].stock.fertile = 200;
  w.clans[3].stock.fertile = 0;
  w.clans[1].silver = 900;
  w.clans[1].stock.fertile = 15;
  manage(w, 1, 'agressivo');
  assert.ok(have(w, 1, 'fertile') > 15 && have(w, 1, 'silver') < 900);
});
