import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setMode, spawn, tick, townsOf } from '../src/sim.js';
import { build, towersOf, ALTAR } from '../src/towers.js';
import { RITES, ritesOf, FAITH, WARN, REST, altarOf, cast, offerFood, faithRate } from '../src/rituals.js';
import { visible } from '../src/stealth.js';
import { damage } from '../src/sim.js';
import { FOREST } from '../src/config.js';

function calm(seed = 1) {
  const w = createWorld(seed);
  for (const c of w.clans) c.style = undefined;
  w.units = [];
  w.clans[0].silver = 5000;
  w.weather.until = Infinity;
  return w;
}
const run = (w, s) => { for (let i = 0; i < s * 20; i++) tick(w); };
function withAltar(w = calm()) {
  const town = townsOf(w, 0)[0], [pad] = towersOf(w, town);
  assert.equal(build(w, pad, true), null);
  run(w, ALTAR.time + 0.1);
  w.clans[0].faith = 100;
  return { w, c: w.clans[0], town, pad };
}

test('altar: um por clã, no lugar de uma torre, e só ele rende Fé', () => {
  const w = calm(), [a, b] = towersOf(w, townsOf(w, 0)[0]), c = w.clans[0], { silver } = c;
  assert.equal(faithRate(w, 0), 0);
  assert.match(cast(w, 0, 'odin', 5, 5), /altar/);
  assert.equal(build(w, a, true), null);
  assert.equal(silver - c.silver, ALTAR.cost.silver);
  run(w, 10);
  assert.equal(c.faith, 0);
  assert.match(cast(w, 0, 'odin', 5, 5), /altar/, 'em obra não vale');
  run(w, 10.2);
  assert.deepEqual([a.altar, a.level, Math.round(a.hp)], [true, 1, ALTAR.hp]);
  assert.match(build(w, b, true), /já tem um altar/);
  c.faith = 0;
  run(w, 60);
  assert.ok(Math.abs(c.faith - 12) < 0.1, c.faith);
  run(w, 600);
  assert.equal(c.faith, FAITH.max);
});

test('perder o altar corta a Fé pela metade e libera o lugar', () => {
  const { w, c, town, pad } = withAltar();
  Object.assign(w.rel[0][1], { state: 'war', since: 0, warAt: null });
  Object.assign(w.rel[1][0], { state: 'war', since: 0, warAt: null });
  const rival = w.clans[1];
  town.hp = 0.1;
  spawn(w, 'axe', 1, town.x, town.y + 2);
  w.towns.find((t) => t !== town && t.owner === -1).owner = 0;
  rival.faith = 40;
  for (let i = 0; i < 200 && town.owner === 0; i++) tick(w);
  assert.equal(town.owner, 1);
  assert.ok(c.faith > 49 && c.faith < 52, c.faith);
  assert.ok(rival.faith >= 40, 'quem toma não perde Fé');
  assert.deepEqual([pad.altar, pad.hp, altarOf(w, 0)], [false, 0, undefined]);
});

test('oferenda troca comida por Fé, sem passar do máximo', () => {
  const { w, c } = withAltar();
  c.stock.fertile = 25;
  assert.match(offerFood(w, 0), /máximo/);
  c.faith = 50;
  assert.equal(offerFood(w, 0), null);
  assert.deepEqual([c.faith, c.stock.fertile], [60, 5]);
  assert.match(offerFood(w, 0), /insuficiente/);
});

