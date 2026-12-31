import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, UNITS } from '../src/config.js';
import { COUNTER } from '../src/ai.js';
import {
  createWorld, tick, spawn, orderMove, orderAttack, orderBoard, orderStop, recruit, cancelRecruit, setFocus, maxHp, townsOf, popCap, popUsed, income, costOf, splitOrder, train, recall,
} from '../src/sim.js';

// mundo sem IA e sem tropas, para testar uma regra por vez
function quiet(seed = 1) {
  const w = createWorld(seed);
  for (const c of w.clans) c.style = null;
  w.units = [];
  for (const r of w.rel.flat()) if (r) r.state = 'war';
  return w;
}
const run = (w, seconds, until = () => false) => {
  for (let t = 0; t < seconds; t += DT) { tick(w); if (until()) return true; }
  return until();
};
const at = (w, type, owner, town, dx = 0) => spawn(w, type, owner, town.tx + dx + 0.5, town.ty + 3.5);

test('cidade cresce sozinha até Fortaleza', () => {
  const w = quiet(), t = townsOf(w, 0)[0];
  run(w, 700, () => t.level === 3);
  assert.equal(t.level, 3);
});

test('triângulo de tropas: quem tem vantagem vence o duelo', () => {
  for (const type of ['axe', 'spear', 'bow']) {
    const w = quiet(), t = townsOf(w, 0)[0];
    for (const town of w.towns) { town.cd = 1e9; }
    const a = at(w, type, 1, t, -1), b = at(w, UNITS[type].beats, 2, t, 1);
    a.hurt = b.hurt = 1e9;
    run(w, 60, () => a.hp <= 0 || b.hp <= 0);
    assert.ok(a.hp > 0 && b.hp <= 0, `${type} deveria vencer ${b.type}`);
  }
});

test('triângulo: guerreiro vence arqueiro, arqueiro vence lanceiro, lanceiro vence guerreiro, e a IA responde com quem vence', () => {
  assert.deepEqual(['axe', 'bow', 'spear'].map((k) => UNITS[k].beats), ['bow', 'spear', 'axe']);
  assert.deepEqual(['axe', 'bow', 'spear'].map((k) => COUNTER[k]), ['spear', 'axe', 'bow']);
});

test('ordem para outra ilha: sem navio avisa, com navio atravessa sozinha', () => {
  const w = quiet(), home = townsOf(w, 0)[0], goal = townsOf(w, 1)[0];
  const troops = Array.from({ length: 12 }, (_, i) => at(w, 'axe', 0, home, (i % 5) - 2));
  assert.match(orderMove(w, troops, goal.tx, goal.ty + 5), /drakkar/);
  for (let i = 0; i < 2; i++) spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
  goal.cd = 1e9;
  assert.equal(orderMove(w, troops, goal.tx, goal.ty + 5), null);
  assert.ok(run(w, 200, () => troops.every((u) => !u.aboard && u.region === goal.region)), 'todas desembarcam');
});

test('embarque respeita a capacidade e quem sobra fica em terra', () => {
  const w = quiet(), home = townsOf(w, 0)[0];
  const troops = Array.from({ length: 13 }, (_, i) => at(w, 'spear', 0, home, (i % 5) - 2));
  const ship = spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
  assert.match(orderBoard(w, troops, ship), /3 ficaram/);
  run(w, 90);
  assert.equal(ship.cargo.length, 10);
  assert.equal(w.units.length, 4);
});

test('navio afundado leva a tropa junto', () => {
  const w = quiet(), home = townsOf(w, 0)[0];
  const u = at(w, 'axe', 0, home);
  const ship = spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
  orderBoard(w, [u], ship);
  assert.ok(run(w, 60, () => ship.cargo.length === 1));
  ship.hp = 1;
  const foe = spawn(w, 'ship', 1, ship.x + 2, ship.y);
  assert.ok(run(w, 30, () => ship.hp <= 0) && foe.hp > 0);
  assert.equal(u.hp, 0);
  assert.equal(w.clans[0].stats.lost, 2);
});

test('conquista troca o dono, limpa a fila e derruba clã sem cidades', () => {
  const w = quiet(), t = townsOf(w, 1)[0];
  recruit(w, t, 'axe');
  const orphan = at(w, 'bow', 1, townsOf(w, 0)[0], 30);
  t.hp = 5;
  orderAttack(w, [at(w, 'axe', 0, t)], t);
  assert.ok(run(w, 20, () => t.owner === 0));
  assert.deepEqual([t.queue.length, t.level, w.clans[1].alive, orphan.hp], [0, 0, false, 0]);
});

