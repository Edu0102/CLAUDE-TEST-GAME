import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, spawn, tick, townsOf, orderAttack, maxHp } from '../src/sim.js';
import { FIRE, ignite } from '../src/fire.js';
import { towersOf, TOWERS } from '../src/towers.js';

// mundo parado, sem rivais pensando, tropas nem mudança de tempo; a cidade 1 é o alvo
function world(type = 'clear') {
  const w = createWorld(1);
  for (const c of w.clans) c.style = undefined;
  w.units = [];
  w.weather = { type, until: Infinity };
  for (const [a, b] of [[0, 1], [1, 0]]) Object.assign(w.rel[a][b], { state: 'war', since: 0, warAt: null });
  const [t] = townsOf(w, 1);
  t.cd = 1e9; // a cidade não atira
  return { w, t, clan: w.clans[0] };
}
const run = (w, s) => { for (let i = 0; i < s * 20; i++) tick(w); };
const raise = (tower, level = 1) => Object.assign(tower, { level, hp: TOWERS[level - 1].hp, cd: 1e9 });
function archers(w, t, n, torch = true) {
  const bows = Array.from({ length: n }, (_, i) => spawn(w, 'bow', 0, t.x - 1 + i * 0.7, t.y + 4));
  for (const u of bows) Object.assign(u, { torch, hp: 1e6, maxHp: 1e6 });
  orderAttack(w, bows, t);
  return bows;
}

test('flecha incendiária gasta madeira e acende; a comum não', () => {
  for (const torch of [true, false]) {
    const { w, t, clan } = world();
    clan.stock.timber = 100;
    archers(w, t, 1, torch);
    run(w, 1);
    assert.equal(t.fire > 0, torch);
    assert.equal(clan.stock.timber < 99, torch);
    assert.equal(w.events.filter((e) => e.type === 'blaze').length, torch ? 1 : 0);
  }
});

test('sem madeira a flecha sai comum', () => {
  const { w, t, clan } = world();
  clan.stock.timber = 0;
  archers(w, t, 1);
  run(w, 1);
  assert.equal(t.fire, 0);
  assert.ok(t.hp < maxHp(t));
});

test('uma salva não gasta mais madeira do que o fogo comporta', () => {
  const { w, t, clan } = world();
  clan.stock.timber = 100;
  archers(w, t, 12);
  run(w, 0.2);
  assert.equal(w.arrows.filter((a) => a.lit).length, FIRE.max / FIRE.arrow);
  assert.ok(clan.stock.timber >= 100 - (FIRE.max / FIRE.arrow) * FIRE.cost.timber);
});

test('flecha contra tropa nunca sai em chamas', () => {
  const { w, t, clan } = world();
  clan.stock.timber = 100;
  const foe = spawn(w, 'spear', 1, t.x, t.y + 6);
  Object.assign(foe, { hp: 1e6, maxHp: 1e6 });
  const [bow] = archers(w, t, 1);
  orderAttack(w, [bow], foe);
  run(w, 3);
  assert.ok(foe.hp < 1e6);
  assert.ok(clan.stock.timber >= 100);
});

test('o fogo fere aos poucos, impede o conserto e se apaga sozinho', () => {
  const { w, t } = world();
  ignite(w, t, 0, FIRE.max);
  run(w, 10);
  assert.ok(Math.abs(maxHp(t) - t.hp - 10 * FIRE.dmg) <= FIRE.dmg, `${t.hp}`);
  run(w, 10.1);
  assert.equal(t.fire, 0);
  const { hp } = t;
  run(w, 5);
  assert.equal(t.hp, hp);
  run(w, 10);
  assert.ok(t.hp > hp);
});

