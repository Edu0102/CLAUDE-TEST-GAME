import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, tick, spawn, orderMove, orderAttack } from '../src/sim.js';
import { declareWar } from '../src/diplomacy.js';
import { yieldOf } from '../src/economy.js';
import { tickStealth } from '../src/stealth.js';
import { W, GRASS } from '../src/config.js';

function world(type) {
  const w = createWorld(1);
  for (const c of w.clans) c.style = null;
  w.weather = { type, until: Infinity };
  return w;
}

test('o tempo alterna entre limpo e chuva ou ventania, igual para a mesma semente', () => {
  const run = () => {
    const w = createWorld(4), log = [];
    for (let i = 0; i < 20 * 60 * 9; i++) { tick(w); for (const e of w.events) if (e.type === 'weather') log.push(e.now); w.events.length = 0; }
    return log;
  };
  const log = run();
  assert.ok(log.length >= 4);
  log.forEach((now, i) => assert.equal(now === 'clear', i % 2 === 1));
  assert.deepEqual(run(), log);
});

test('chuva: tropa mais lenta, navio igual, mais comida e nada nos outros recursos', () => {
  const walked = (type, unit) => {
    const w = world(type), t = w.towns.find((v) => v.owner === 0);
    w.units = [];
    const at = unit === 'ship' ? [t.dock.wx, t.dock.wy] : [t.tx, t.ty + 3];
    const u = spawn(w, unit, 0, at[0] + 0.5, at[1] + 0.5), far = w.towns.find((v) => v.region === t.region && v !== t) ?? w.towns.find((v) => v.region !== t.region);
    orderMove(w, [u], ...(unit === 'ship' ? [2, 2] : [far.tx, far.ty + 3]));
    let sum = 0;
    for (let i = 0; i < 20; i++) { const { x, y } = u; tick(w); sum += Math.hypot(u.x - x, u.y - y); }
    return sum;
  };
  const ratio = walked('rain', 'axe') / walked('clear', 'axe');
  assert.ok(ratio > 0.75 && ratio < 0.85, `${ratio}`);
  assert.ok(Math.abs(walked('rain', 'ship') / walked('clear', 'ship') - 1) < 0.01);
  const w = world('clear');
  for (const [i, k] of ['fertile', 'iron'].entries()) {
    w.towns.find((t) => t.owner === 0).goods = k;
    w.weather.type = 'clear';
    const dry = yieldOf(w, 0, k);
    assert.ok(dry > 0);
    w.weather.type = 'rain';
    assert.ok(Math.abs(yieldOf(w, 0, k) / dry - (i ? 1 : 1.5)) < 1e-9);
  }
});

test('ventania: a floresta mostra a tropa, o pico continua escondendo', () => {
  const w = world('wind');
  w.units = [];
  const put = (kind) => { const i = w.cover.findIndex((c, j) => c === kind && w.map.region[j] > 0); return spawn(w, 'axe', 0, (i % W) + 0.5, ((i / W) | 0) + 0.5); };
  const wood = put(1), peak = put(2);
  tickStealth(w);
  assert.deepEqual([wood.hidden, peak.hidden], [false, true]);
  w.weather.type = 'clear';
  tickStealth(w);
  assert.deepEqual([wood.hidden, peak.hidden], [true, true]);
});

test('ventania: arqueiro erra perto de 1 em 4, e nenhuma com tempo limpo', () => {
  const missed = (type) => {
    const w = world(type);
    w.units = [];
    declareWar(w, 1, 0);
    for (let i = 0; i < 20 * 21; i++) tick(w);
    for (const t of w.towns) t.cd = 1e9;
    w.folk = [];
    const i = w.map.tiles.findIndex((k, j) => k === GRASS && w.map.region[j] > 0 && [1, 2, 3, 4].every((d) => w.map.region[j + d] === w.map.region[j] && w.cover[j + d] === 0) && w.towns.every((t) => Math.hypot(t.x - (j % W), t.y - ((j / W) | 0)) > 9));
    const x = (i % W) + 0.5, y = ((i / W) | 0) + 0.5;
    const bow = spawn(w, 'bow', 0, x, y), foe = spawn(w, 'spear', 1, x + 4, y);
    Object.assign(foe, { hp: 1e9, maxHp: 1e9, cd: 1e9, scan: 1e9 });
    orderAttack(w, [bow], foe);
    let shots = 0, hits = 0;
    for (let k = 0; k < 20 * 400; k++) { tick(w); for (const e of w.events) { if (e.type === 'arrow') shots++; if (e.type === 'hit' && e.target === foe) hits++; } w.events.length = 0; }
    assert.ok(shots > 200, `${shots}`);
    return (shots - hits) / shots;
  };
  assert.ok(missed('clear') < 0.01);
  const windy = missed('wind');
  assert.ok(windy > 0.17 && windy < 0.33, `${windy}`);
});
