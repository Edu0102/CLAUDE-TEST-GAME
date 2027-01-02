import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setMode, spawn, tick, townsOf, orderAttack, orderMove, recruit, income, landAt } from '../src/sim.js';
import { CAMP, campOf, campSpot, pitch, gather, gathers, islet, held } from '../src/camp.js';
import { SAND } from '../src/config.js';
import { spots } from '../src/path.js';
import { yieldOf } from '../src/economy.js';
import { ignite } from '../src/fire.js';
import { createFog } from '../src/fog.js';
import { pack, unpack, shapeOf } from '../src/partida.js';

// mundo parado, com prata e madeira para todos; ilhota com a primeira que o mapa tiver
function calm(seed = 1) {
  const w = createWorld(seed);
  for (const c of w.clans) { c.style = undefined; c.silver = 1000; c.stock.timber = 1000; }
  w.units = [];
  w.folk = [];
  return { w, isle: w.map.isles.find((i) => i && islet(w, i.region)) };
}
const run = (w, s) => { for (let i = 0; i < s * 20; i++) tick(w); };
const war = (w, a, b) => Object.assign(w.rel[a][b], { state: 'war', since: 0, warAt: null });
const land = (w, o, region, x, y, n = 4, type = 'axe') => Array.from({ length: n }, (_, i) => { const u = spawn(w, type, o, x + (i % 2) * 0.8, y + (i >> 1) * 0.8); assert.equal(u.region, region); return u; });
// tropas no lugar do acampamento mais perto de x, y
function camped(w, o, region, x, y) {
  const at = campSpot(w, o, region, x, y, 30), men = land(w, o, region, at[0] + 0.5, at[1] + 0.5);
  assert.equal(pitch(w, men), null);
  run(w, CAMP.time + 6);
  return { camp: campOf(w, o), men };
}

test('quatro espaços de tropas paradas erguem o acampamento e ficam com o recurso da ilhota', () => {
  const { w, isle } = calm(), { silver } = w.clans[0], before = isle.kind === 'silver' ? income(w, 0) : yieldOf(w, 0, isle.kind);
  const at = campSpot(w, 0, isle.region, isle.site.x, isle.site.y, 30), men = land(w, 0, isle.region, at[0] + 0.5, at[1] + 0.5);
  assert.match(pitch(w, men.slice(0, 3)), /4 espaços/);
  assert.equal(pitch(w, men), null);
  assert.ok(w.clans[0].silver <= silver - CAMP.cost.silver);
  const camp = campOf(w, 0);
  run(w, 5);
  assert.ok(camp.work > 0 && held(w, 0, isle.kind) === 0);
  // sem gente ao lado a obra para
  w.units = [];
  const { work } = camp;
  run(w, 3);
  assert.equal(camp.work, work);
  land(w, 0, isle.region, camp.x - 0.5, camp.y - 0.5);
  run(w, CAMP.time);
  assert.equal(camp.work, 0);
  assert.ok(camp.hp > CAMP.hp * 0.95);
  assert.equal(held(w, 0, isle.kind), isle.rich);
  assert.ok((isle.kind === 'silver' ? income(w, 0) : yieldOf(w, 0, isle.kind)) > before);
  assert.ok(w.clans[0].bonus[isle.kind] >= isle.rich);
});

test('só acampa longe de casa, na ilha de quem está em guerra e fora do alcance das torres', () => {
  const { w } = calm(), home = townsOf(w, 0)[0], rival = townsOf(w, 1)[0];
  assert.match(pitch(w, land(w, 0, home.region, home.x, home.y + 2.5)), /já tem cidade/);
  const at = campSpot(w, 0, rival.region, rival.x, rival.y, 30);
  assert.ok(at, 'há lugar na ilha natal do rival');
  const men = land(w, 0, rival.region, at[0] + 0.5, at[1] + 0.5);
  assert.match(pitch(w, men), /em guerra/);
  war(w, 0, 1);
  // mesmo colado na cidade, o lugar escolhido fica fora do alcance; sem nenhum por perto, avisa
  for (const list of [land(w, 0, rival.region, rival.x, rival.y + 2.5), men]) {
    const no = pitch(w, list), c = campOf(w, 0);
    if (no) assert.match(no, /Perto demais/); else assert.ok(Math.hypot(c.x - rival.x, c.y - rival.y) >= CAMP.away);
  }
  assert.ok(campOf(w, 0));
});

