import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, tick, townsOf, popCap, townIncome, income, spawn } from '../src/sim.js';
import { declareWar } from '../src/diplomacy.js';
import { jobs, staff } from '../src/folk.js';
import { idx } from '../src/map.js';

function calm(seed = 1) {
  const w = createWorld(seed);
  for (const c of w.clans) c.style = null;
  w.units = [];
  return w;
}
const run = (w, s) => { for (let i = 0; i < s * 20; i++) tick(w); };
const folkOf = (w, t) => w.folk.filter((f) => f.town === t);
function war(w) {
  declareWar(w, 1, 0);
  run(w, 21);
}

test('cidades dos clãs começam com cidadãos, e com todos trabalhando a renda é a cheia', () => {
  const w = calm();
  for (const t of w.towns) assert.equal(folkOf(w, t).length, t.owner < 0 ? 0 : 3);
  const t = townsOf(w, 0)[0];
  assert.equal(staff(t), 1);
  assert.equal(townIncome(t), 0.9 * 1.5);
});

test('cidadãos andam por vários lugares sem sair da ilha nem entrar em construção', () => {
  for (const seed of [1, 2, 3, 4]) {
    const w = calm(seed), seen = new Map(w.folk.map((f) => [f, new Set()]));
    for (let i = 0; i < 20 * 90; i++) {
      tick(w);
      for (const [f, ways] of seen) {
        assert.equal(w.map.region[idx(f.x | 0, f.y | 0)], f.region);
        if (f.until) ways.add(f.way);
      }
    }
    for (const ways of seen.values()) assert.ok(ways.size >= 2, `parado, semente ${seed}`);
  }
});

test('matar cidadãos derruba a renda, e a cidade os repõe em paz', () => {
  const w = calm(), t = townsOf(w, 0)[0], full = townIncome(t);
  w.folk = w.folk.filter((f) => f.town !== t);
  tick(w);
  assert.ok(Math.abs(townIncome(t) - full * 0.25) < 1e-9);
  run(w, 40);
  assert.equal(folkOf(w, t).length, jobs(t));
  assert.ok(townIncome(t) >= full);
});

test('inimigo por perto: cidadãos se escondem na cidade e a renda cai; depois voltam', () => {
  const w = calm();
  war(w);
  const t = townsOf(w, 0)[0], before = income(w, 0);
  const foe = spawn(w, 'axe', 1, t.x, t.y + 3);
  foe.hp = foe.maxHp = 1e6;
  t.hp = 1e6;
  run(w, 20);
  const left = folkOf(w, t);
  assert.ok(left.every((f) => f.aboard === t), 'escondidos');
  assert.ok(income(w, 0) < before);
  w.units = [];
  run(w, 60);
  assert.equal(folkOf(w, t).filter((f) => !f.aboard).length, jobs(t));
});

test('tropa inimiga mata cidadão ao alcance; em paz não encosta', () => {
  for (const fight of [false, true]) {
    const w = calm(2);
    if (fight) war(w);
    const t = townsOf(w, 0)[0], f = folkOf(w, t)[0];
    t.cd = 1e9;
    f.way = t.ways.at(-2);
    f.step = null;
    spawn(w, 'bow', 1, f.x + 1, f.y);
    let slain = 0;
    for (let i = 0; i < 100; i++) { tick(w); slain += w.events.filter((e) => e.type === 'slain').length; w.events.length = 0; }
    assert.equal(slain > 0, fight);
  }
});

test('cidade tomada leva os cidadãos junto', () => {
  const w = calm(), t = townsOf(w, 0)[0];
  t.owner = 2;
  tick(w);
  assert.ok(folkOf(w, t).every((f) => f.owner === 2));
});

test('no Ragnarök o limite de tropas encolhe e passa a depender do território', () => {
  const w = calm();
  w.towns.forEach((t, i) => { t.owner = i < 9 ? 0 : 1; t.level = 2; });
  assert.equal(popCap(w, 0), 100);
  Object.assign(w, { doom: true, doomAt: 900, time: 900 });
  assert.equal(popCap(w, 0), 100);
  w.time = 1500;
  assert.ok(popCap(w, 0) < 100 && popCap(w, 0) > popCap(w, 1));
});
