import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, orderAttack, orderMove, popUsed, spawn, strike, tick, townsOf } from '../src/sim.js';
import { spots } from '../src/path.js';
import { JARL, enthrone, heirIn, jarlOf } from '../src/jarl.js';
import { UNITS } from '../src/config.js';
import { nameOf } from '../src/veterans.js';

// jarl do jogador e dois lanceiros junto da capital, ninguém mais e nenhum rival pensando
function camp() {
  const w = createWorld(3), t = townsOf(w, 0)[0], j = jarlOf(w, 0);
  for (const c of w.clans) c.style = undefined;
  w.units = [j];
  Object.assign(w.rel[0][1], { state: 'war', warAt: null });
  Object.assign(j, { x: t.x, y: t.y + 3, home: { x: t.x, y: t.y + 3 } });
  const put = (type, o, dx, dy) => spawn(w, type, o, t.x + dx, t.y + dy);
  const run = (s) => { const seen = []; for (const end = w.time + s; w.time < end;) { tick(w); seen.push(...w.events.filter((e) => e.type === 'jarl')); w.events.length = 0; } return seen; };
  return { w, t, j, put, run };
}
const blow = (w, u, foe) => { const hp = foe.hp; strike(w, u, foe); return hp - foe.hp; };

test('cada clã começa com um jarl, fora do limite de tropas', () => {
  const w = createWorld(3);
  for (const o of [0, 1, 2, 3]) {
    assert.equal(w.units.filter((u) => u.owner === o && u.type === 'jarl').length, 1);
    assert.equal(popUsed(w, o), 4);
  }
});

test('as tropas perto do jarl batem mais forte; as de longe e as de outro clã, não', () => {
  const { w, j, put, run } = camp();
  const near = put('axe', 0, 1, 3), far = put('axe', 0, JARL.range + 3, 3), dummy = put('shield', 1, 0, 3);
  Object.assign(dummy, { hp: 1e6, maxHp: 1e6, cd: 1e9 });
  run(0.3);
  assert.ok(Math.abs(blow(w, near, dummy) / blow(w, far, dummy) - 1 - JARL.dmg) < 1e-9);
  assert.equal(blow(w, j, dummy), blow(w, far, dummy), 'o bônus não vale para ele mesmo');
  assert.ok(!(dummy.led > w.time));
});

test('em chamas perto do jarl até o recruta corre para a água', () => {
  const { put, run } = camp();
  const near = put('axe', 0, 1, 3), far = put('axe', 0, JARL.range + 3, 3);
  run(0.3);
  for (const u of [near, far]) u.blaze = 3;
  run(0.1);
  assert.ok(near.flee);
  assert.ok(!far.flee && far.dash);
});

test('com o bando ele fica atrás da linha; a ordem só dele é obedecida', () => {
  for (const alone of [false, true]) {
    const { w, t, j, put, run } = camp();
    const men = spots(w.map, t.region, t.tx, t.ty + 5, 3).map(([x, y]) => spawn(w, 'axe', 0, x + 0.5, y + 0.5)), foe = Object.assign(put('shield', 1, 0, 9), { hp: 1e6, maxHp: 1e6, cd: 1e9 });
    foe.home = { x: foe.x, y: foe.y };
    orderAttack(w, alone ? [j] : [j, ...men], foe);
    run(8);
    const d = (u) => Math.hypot(u.x - foe.x, u.y - foe.y);
    if (alone) assert.ok(d(j) < 1.5, `foi até o inimigo: ${d(j)}`);
    else assert.ok(d(j) > Math.max(...men.map(d)), `${d(j)} atrás de ${men.map(d)}`);
  }
});

test('recuar em grupo leva o jarl junto, mesmo com inimigo perto', () => {
  const { w, t, j, put, run } = camp();
  const men = [-1, 0, 1].map((dx) => put('axe', 0, dx, 8));
  Object.assign(j, { x: t.x, y: t.y + 9 });
  Object.assign(put('shield', 1, 0, 12), { cd: 1e9 });
  orderMove(w, [j, ...men], t.x, t.y + 3);
  run(0.2);
  const y = j.y;
  run(1.5);
  assert.ok(j.y < y - 1);
});

test('o jarl cai e o melhor veterano herda, com o mesmo nome', () => {
  const { w, j, put, run } = camp();
  const good = Object.assign(put('bow', 0, 1, 3), { rank: 2, kills: 9 }), other = Object.assign(put('axe', 0, 2, 3), { rank: 2, kills: 6 });
  const name = nameOf(w, good);
  j.hp = 1;
  strike(w, put('axe', 1, 0, 3), j);
  assert.equal(jarlOf(w, 0), undefined);
  assert.equal(heirIn(w, 0), JARL.heir);
  w.units = [good, other];
  assert.deepEqual(run(JARL.heir - 1).map((e) => e.now), ['dead']);
  assert.deepEqual(run(2).map((e) => e.now), ['heir']);
  assert.equal(jarlOf(w, 0), good);
  assert.deepEqual([good.type, good.rank, good.maxHp, nameOf(w, good)], ['jarl', 0, UNITS.jarl.hp, name]);
  assert.equal(other.type, 'axe');
});

test('jarl que afunda com o drakkar morre; sem veterano, outro chega na cidade', () => {
  const { w, t, j, put, run } = camp();
  const ship = spawn(w, 'ship', 0, t.dock.wx + 0.5, t.dock.wy + 0.5), foe = put('axe', 1, 0, 3);
  Object.assign(j, { aboard: ship });
  ship.cargo.push(j);
  w.units = [ship];
  assert.equal(jarlOf(w, 0), j, 'a bordo ele ainda é o jarl');
  ship.hp = 1;
  strike(w, foe, ship);
  assert.equal(j.hp, 0);
  run(JARL.heir + 1);
  const heir = jarlOf(w, 0);
  assert.ok(heir && heir !== j);
  assert.ok(Math.hypot(heir.x - t.x, heir.y - t.y) < 6);
});

test('partida salva sem jarl ganha o seu ao continuar', () => {
  const w = createWorld(3);
  w.units = w.units.filter((u) => u.type !== 'jarl');
  enthrone(w);
  enthrone(w);
  for (const o of [0, 1, 2, 3]) assert.equal(w.units.filter((u) => u.owner === o && u.type === 'jarl').length, 1);
});