test('cura quem está perto, devagar, e só depois de pronto', () => {
  const { w, isle } = calm(), { camp, men: [u, v] } = camped(w, 0, isle.region, isle.site.x, isle.site.y);
  Object.assign(u, { hp: 20, hurt: -99 });
  Object.assign(v, { hp: 20, hurt: -99, x: camp.x + CAMP.reach + 9 }); // longe
  v.home = { x: v.x, y: v.y };
  const { hp } = v, x = v.x;
  heals(w, 5);
  assert.ok(Math.abs(u.hp - 20 - u.maxHp * CAMP.heal * 5) < 1, `${u.hp}`);
  assert.equal(v.hp, hp, `a ${x - camp.x} tiles`);
  function heals(world, s) { const keep = world.units; for (let i = 0; i < s * 20; i++) { v.x = x; tick(world); } world.units = keep; }
});

test('um por clã: erguer outro desmonta o antigo; derrubado, só o lugar se perde', () => {
  const { w, isle } = calm(), { camp } = camped(w, 0, isle.region, isle.site.x, isle.site.y);
  war(w, 0, 1);
  const rival = townsOf(w, 1)[0], { camp: next } = camped(w, 0, rival.region, rival.x, rival.y);
  assert.notEqual(next, camp);
  assert.equal(w.camps.length, 1);
  assert.equal(held(w, 0, isle.kind), 0);
  w.units = w.units.filter((u) => u.region !== rival.region);
  const foes = land(w, 1, rival.region, next.x - 1, next.y + 1.5), { faith, honor } = w.clans[0];
  orderAttack(w, foes, next);
  w.events.length = 0;
  run(w, 20);
  assert.equal(campOf(w, 0), undefined);
  assert.ok(w.events.some((e) => e.type === 'camp' && e.now === 'fell' && e.by === 1));
  assert.deepEqual([w.clans[0].faith, w.clans[0].honor], [faith, honor]);
});

test('a ilhota é de quem acampou primeiro', () => {
  const { w, isle } = calm(), { camp } = camped(w, 0, isle.region, isle.site.x, isle.site.y);
  assert.match(pitch(w, land(w, 1, isle.region, camp.x, camp.y)), /já está aqui/);
});

test('o fogo consome quase todo o acampamento se ninguém o apaga', () => {
  const { w, isle } = calm(), { camp } = camped(w, 0, isle.region, isle.site.x, isle.site.y);
  w.units = [];
  ignite(w, camp, 1, 20);
  run(w, 22);
  assert.ok(camp.hp < CAMP.hp * 0.2, `${camp.hp}`);
});

test('recrutas se juntam em casa e atravessam para o acampamento em um drakkar só', () => {
  const { w, isle } = calm(), { camp, men } = camped(w, 0, isle.region, isle.site.x, isle.site.y), [home] = townsOf(w, 0);
  spawn(w, 'ship', 0, home.dock.wx + 0.5, home.dock.wy + 0.5);
  assert.equal(gather(w, 0), true);
  for (const type of ['axe', 'bow', 'spear']) assert.equal(recruit(w, home, type), null);
  run(w, 150);
  const there = w.units.filter((u) => u.type !== 'ship' && !men.includes(u) && u.region === isle.region);
  assert.equal(there.length, 3);
  assert.ok(there.every((u) => Math.hypot(u.x - camp.x, u.y - camp.y) < CAMP.reach));
  assert.equal(gather(w, 0), false);
  assert.equal(gathers(w, 0), false);
});

test('na névoa o acampamento caído só some da memória de quem volta ao lugar', () => {
  const { w, isle } = calm(), { camp, men } = camped(w, 1, isle.region, isle.site.x, isle.site.y);
  const spy = spawn(w, 'axe', 0, camp.x, camp.y), fog = createFog(w, 0);
  assert.deepEqual(fog.camps(), [camp]);
  const at = { x: spy.x, y: spy.y }, [home] = townsOf(w, 0);
  Object.assign(spy, { x: home.x, y: home.y + 3 });
  fog.update();
  assert.equal(fog.camps()[0].real, camp);
  camp.hp = 0;
  w.camps = [];
  fog.update();
  assert.equal(fog.camps().length, 1, 'ainda lembrado');
  Object.assign(spy, at);
  fog.update();
  assert.equal(fog.camps().length, 0);
  assert.ok(men.length);
});

test('partida salva guarda o acampamento, e a de antes dele continua servindo', () => {
  const { w, isle } = calm(), { camp } = camped(w, 0, isle.region, isle.site.x, isle.site.y);
  const { w: again } = unpack(structuredClone(pack({ w })));
  assert.equal(again.camps[0].hp, camp.hp);
  const old = structuredClone(pack({ w: createWorld(2) }));
  delete old.w.camps;
  assert.equal(shapeOf(old.w), shapeOf(createWorld(3)));
  const { w: back } = unpack(old);
  run(back, 2);
  assert.deepEqual(back.camps, []);
});