test('último clã de pé vence', () => {
  const w = quiet();
  for (const o of [1, 2, 3]) {
    const t = townsOf(w, o)[0];
    t.hp = 1;
    orderAttack(w, [at(w, 'axe', 0, t)], t);
  }
  assert.ok(run(w, 30, () => w.winner !== null));
  assert.equal(w.winner, 0);
});

test('recrutar cobra, cancelar devolve, foco preserva a proporção de vida', () => {
  const w = quiet(), t = townsOf(w, 0)[0];
  assert.equal(recruit(w, t, 'axe'), null);
  assert.equal(w.clans[0].silver, 160);
  cancelRecruit(w, t, 0);
  assert.equal(w.clans[0].silver, 200);
  w.clans[0].silver = 10;
  assert.match(recruit(w, t, 'axe'), /Prata/);
  t.hp = maxHp(t) / 2;
  setFocus(t, 'def');
  assert.equal(t.hp, maxHp(t) / 2);
  setFocus(t, 'eco');
  assert.equal(t.hp, maxHp(t) / 2);
});

test('ordens em fila são cumpridas e parar esvazia a fila', () => {
  const w = quiet(), t = townsOf(w, 0)[0], u = at(w, 'axe', 0, t);
  orderMove(w, [u], t.tx + 3, t.ty + 2);
  orderMove(w, [u], t.tx - 3, t.ty + 2, { queue: true });
  assert.equal(u.queue.length, 1);
  run(w, 20);
  assert.ok(Math.abs(u.x - (t.tx - 2.5)) < 1, `parou em ${u.x - t.tx}`);
  orderMove(w, [u], t.tx + 3, t.ty + 2);
  orderMove(w, [u], t.tx, t.ty + 2, { queue: true });
  orderStop([u]);
  assert.deepEqual([u.order, u.queue.length], [null, 0]);
});

test('tropas mandadas a uma cidade enfrentam os guardas antes', () => {
  const w = quiet(), t = w.towns.find((v) => v.owner === -1);
  t.cd = 1e9;
  const guard = at(w, 'spear', -1, t);
  orderAttack(w, [at(w, 'axe', 0, t, 2), at(w, 'axe', 0, t, 3)], t);
  assert.ok(run(w, 20, () => guard.hp <= 0));
  assert.equal(t.owner, -1);
  assert.ok(run(w, 60, () => t.owner === 0), 'depois tomam a cidade');
});

test('exército cheio ainda consegue construir drakkar', () => {
  const w = quiet(), t = townsOf(w, 0)[0];
  while (popUsed(w, 0) < popCap(w, 0)) at(w, 'axe', 0, t);
  w.clans[0].silver = 1000;
  assert.match(recruit(w, t, 'axe'), /espaço/);
  assert.equal(recruit(w, t, 'ship'), null);
});

test('recurso da ilha rende na proporção das cidades e muda com a conquista', () => {
  const w = quiet();
  const mine = w.map.isles.find((i) => i?.kind === 'silver' && i.home >= 0), me = mine.home;
  const free = w.towns.find((t) => t.region === mine.region && t.owner === -1);
  assert.equal(w.clans[me].bonus.silver, 0.5);
  const before = income(w, me);
  free.hp = 1;
  orderAttack(w, [at(w, 'axe', me, free)], free);
  assert.ok(run(w, 20, () => free.owner === me));
  assert.equal(w.clans[me].bonus.silver, 1);
  run(w, 60); // a cidade tomada precisa repor os cidadãos
  assert.ok(income(w, me) > before + 0.45);
  const port = townsOf(w, 0)[0], full = costOf(w, port, 'ship');
  w.clans[0].bonus.timber += 2;
  assert.ok(costOf(w, port, 'ship') < full);
  assert.equal(costOf(w, port, 'axe'), 40);
});

// o clã 0 com uma cidade para cada foco pedido
function realm(...focus) {
  const w = quiet();
  w.towns.forEach((t, i) => { if (t.owner === 0) t.owner = -1; if (i < focus.length) Object.assign(t, { owner: 0, focus: focus[i], level: 3 }); });
  w.clans[0].silver = 1e5;
  return w;
}
const shares = (w, n) => Object.fromEntries(w.towns.filter((t) => t.owner === 0).map((t, i) => [i + t.focus, splitOrder(w, 0, n).find((p) => p.town === t).n]));

