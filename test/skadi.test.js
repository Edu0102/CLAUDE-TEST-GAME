import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, UNITS, SAND, GRASS, W } from '../src/config.js';
import { createWorld, tick, spawn, orderAttack, townsOf } from '../src/sim.js';

// duas ilhas vizinhas: o par de praias mais próximo entre elas
function shores() {
  const w = createWorld(7);
  for (const c of w.clans) c.style = null;
  w.units = [];
  for (const r of w.rel.flat()) if (r) r.state = 'war';
  for (const t of w.towns) t.cd = 1e9;
  w.folk = [];
  const sand = w.map.coast.map((l) => l.filter((c) => w.map.tiles[c.ly * W + c.lx] === SAND));
  let best = null;
  for (let a = 1; a < sand.length; a++) for (let b = a + 1; b < sand.length; b++) for (const p of sand[a]) for (const q of sand[b]) {
    const d = Math.hypot(p.lx - q.lx, p.ly - q.ly);
    if (!best || d < best.d) best = { d, p, q };
  }
  const put = (type, o, c) => spawn(w, type, o, c.lx + 0.5, c.ly + 0.5);
  return { w, ...best, put };
}
const run = (w, s, until = () => false) => { for (let t = 0; t < s && !until(); t += DT) tick(w); };

test('a Guarda Skadi acerta da praia de uma ilha quem está na areia da outra; o arco comum não alcança', () => {
  for (const [type, hits] of [['skadi', true], ['bow', false]]) {
    const { w, d, p, q, put } = shores();
    assert.ok(d > UNITS.bow.range && d < UNITS.skadi.range, d);
    put(type, 0, p);
    const foe = put('axe', 1, q);
    run(w, 6);
    assert.equal(foe.hp < foe.maxHp, hits, type);
  }
});

test('em outra ilha não atira em quem está na grama; navio, só com o Fogo ligado', () => {
  const { w, p, q, put } = shores(), skadi = put('skadi', 0, p), foe = put('axe', 1, q), ship = spawn(w, 'ship', 1, p.wx + 0.5, p.wy + 0.5);
  ship.cd = 1e9;
  w.map.tiles[q.ly * W + q.lx] = GRASS;
  const rel = w.rel[0][1];
  rel.state = 'neutral';
  assert.match(orderAttack(w, [skadi], ship), /Ligue o Fogo/);
  assert.match(orderAttack(w, [skadi], foe), /drakkar/);
  assert.deepEqual([rel.state, skadi.order], ['neutral', null], 'ordem impossível não abre guerra');
  rel.state = 'war';
  run(w, 6);
  assert.deepEqual([foe.hp, ship.hp, w.arrows.length], [foe.maxHp, ship.maxHp, 0]);
});

test('na própria ilha acerta tropa na grama e cidade, de longe', () => {
  const { w } = shores(), t = townsOf(w, 1)[0], skadi = spawn(w, 'skadi', 0, t.tx + 0.5, t.ty + 3.5);
  const foe = spawn(w, 'axe', 1, t.tx + 0.5, t.ty + 2.5);
  assert.equal(w.map.tiles[(foe.y | 0) * W + (foe.x | 0)], GRASS);
  run(w, 4, () => foe.hp < foe.maxHp);
  assert.ok(foe.hp < foe.maxHp);
  foe.hp = 0;
  const before = t.hp;
  assert.equal(orderAttack(w, [skadi], t), null);
  run(w, 6, () => t.hp < before);
  assert.ok(t.hp < before);
});

test('mandado atacar a areia da ilha vizinha, atira da própria praia sem pedir drakkar', () => {
  const { w, p, q, put } = shores(), skadi = put('skadi', 0, p), foe = put('shield', 1, q);
  assert.equal(orderAttack(w, [skadi], foe), null);
  run(w, 6);
  assert.ok(foe.hp < foe.maxHp);
  assert.equal(skadi.region, w.map.region[p.ly * W + p.lx]);
});

test('puxa o arco antes de soltar, também no primeiro tiro', () => {
  const { w, p, q, put } = shores(), skadi = put('skadi', 0, p);
  put('shield', 1, q);
  run(w, 3, () => w.arrows.length);
  assert.ok(skadi.struck >= UNITS.skadi.draw - DT && skadi.drawn === 0, skadi.struck);
  run(w, UNITS.skadi.cd - UNITS.skadi.draw / 2);
  assert.ok(skadi.drawn > 0, 'puxa de novo enquanto recarrega');
});

test('com névoa, enxerga até onde atira', () => assert.ok(UNITS.skadi.sight > UNITS.skadi.range));