test('rivais disputam as ilhotas e acampam sozinhos', () => {
  const w = createWorld(1), seen = new Set();
  w.clans[0].style = 'expansionista';
  for (let i = 0; i < 20 * 60 * 9 && seen.size < 2; i++) { tick(w); w.events.length = 0; for (const c of w.camps) if (!c.work) seen.add(c.owner); }
  assert.ok(seen.size >= 2, `${seen.size} clãs acamparam`);
});

test('numa ilhota, o acampamento não fica com o pé na água', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const w = createWorld(seed), { region, tiles } = w.map;
    for (let y = 2; y < 108; y += 2) for (let x = 2; x < 140; x += 2) {
      const r = region[y * 144 + x];
      if (r <= 0 || !islet(w, r)) continue;
      const [a, b] = campSpot(w, 0, r, x, y);
      for (const i of [-1, 0, 1, 2]) for (const j of [0, 1, 2]) assert.ok(tiles[(b + j) * 144 + a + i] >= SAND, `semente ${seed}: ${a}, ${b}`);
    }
  }
});

test('rival que lembra de um acampamento já desmontado vai até o lugar e o esquece, em vez de travar', () => {
  const { w } = calm(3), home = townsOf(w, 1)[0];
  setMode(w, 'normal', true);
  war(w, 0, 1);
  w.clans[1].style = 'agressivo';
  w.time = 400;
  const { lx: x, ly: y } = w.map.coast[home.region].reduce((a, b) => (Math.hypot(b.lx - home.x, b.ly - home.y) > Math.hypot(a.lx - home.x, a.ly - home.y) ? b : a));
  const camp = { id: w.nextId++, kind: 'camp', type: 'camp', owner: 0, region: home.region, tx: x, ty: y, x: x + 1, y: y + 1, hp: CAMP.hp, maxHp: CAMP.hp, work: 0, hurt: -9, lastHit: -99, fire: 0 };
  w.camps = [camp];
  spawn(w, 'axe', 1, x + 0.5, y + 0.5);
  w.fog[1].update();
  w.units = [];
  w.fog[1].update();
  camp.hp = 0;
  w.camps = [];
  assert.equal(w.fog[1].camps().length, 1);
  for (const [a, b] of spots(w.map, home.region, home.tx, home.ty + 3, 12)) spawn(w, 'axe', 1, a + 0.5, b + 0.5);
  run(w, 60);
  assert.equal(w.fog[1].camps().length, 0);
});

test('rival atravessa até a ilhota onde lembra de um acampamento já caído e o esquece', () => {
  const { w } = calm(3), home = townsOf(w, 1)[0];
  // o pior caso: logo abaixo do acampamento já é mar
  const camp = w.map.isles.filter((i) => i && islet(w, i.region)).flatMap((i) => (w.map.coast[i.region] ?? []).map(({ lx, ly }) => campSpot(w, 0, i.region, lx, ly, 30)).filter(Boolean).map(([a, b]) => ({ id: w.nextId++, kind: 'camp', type: 'camp', owner: 0, region: i.region, tx: a, ty: b, x: a + 1, y: b + 1, hp: CAMP.hp, maxHp: CAMP.hp, work: 0, hurt: -9, lastHit: -99, fire: 0 })))
    .find((c) => landAt(w, c.x, c.y + 3) === 0);
  assert.ok(camp);
  setMode(w, 'normal', true);
  war(w, 0, 1);
  w.clans[1].style = 'agressivo';
  w.time = 400;
  w.camps = [camp];
  spawn(w, 'axe', 1, camp.x, camp.y);
  w.fog[1].update();
  w.units = [];
  w.fog[1].update();
  camp.hp = 0;
  w.camps = [];
  assert.equal(w.fog[1].camps().length, 1);
  for (const [a, b] of spots(w.map, home.region, home.tx, home.ty + 3, 12)) spawn(w, 'axe', 1, a + 0.5, b + 0.5);
  for (let i = 0; i < 3; i++) spawn(w, 'ship', 1, home.dock.wx + 0.5, home.dock.wy + 0.5);
  run(w, 90);
  // o clã pode ter erguido ali o próprio acampamento
  assert.deepEqual(w.fog[1].camps().filter((c) => c.owner === 0), []);
});