test('treinamento divide 3:2:1 por cidade e a sobra vai para a prioridade maior', () => {
  assert.deepEqual(shares(realm('eco', 'def', 'mil'), 12), { '0eco': 2, '1def': 4, '2mil': 6 });
  assert.deepEqual(shares(realm('eco', 'def', 'mil'), 13), { '0eco': 2, '1def': 4, '2mil': 7 });
  assert.deepEqual(shares(realm('mil', 'mil', 'eco'), 7), { '0mil': 3, '1mil': 3, '2eco': 1 });
  assert.deepEqual(shares(realm('eco', 'def', 'mil'), 1), { '0eco': 0, '1def': 0, '2mil': 1 });
});

test('fila cheia passa a parte dela adiante e nada passa do limite', () => {
  const w = realm('eco', 'def', 'mil');
  w.towns[2].queue = Array.from({ length: 8 }, () => ({ type: 'axe', cost: 0 }));
  assert.deepEqual(shares(w, 12), { '0eco': 4, '1def': 6, '2mil': 2 });
  assert.deepEqual(shares(w, 99), { '0eco': 10, '1def': 10, '2mil': 2 });
});

test('treinar cobra o preço certo e explica o que não coube', () => {
  const w = realm('eco', 'mil');
  w.clans[0].silver = 200;
  const r = train(w, 0, 'axe', 20);
  assert.equal(r.why, 'falta de prata');
  assert.equal(w.towns[0].queue.length + w.towns[1].queue.length, r.n);
  assert.equal(w.clans[0].silver, 200 - r.cost);
  assert.ok(w.clans[0].silver >= 0 && w.clans[0].silver < 40);
  w.clans[0].silver = 1e5;
  assert.equal(train(w, 0, 'ship', 9).n, 6);
  assert.equal(train(w, 0, 'ship', 1).why, 'limite de 6 drakkars');
  const poor = realm();
  assert.equal(train(poor, 0, 'axe', 5).n, 0);
});

const nearest = (w, u) => w.towns.filter((t) => t.owner === 0).sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];

test('recolher divide 3:2:1 entre Defesa, Economia e Militar, atravessando o mar', () => {
  const w = realm('def', 'eco', 'mil'), [def, eco, mil] = w.towns;
  const units = Array.from({ length: 12 }, (_, i) => spawn(w, 'axe', 0, mil.tx + 0.5 + (i % 4), mil.ty + 3.5));
  // 12 tropas: 6 na Defesa, 4 na Economia, 2 na Militar; def e eco dividem a ilha
  for (let i = 0; i < 2; i++) spawn(w, 'ship', 0, mil.dock.wx + 0.5, mil.dock.wy + 0.5);
  assert.deepEqual(recall(w, units), { n: 12, stuck: 0 });
  for (let i = 0; i < 20 * 120; i++) tick(w);
  const at = units.map((u) => nearest(w, u));
  assert.deepEqual([def, eco, mil].map((t) => at.filter((x) => x === t).length), [6, 4, 2]);
  assert.ok(units.every((u) => !u.aboard));
});

test('recolher sem drakkar cancela o ataque e avisa quem ficou', () => {
  const w = realm('def'), home = w.towns[0], away = w.towns.find((t) => t.region !== home.region);
  const u = spawn(w, 'axe', 0, away.tx + 0.5, away.ty + 3.5);
  u.order = { type: 'move', x: 1, y: 1 };
  assert.deepEqual(recall(w, [u]), { n: 1, stuck: 1 });
  assert.equal(u.order, null);
  assert.deepEqual(recall(w, []), { n: 0, stuck: 0 });
});

test('recolher traz de volta quem já está a bordo', () => {
  const w = realm('def'), home = w.towns[0], other = w.towns.find((t) => t.region !== home.region);
  const ship = spawn(w, 'ship', 0, other.dock.wx + 0.5, other.dock.wy + 0.5);
  const u = spawn(w, 'axe', 0, home.tx + 0.5, home.ty + 3.5);
  w.units = w.units.filter((x) => x !== u);
  u.aboard = ship;
  ship.cargo.push(u);
  assert.deepEqual(recall(w, [ship]), { n: 1, stuck: 0 });
  for (let i = 0; i < 20 * 90; i++) tick(w);
  assert.equal(u.aboard, null);
  assert.equal(u.region, home.region);
});