test('ritual cobra, avisa antes de cair e faz o clã descansar', () => {
  const { w, c, town } = withAltar();
  const u = spawn(w, 'axe', 0, town.x, town.y + 3), far = spawn(w, 'axe', 0, town.x, town.y + 3);
  u.hp = far.hp = 10;
  far.hp = 10;
  far.x += 100;
  u.hurt = far.hurt = 1e9; // sem o reparo normal da cidade
  assert.equal(cast(w, 0, 'freyr', u.x, u.y), null);
  assert.equal(Math.round(c.faith), 65);
  assert.match(cast(w, 0, 'odin', 5, 5), /descansam/);
  run(w, WARN - 0.2);
  assert.equal(u.hp, 10);
  run(w, RITES.freyr.last + 0.5);
  assert.ok(Math.abs(u.hp - 40) < 0.5, u.hp);
  assert.equal(far.hp, 10);
  run(w, REST);
  assert.equal(cast(w, 0, 'odin', 5, 5), null);
});

test('Fúria de Tyr aumenta o dano das tropas na área, e passa', () => {
  const hit = (bless) => {
    const { w, town } = withAltar();
    for (const [x, y] of [[0, 1], [1, 0]]) Object.assign(w.rel[x][y], { state: 'war', since: 0, warAt: null });
    const u = spawn(w, 'axe', 0, town.x + 3, town.y + 3);
    if (bless) cast(w, 0, 'tyr', u.x, u.y);
    run(w, WARN + bless);
    const e = spawn(w, 'axe', 1, u.x + 0.8, u.y);
    Object.assign(e, { hp: 1e5, maxHp: 1e5, cd: 1e6 });
    w.towns = w.towns.filter((t) => t !== town);
    for (let i = 0; i < 40; i++) { tick(w); if (e.hp < 1e5) break; }
    return 1e5 - e.hp;
  };
  assert.ok(Math.abs(hit(0.1) / hit(0) - 1.25) < 1e-6);
  assert.ok(Math.abs(hit(RITES.tyr.last + 1) / hit(0) - 1) < 1e-6);
});

test('Olho de Odin revela tropa escondida e abre a névoa só para quem lançou', () => {
  const w = calm();
  setMode(w, 'normal', true);
  withAltar(w);
  const i = w.map.tiles.findIndex((t, k) => t === FOREST && [0, 2].every((o) => !w.fog[o].known(k % 144, (k / 144) | 0)));
  const x = (i % 144) + 0.5, y = ((i / 144) | 0) + 0.5, spy = spawn(w, 'axe', 1, x, y);
  run(w, 1);
  assert.equal(spy.hidden, true);
  cast(w, 0, 'odin', x, y);
  run(w, WARN + 1);
  assert.deepEqual([visible(0, spy), visible(2, spy), w.fog[0].sees(x, y), w.fog[2].sees(x, y)], [true, false, true, false]);
  run(w, RITES.odin.last + 1);
  assert.deepEqual([visible(0, spy), w.fog[0].sees(x, y)], [false, false]);
});

test('Chamado de Thor muda o tempo por um minuto', () => {
  const { w } = withAltar();
  assert.equal(cast(w, 0, 'thor', 0, 0, 'wind'), null);
  run(w, WARN + 0.1);
  assert.equal(w.weather.type, 'wind');
  run(w, 59);
  assert.equal(w.weather.type, 'wind');
  run(w, 2);
  assert.equal(w.weather.type, 'clear');
});

test('rivais erguem altar e usam rituais', () => {
  const w = createWorld(4), used = new Set();
  w.clans[0].style = 'expansionista';
  for (let i = 0; i < 20 * 60 * 9 && w.winner === null; i++) { tick(w); for (const e of w.events) if (e.type === 'rite') used.add(e.rite.id); w.events.length = 0; }
  assert.ok(used.size, 'nenhum ritual em 9 minutos');
});

const war = (w, a, b) => { for (const [x, y] of [[a, b], [b, a]]) Object.assign(w.rel[x][y], { state: 'war', since: 0, warAt: null }); };
// a Serpente já tem altar; os outros ganham um pronto
function castBy(w, o, id, x, y, arg) {
  if (!altarOf(w, o)) Object.assign(w.towers.find((t) => t.owner === o), { altar: true, level: 1, hp: ALTAR.hp });
  Object.assign(w.clans[o], { faith: 100, riteAt: 0 });
  assert.equal(cast(w, o, id, x, y, arg), null);
}

