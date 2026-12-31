import test from 'node:test';
import assert from 'node:assert/strict';
import { BONUS, DT, UNITS } from '../src/config.js';
import { createWorld, tick, spawn, orderAttack, orderFormation, recruit, train, planTraining, townsOf, maxHp } from '../src/sim.js';
import { research, researchCost, locked, manage } from '../src/economy.js';

function calm() {
  const w = createWorld(1);
  for (const c of w.clans) c.style = null;
  w.units = [];
  for (const r of w.rel.flat()) if (r) r.state = 'war';
  for (const t of w.towns) t.cd = 1e9;
  return w;
}
const run = (w, seconds, until = () => false) => { for (let t = 0; t < seconds && !until(); t += DT) tick(w); };
const rich = (w, o) => { w.clans[o].silver = 999; Object.assign(w.clans[o].stock, { iron: 999, timber: 999, fertile: 999 }); };
const at = (w, type, o, t, dx = 0) => Object.assign(spawn(w, type, o, t.tx + dx + 0.5, t.ty + 3.5), { hurt: 1e9 });

test('Fúria Thor e Muralha Heimdall só são recrutadas depois da pesquisa', () => {
  const w = calm(), t = townsOf(w, 0)[0];
  for (const type of ['dane', 'shield']) {
    const id = UNITS[type].needs;
    w.clans[0].silver = 999;
    Object.assign(w.clans[0].stock, { iron: 0, timber: 0, fertile: 0 });
    assert.match(recruit(w, t, type), /pesquisas/);
    assert.deepEqual([train(w, 0, type, 3).n, t.queue.length, w.clans[0].silver], [0, 0, 999]);
    assert.match(planTraining(w, 0, type, 3).why, /pesquisa/);
    assert.equal(research(w, 0, id), 'Recursos insuficientes');
    rich(w, 0);
    const { silver, timber } = researchCost(w, 0, id);
    assert.equal(research(w, 0, id), null);
    assert.deepEqual([w.clans[0].silver, w.clans[0].stock.timber], [999 - silver, 999 - timber]);
    assert.match(research(w, 0, id), /máximo/);
    assert.equal(recruit(w, t, type), null);
    assert.ok(locked(w, 1, type), 'vale só para quem pesquisou');
    t.queue = [];
  }
});

test('flechas ferem mais quem não tem escudo e menos quem tem', () => {
  const hurt = (type) => {
    const w = calm(), t = townsOf(w, 0)[0], bow = at(w, 'bow', 1, t, -2), foe = at(w, type, 2, t, 2);
    foe.cd = 1e9;
    orderAttack(w, [bow], foe);
    run(w, 10, () => foe.hp < foe.maxHp);
    return foe.maxHp - foe.hp;
  };
  const plain = hurt('bow');
  assert.ok(Math.abs(hurt('dane') / plain - UNITS.dane.pierced) < 1e-9);
  assert.ok(Math.abs(hurt('shield') / plain - UNITS.shield.pierced) < 1e-9);
  assert.ok(hurt('axe') < plain, 'o escudo do guerreiro segura parte da flecha');
  assert.ok(Math.abs(hurt('spear') / plain - BONUS * UNITS.spear.pierced) < 1e-9);
});

test('contra cidades a Fúria Thor bate o normal, sem a vantagem do triângulo', () => {
  const w = calm(), t = townsOf(w, 1)[0], u = at(w, 'dane', 0, t);
  orderAttack(w, [u], t);
  run(w, 20, () => t.hp < maxHp(t));
  const raw = UNITS.dane.dmg * (1 + w.clans[0].bonus.iron * 0.1);
  assert.ok(Math.abs(maxHp(t) - t.hp - raw) < 1e-6, maxHp(t) - t.hp);
});

test('na formação os escudos vão à frente e os arcos atrás', () => {
  const w = calm(), t = townsOf(w, 0)[0], men = ['bow', 'axe', 'shield', 'bow', 'axe', 'shield'].map((k, i) => at(w, k, 0, t, i - 3));
  const y = t.ty + 6;
  assert.equal(orderFormation(w, men, [[t.tx, y], [t.tx + 1, y]]), null);
  const depth = (k) => Math.max(...men.filter((u) => u.type === k).map((u) => Math.abs(u.order.y - y)));
  assert.ok(depth('shield') < depth('bow'));
});

test('rival junta prata, libera as tropas novas e recruta delas', () => {
  const w = calm();
  w.clans[1].style = 'defensivo';
  Object.assign(w.clans[1].stock, { iron: 0, timber: 40, fertile: 20 });
  w.clans[1].silver = 50;
  Object.assign(w.clans[1].tech, { walls: 1, sails: 1, hull: 1 }); // o que mais essa madeira pagaria
  manage(w, 1, 'defensivo');
  assert.ok(w.clans[1].saving > w.time, 'só falta prata: segura');
  w.clans[1].silver = 130;
  manage(w, 1, 'defensivo');
  assert.ok(!locked(w, 1, 'shield'));
  w.clans[1].silver = 999;
  run(w, 150, () => w.towns.some((v) => v.owner === 1 && v.queue.some((q) => q.type === 'shield')));
  assert.ok(w.towns.some((v) => v.owner === 1 && v.queue.some((q) => q.type === 'shield')));
});
