import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, tick, spawn } from '../src/sim.js';
import { declareWar } from '../src/diplomacy.js';
import { visible, tickStealth, SPOT } from '../src/stealth.js';
import { createFog } from '../src/fog.js';
import { W, FOREST, ROCK } from '../src/config.js';

// guerra entre 0 e 1, sem tropas, cidades nem cidadãos no caminho
function arena(seed = 1) {
  const w = createWorld(seed);
  for (const c of w.clans) c.style = null;
  w.units = [];
  declareWar(w, 1, 0);
  for (let i = 0; i < 20 * 21; i++) tick(w);
  w.folk = [];
  for (const t of w.towns) { t.cd = 1e9; t.birth = -1e9; }
  return w;
}
const far = (w, x, y) => w.towns.every((t) => Math.hypot(t.x - x, t.y - y) > 9);
// tile escondido com chão aberto a leste, a `gap` tiles
function edge(w, gap, kind = (i) => w.map.tiles[i] === FOREST) {
  for (let i = W * 3; i < w.cover.length - W * 3; i++) {
    const x = i % W, y = (i / W) | 0, region = w.map.region[i];
    if (region > 0 && kind(i) && w.cover[i] && far(w, x, y) && !w.cover[i + gap] && w.map.region[i + gap] === region) return { x: x + 0.5, y: y + 0.5 };
  }
  throw new Error('sem lugar');
}
const still = (u) => Object.assign(u, { cd: 1e9 });

test('na floresta ninguém vê nem ataca; de perto vê', () => {
  const w = arena(), at = edge(w, 5);
  const ambush = still(spawn(w, 'axe', 0, at.x, at.y)), foe = spawn(w, 'bow', 1, at.x + 5, at.y);
  ambush.scan = 1e9;
  tickStealth(w);
  for (let i = 0; i < 60; i++) tick(w);
  assert.ok(ambush.hidden);
  assert.equal(visible(1, ambush), false);
  assert.equal(visible(0, ambush), true);
  assert.equal(ambush.hp, ambush.maxHp);
  assert.equal(createFog(w, 1).shows(ambush), false, 'a névoa também respeita');
  foe.x = ambush.x + SPOT - 0.5;
  for (let i = 0; i < 60; i++) tick(w);
  assert.equal(visible(1, ambush), true);
  assert.ok(ambush.hp < ambush.maxHp);
});

test('atacar revela a tropa, e ela volta a se esconder depois', () => {
  const w = arena(), at = edge(w, 4);
  const u = spawn(w, 'bow', 0, at.x, at.y), foe = still(spawn(w, 'axe', 1, at.x + 4, at.y));
  foe.scan = 1e9;
  tick(w);
  let shot = false;
  for (let i = 0; i < 100 && !shot; i++) { tick(w); shot = w.time - u.struck < 0.1; }
  assert.ok(shot, 'arqueiro atira do esconderijo');
  assert.equal(visible(1, u), true);
  w.units = [u];
  Object.assign(u, { x: at.x, y: at.y, order: null, target: null, home: { ...at } });
  for (let i = 0; i < 20 * 5; i++) tick(w);
  assert.equal(visible(1, u), false);
});

test('atrás de pico esconde; em campo aberto não', () => {
  const w = arena();
  const behind = edge(w, 3, (i) => w.map.tiles[i] !== FOREST && (w.map.tiles[i + W] === ROCK || w.map.tiles[i + 2 * W] === ROCK));
  const a = spawn(w, 'spear', 0, behind.x, behind.y), b = spawn(w, 'spear', 0, behind.x + 3, behind.y);
  for (let i = 0; i < 8; i++) tick(w);
  assert.equal(visible(1, a), false);
  assert.equal(visible(1, b), true);
});