test('cada clã tem um ritual só seu, e a Serpente começa com altar e junta mais Fé', () => {
  const w = calm();
  assert.deepEqual([0, 1, 2, 3].map((o) => ritesOf(o).at(-1)), ['corvo', 'lobo', 'urso', 'serpente']);
  assert.match(cast(w, 0, 'lobo', 5, 5), /outro clã/);
  assert.deepEqual([0, 1, 2, 3].map((o) => altarOf(w, o)?.hp), [undefined, undefined, undefined, ALTAR.hp]);
  run(w, 60);
  assert.ok(Math.abs(w.clans[3].faith - 18) < 0.1, w.clans[3].faith);
});

test('Asas do Corvo leva até 10 tropas da área para a cidade escolhida, em outra ilha', () => {
  const w = calm(), home = townsOf(w, 0)[0], to = w.towns.find((t) => t.region !== home.region && t.owner === -1);
  to.owner = 0;
  const crew = Array.from({ length: 12 }, () => spawn(w, 'axe', 0, home.x, home.y + 3)), rival = spawn(w, 'axe', 1, home.x, home.y + 3);
  castBy(w, 0, 'corvo', home.x, home.y + 3, to);
  run(w, WARN + 0.1);
  const there = crew.filter((u) => u.region === to.region);
  assert.equal(there.length, 10);
  assert.ok(there.every((u) => Math.hypot(u.x - to.x, u.y - to.y) < 8 && w.map.region[(u.y | 0) * 144 + (u.x | 0)] === to.region));
  assert.equal(rival.region, home.region);
  // destino perdido no meio do caminho: ninguém voa
  const left = crew.filter((u) => u.region === home.region);
  castBy(w, 0, 'corvo', left[0].x, left[0].y, to);
  to.owner = -1;
  run(w, WARN + 0.1);
  assert.ok(left.every((u) => u.region === home.region));
});

test('Uivo de Fenrir atrasa só inimigos; Pele de Urso protege só os seus', () => {
  const w = calm(), t = townsOf(w, 0)[0];
  war(w, 0, 1);
  const enemy = spawn(w, 'axe', 0, t.x, t.y + 3), calmOne = spawn(w, 'axe', 2, t.x, t.y + 3), pal = spawn(w, 'axe', 1, t.x, t.y + 3);
  castBy(w, 1, 'lobo', t.x, t.y + 3);
  castBy(w, 2, 'urso', t.x, t.y + 3);
  for (const u of [enemy, pal]) u.cd = 1e6;
  run(w, WARN + 0.1);
  assert.deepEqual([enemy, calmOne, pal].map((u) => u.slow > w.time), [true, false, false]);
  assert.deepEqual([enemy, calmOne, pal].map((u) => u.skin > w.time), [false, true, false]);
  const lost = (u) => { const { hp } = u; damage(w, u, 10, { owner: -1 }); return Math.round((hp - u.hp) * 10) / 10; };
  assert.deepEqual([lost(calmOne), lost(pal)], [7, 10]);
});

test('Sopro de Jörmungandr tira 36 de vida em 12 s de quem fica, e poupa quem não está em guerra', () => {
  const w = calm(), t = w.towns.find((v) => v.owner === -1);
  w.towns = w.towns.filter((v) => v !== t);
  war(w, 3, 0);
  const [enemy, other, own] = [0, 1, 3].map((o) => spawn(w, 'spear', o, t.x, t.y + 3));
  for (const u of [enemy, own]) u.cd = 1e6;
  castBy(w, 3, 'serpente', t.x, t.y + 3);
  run(w, WARN + 14);
  assert.deepEqual([enemy, other, own].map((u) => Math.round(u.maxHp - u.hp)), [36, 0, 0]);
  assert.equal(w.mists.length, 0);
});