test('tropas do dono apagam; as do inimigo e as que lutam, não', () => {
  const left = (owner, target) => {
    const { w, t } = world();
    ignite(w, t, 0, FIRE.max);
    // tropa parada, sem procurar alvo, só para contar quem apaga
    for (let i = 0; i < 4; i++) Object.assign(spawn(w, 'axe', owner, t.x - 1 + i, t.y + 3), { hp: 1e6, scan: 1e9, order: null });
    for (let i = 0; i < 60; i++) { for (const u of w.units) u.target = target ? { hp: 1, owner: 0, x: u.x, y: u.y, region: u.region } : null; tick(w); }
    return t.fire;
  };
  assert.ok(Math.abs(left(1) - (FIRE.max - 3 * (1 + 4 * FIRE.crew))) < 0.1);
  assert.ok(Math.abs(left(0) - (FIRE.max - 3)) < 0.1);
  assert.ok(Math.abs(left(1, true) - (FIRE.max - 3)) < 0.1);
});

test('chuva apaga em 2 segundos e não deixa acender', () => {
  const { w, t, clan } = world();
  ignite(w, t, 0, FIRE.max);
  w.weather.type = 'rain';
  run(w, 2);
  assert.equal(t.fire, 0);
  clan.stock.timber = 100;
  archers(w, t, 3);
  run(w, 4);
  assert.equal(t.fire, 0);
  assert.ok(clan.stock.timber >= 100);
  ignite(w, t, 0);
  assert.equal(t.fire, 0);
});

test('ventania mantém o fogo e o passa às torres da cidade; com tempo limpo não passa', () => {
  for (const type of ['wind', 'clear']) {
    const { w, t } = world(type), own = towersOf(w, t);
    own.forEach((o) => raise(o, 3));
    ignite(w, t, 0, FIRE.max);
    run(w, 12);
    const windy = type === 'wind';
    assert.deepEqual(own.map((o) => o.fire > 0), [windy, windy]);
    assert.equal(t.fire === FIRE.max, windy);
    assert.ok(w.towns.every((o) => o === t || !o.fire), 'não pula para outra cidade');
  }
});

test('o vento não acende lugar de torre vazio', () => {
  const { w, t } = world('wind');
  ignite(w, t, 0, FIRE.max);
  run(w, 12);
  assert.ok(towersOf(w, t).every((o) => !o.fire && !o.hp));
});

test('o fogo derruba torre, mas não toma cidade', () => {
  const { w, t } = world('wind'), [tower] = towersOf(w, t);
  raise(tower);
  for (const b of [t, tower]) ignite(w, b, 0, FIRE.max);
  run(w, 90);
  assert.deepEqual([tower.hp, tower.level, tower.fire], [0, 0, 0]);
  assert.equal(t.owner, 1);
  assert.ok(t.hp >= maxHp(t) * FIRE.floor);
});

test('cidade tomada deixa de queimar, torres inclusive', () => {
  const { w, t, clan } = world('wind'), [tower] = towersOf(w, t);
  raise(tower, 2);
  clan.stock.timber = 100;
  for (const b of [t, tower]) ignite(w, b, 0, FIRE.max / 2);
  t.hp = 1;
  archers(w, t, 1);
  while (t.owner === 1 && w.time < 20) tick(w);
  assert.equal(t.owner, 0);
  assert.deepEqual([t.fire, tower.fire, tower.level], [0, 0, 1]);
});

test('rivais usam fogo quando têm madeira e mandam tropas apagar', () => {
  const { w, t } = world();
  w.clans[1].style = 'defensivo';
  const [tower] = towersOf(w, t);
  raise(tower, 3);
  const bow = spawn(w, 'bow', 1, t.x, t.y + 4), men = Array.from({ length: 3 }, (_, i) => spawn(w, 'axe', 1, t.x - 1 + i, t.y + 4));
  w.clans[1].stock.timber = 200;
  ignite(w, tower, 0, FIRE.max);
  run(w, 2.1);
  assert.equal(bow.torch, true);
  assert.ok(men.some((u) => u.order?.type === 'move' && Math.hypot(u.order.x - tower.x, u.order.y - tower.y) < 5));
  run(w, 8);
  assert.ok(tower.fire < FIRE.max - 11, `${tower.fire}`);
});
