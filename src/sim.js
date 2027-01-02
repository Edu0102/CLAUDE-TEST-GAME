import {
  DT, W, H, SAND, NEUTRAL, CLANS, UNITS, BONUS, AGGRO, LEVELS, POP_MAX, QUEUE_MAX, SHIP_MAX, SHARE, GUARD_SHARE, FOCUS, RESOURCES, MODES, RAGNAROK, sizeOf, spaceOf, fitting, RESEARCH, PORT,
} from './config.js';
import { makeMap, makeRng, idx, inside, nearestCoast, deposits, joined, iced } from './map.js';
import { FAR, flowField, nextStep, lineClear, overWater, spots } from './path.js';
import { lineup, lengthOf } from './formation.js';
import { think } from './ai.js';
import { tr } from './lang.js';
import { initDiplomacy, tickDiplomacy, foe, relation, surprise, trade, like, others, startDoom } from './diplomacy.js';
import { initEconomy, tickEconomy, tech, locked, missing, pay } from './economy.js';
import { initFolk, tickFolk, staff, worked } from './folk.js';
import { initStealth, tickStealth, visible } from './stealth.js';
import { WEATHER, setWeather, tickWeather } from './weather.js';
import { createFog } from './fog.js';
import { initRites, tickRites, addFaith, fury, drag, hide, FAITH } from './rituals.js';
import { kindle, ignite, tickFire, initWoods, wooded, kindleTree, burnTree, FIRE, noFlame, alight } from './fire.js';
import { PANIC, burning, panic } from './panic.js';
import { credit, prowess, tickDrill } from './veterans.js';
import { initPlunder, tickPlunder, orderRaid, startRaid, raid, haven, stow, spill, wreck, burden } from './plunder.js';
import { statsOf, initTowers, towerHp, tickWorks, raze, inherit } from './towers.js';
import { tickHalls, fellHall } from './hall.js';
import { ICE, initIce, ram, stuck, tickIce } from './ice.js';
import { CAMP, campOf, tickCamps, fellCamp, musters } from './camp.js';
import { JARL, fallen, holdBack, led, tickJarls } from './jarl.js';
import { DUEL, maimed, tickDares } from './holmgang.js';

export const START_ARMY = ['axe', 'axe', 'spear', 'bow'];
const TOWN_RANGE = 6.5;
const REPAIR_DELAY = 8;
const GUARD_RANGE = 4;
const BOARD_WAIT = 40;

export function createWorld(seed, form, rare) {
  const map = makeMap(seed, form, rare);
  const w = {
    seed, map, rng: makeRng(seed ^ 0x5eed), time: 0, nextId: 1, units: [], camps: [], arrows: [], events: [],
    fields: new Map(), winner: null,
    clans: CLANS.map((c) => ({ style: c.style, silver: 200, alive: true, stats: { kills: 0, lost: 0, captured: 0 } })),
  };
  w.towns = map.towns.map((t, i) => {
    const level = t.owner === NEUTRAL && i % 3 === 0 ? 1 : 0;
    return {
      ...t, id: w.nextId++, kind: 'town', tx: t.x, ty: t.y, x: t.x + 0.5, y: t.y + 0.5,
      level, grow: 0, focus: 'eco', hp: LEVELS[level].hp, queue: [], progress: 0, rally: null, cd: 0, lastHit: -99, fire: 0, hall: null,
    };
  });
  for (const t of w.towns) {
    const army = t.owner === NEUTRAL ? Array.from({ length: 2 + t.level * 2 + map.isles[t.region].rich }, () => START_ARMY[(w.rng() * 4) | 0]) : [...START_ARMY, 'jarl'];
    const at = spots(map, t.region, t.tx, t.ty + 3, army.length);
    army.forEach((type, i) => spawn(w, type, t.owner, at[i][0] + 0.5, at[i][1] + 0.5));
  }
  initTowers(w);
  initWoods(w);
  initPlunder(w);
  initRites(w);
  updateBonus(w);
  setWeather(w, 'clear');
  initDiplomacy(w);
  initIce(w);
  initEconomy(w);
  initFolk(w);
  initStealth(w);
  setMode(w, 'normal');
  return w;
}

// Dificuldade; só antes do primeiro tick
export function setMode(w, name, fog = false) {
  w.mode = name;
  w.fog = fog ? w.clans.map((_, o) => createFog(w, o)) : null;
  w.clans.forEach((c, o) => { c.boost = o ? MODES[name].boost : 1; });
  if (name === 'viking') { startDoom(w); w.ice.at = ICE.viking; }
  if (name === 'guia') w.guide = 0;
}

// Pontos de cada recurso por clã; só muda quando uma cidade troca de dono ou um acampamento surge ou some
export function updateBonus(w) {
  w.clans.forEach((c, o) => {
    c.bonus = Object.fromEntries(Object.keys(RESOURCES).map((k) => [k, 0]));
    for (const is of w.map.isles) {
      if (!is) continue;
      const here = w.towns.filter((t) => t.region === is.region);
      const camp = campOf(w, o), part = here.length ? here.filter((t) => t.owner === o).length / here.length : camp?.region === is.region && !camp.work ? 1 : 0;
      for (const { kind, rich } of deposits(is)) c.bonus[kind] += rich * part;
    }
  });
}

export function spawn(w, type, owner, x, y) {
  const u = {
    id: w.nextId++, kind: 'unit', type, owner, x, y, hp: UNITS[type].hp, maxHp: UNITS[type].hp,
    region: type === 'ship' ? 0 : w.map.region[idx(x | 0, y | 0)],
    order: null, queue: [], target: null, home: { x, y }, cd: 0, scan: w.rng() * 0.4,
    flip: false, moving: false, struck: -9, hurt: -9, rank: 0, kills: 0, drill: 0, loot: 0, fire: 0, cargo: type === 'ship' ? [] : null, hull: 0,
  };
  w.units.push(u);
  return u;
}

// ---------- consultas ----------
export const maxHp = (t) => (t.kind === 'town' ? LEVELS[t.level].hp * FOCUS[t.focus].hp : t.kind === 'tower' ? towerHp(t) : t.maxHp);
const built = (e) => e.kind === 'town' || e.kind === 'tower' || e.kind === 'hut' || e.kind === 'camp';
const half = (e) => (e.kind === 'town' ? 1.5 : 1); // tiles do centro à parede
export const townsOf = (w, o) => w.towns.filter((t) => t.owner === o);
// Fome do Ragnarök: depois dos 15 minutos o limite de tropas encolhe até 40% em 10 minutos.
// Sem isso, dois clãs no teto de 100 tropas trocam cidades para sempre.
const hunger = (w) => (w.doom ? Math.max(0.4, Math.min(1, 1 - (0.6 * (w.time - Math.max(w.doomAt, RAGNAROK))) / 600)) : 1);
export function popCap(w, o) {
  const cap = Math.min(POP_MAX, Math.floor(hunger(w) * (4 + tech(w, o, 'barns') + Math.floor(w.clans[o].bonus.fertile * RESOURCES.fertile.pop)
    + townsOf(w, o).reduce((s, t) => s + LEVELS[t.level].pop, 0))));
  return Math.min(cap, Math.max(DUEL.floor, cap - maimed(w, o))); // as derrotas no holmgang do Ragnarök encolhem o limite
}
export const popUsed = (w, o) => w.units.reduce((s, u) => s + (u.owner === o ? spaceOf(u.cargo ?? [u]) : 0), 0)
  + townsOf(w, o).reduce((s, t) => s + spaceOf(t.queue.filter((q) => q.type !== 'ship')), 0);
export const seats = (ship) => UNITS.ship.cap + ship.hull * RESEARCH.hull.gain;
// drakkars que a pesquisa Casco longo ainda deixa crescer
export const growable = (w, units) => units.filter((s) => s.type === 'ship' && s.hp > 0 && s.hull < w.clans[s.owner].tech.hull);
// parado no porto de uma cidade do clã ou de quem tem pacto ou aliança com ele
export const moored = (w, s) => !s.moving && w.towns.some((t) => t.owner !== NEUTRAL && (t.owner === s.owner || relation(w, s.owner, t.owner).state === 'pact')
  && Math.hypot(t.dock.wx + 0.5 - s.x, t.dock.wy + 0.5 - s.y) < PORT);
// Alonga um nível cada drakkar da lista que está no porto, os mais curtos antes, até acabar a madeira. Devolve quantos cresceram
export function lengthen(w, units) {
  let n = 0;
  for (const s of growable(w, units).filter((v) => moored(w, v)).sort((a, b) => a.hull - b.hull)) {
    if (missing(w, s.owner, UNITS.ship.longer).length) break;
    pay(w, s.owner, UNITS.ship.longer);
    s.hull++;
    n++;
  }
  return n;
}
export const fleetSize = (w, o) => w.units.filter((u) => u.owner === o && u.type === 'ship').length
  + townsOf(w, o).reduce((s, t) => s + t.queue.filter((q) => q.type === 'ship').length, 0);
export const income = (w, o) => 1 + worked(w, o, 'silver') * RESOURCES.silver.silver + trade(w, o)
  + townsOf(w, o).reduce((s, t) => s + townIncome(t), 0);
export const townIncome = (t) => LEVELS[t.level].silver * FOCUS[t.focus].silver * staff(t);
export const costOf = (w, town, type) => Math.round(UNITS[type].cost * FOCUS[town.focus].cost
  * (type === 'ship' ? Math.max(0.4, 1 - w.clans[town.owner].bonus.timber * RESOURCES.timber.cost) : 1));
export const alive = (e) => e.hp > 0 && !e.aboard;

// distância até a borda do alvo
export function gap(a, b) {
  if (built(b)) return Math.hypot(Math.max(Math.abs(a.x - b.x) - half(b), 0), Math.max(Math.abs(a.y - b.y) - half(b), 0));
  return Math.max(0, Math.hypot(a.x - b.x, a.y - b.y) - (b.type === 'ship' ? 0.9 : 0) - (a.type === 'ship' ? 0.9 : 0));
}

// a Guarda Skadi acerta qualquer um na própria ilha; fora dela, só quem está na areia ou no gelo, e drakkar que ela possa acender
const canHit = (w, u, t) => !UNITS[u.type]?.sand || (t.type === 'ship' ? !noFlame(w, u) && !alight(w, t) : t.region === u.region || w.map.tiles[idx(t.x | 0, t.y | 0)] === SAND || iced(w.map, idx(t.x | 0, t.y | 0)));
// da praia da própria ilha já alcança o alvo na outra, sem precisar de drakkar
function overSea(w, u, t) {
  const c = UNITS[u.type].sand && canHit(w, u, t) && nearestCoast(w.map, u.region, t.x, t.y);
  return !!c && Math.hypot(c.lx + 0.5 - t.x, c.ly + 0.5 - t.y) < UNITS[u.type].range;
}

function field(w, region, key, seeds) {
  let f = w.fields.get(key);
  if (!f) {
    f = flowField(w.map, region, seeds());
    if (w.fields.size > 80) w.fields.delete(w.fields.keys().next().value);
    w.fields.set(key, f);
  }
  return f;
}
const fieldTo = (w, region, x, y) => field(w, region, `${region}:${x},${y}`, () => [[x, y]]);
const ring = (t) => {
  const out = [];
  // tx, ty: centro da cidade, mas canto superior esquerdo da torre, da casa e do acampamento
  const [a, b] = t.kind === 'town' ? [-2, 2] : [-1, 2];
  for (let d = a; d <= b; d++) out.push([t.tx + d, t.ty + a], [t.tx + d, t.ty + b], [t.tx + a, t.ty + d], [t.tx + b, t.ty + d]);
  return out;
};

// região de terra sob o ponto (ou a mais perto, se clicou em casa, pedra ou gelo); 0 = mar
export function landAt(w, x, y) {
  if (!inside(x, y)) return 0;
  const r = w.map.region[idx(x, y)];
  if (r >= 0 && !iced(w.map, idx(x, y))) return r;
  for (let d = 1; d < 8; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    if (inside(x + dx, y + dy) && w.map.region[idx(x + dx, y + dy)] > 0) return w.map.region[idx(x + dx, y + dy)];
  }
  return 0;
}

// vale ir a pé até lá? Sempre na própria ilha; pelo gelo, só sem uma volta grande, ou se não há drakkar para levar
export function afoot(w, u, region, x, y) {
  if (u.region === region) return true;
  if (u.type === 'ship' || !joined(w.map, u.region, region)) return false;
  if (!freeShips(w, u.owner).length) return true;
  const [[a, b]] = spots(w.map, region, x | 0, y | 0, 1);
  return fieldTo(w, region, a, b)[idx(u.x | 0, u.y | 0)] / 10 < 12 + 2 * Math.hypot(u.x - x, u.y - y);
}

// ---------- ordens (jogador e IA usam as mesmas) ----------
export function give(u, order, queue) {
  // drakkar que as tropas estão soltando do gelo sai primeiro: no buraco ele ficaria preso de novo
  if (u.order?.gentle && !queue) { u.queue = [order]; return; }
  if (queue && u.order) { u.queue.push(order); return; }
  u.queue = [];
  u.order = order;
  u.target = null;
}

export function orderStop(units) {
  for (const u of units) { u.order = null; u.queue = []; u.target = null; u.home = { x: u.x, y: u.y }; }
}

function formation(w, units, region, x, y, attack, queue) {
  if (!units.length) return;
  const list = spots(w.map, region, x, y, units[0].type === 'ship' ? units.length * 9 : units.length);
  if (!list.length) return;
  const step = units[0].type === 'ship' ? 9 : 1;
  // quem está mais perto do destino fica com a frente
  const sorted = units.slice().sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  sorted.forEach((u, i) => {
    const [sx, sy] = list[Math.min(i * step, list.length - 1)];
    give(u, { type: 'move', attack, x: sx + 0.5, y: sy + 0.5, fx: list[0][0], fy: list[0][1] }, queue);
  });
}

// Devolve null se deu certo ou um aviso para o jogador
export function orderMove(w, units, x, y, { attack = false, queue = false } = {}) {
  x = Math.max(0, Math.min(W - 1, Math.floor(x)));
  y = Math.max(0, Math.min(H - 1, Math.floor(y)));
  const region = landAt(w, x, y);
  const ships = units.filter((u) => u.type === 'ship');
  const troops = units.filter((u) => u.type !== 'ship');
  if (region > 0) {
    // o segredo do gelo: avançar sobre um canal congelado manda o drakkar quebrá-lo. Mover, com a mesma mira, só chega perto
    const rams = attack && iced(w.map, idx(x, y)) ? ships.filter((s) => !stuck(s)) : [];
    for (const s of rams) give(s, { type: 'ram', x: x + 0.5, y: y + 0.5 }, queue);
    for (const s of ships) if (s.cargo.length && !rams.includes(s)) give(s, unloadOrder(w, region, x, y, null), queue);
    const near = troops.filter((u) => afoot(w, u, region, x, y)), away = troops.filter((u) => !near.includes(u));
    formation(w, near, region, x, y, attack, queue);
    if (away.length) return ferry(w, away, region, x, y, null, queue);
    const c = nearestCoast(w.map, region, x, y);
    formation(w, ships.filter((s) => !s.cargo.length && !rams.includes(s)), 0, c.wx, c.wy, attack, queue);
    return null;
  }
  formation(w, ships, 0, x, y, attack, queue);
  for (const [r, group] of Map.groupBy(troops, (u) => u.region)) {
    const c = nearestCoast(w.map, r, x, y);
    formation(w, group, r, c.lx, c.ly, attack, queue);
  }
  return null;
}

// Tropas em terra da ilha onde está a maior parte delas: as que seguem um traço
export function drawable({ map }, units) {
  const lands = [...Map.groupBy(units.filter((u) => u.type !== 'ship' && u.region > 0), (u) => map.root[u.region])];
  return lands.sort((a, b) => b[1].length - a[1].length)[0] ?? [0, []];
}

// Formação desenhada: path é a lista de pontos [x, y] do traço. Devolve null ou um aviso para o jogador
export function orderFormation(w, units, path, queue = false) {
  const [region, men] = drawable(w, units);
  if (!men.length) return tr('Selecione tropas que estejam em terra', 'Select troops that are on land');
  if (lengthOf(path) < 1) return tr('Arraste no mapa para traçar a formação', 'Drag on the map to draw the formation');
  if (path.filter(([x, y]) => joined(w.map, landAt(w, x | 0, y | 0), region)).length * 2 < path.length) return tr('Trace na ilha onde as tropas estão', 'Draw it on the island where the troops are');
  // escudos na frente, arqueiros atrás, o jarl por último
  const row = (u) => (u.type === 'jarl' ? 3 : u.type === 'shield' ? 0 : UNITS[u.type].range > 2 ? 2 : 1);
  const line = men.toSorted((a, b) => row(a) - row(b));
  const ranks = lineup(w.map, region, men, path);
  // caminhos compartilhados: um para cada 4 lugares da frente, senão seria um cálculo por tropa
  const posts = ranks[0].filter((_, i) => i % 4 === 0);
  for (const slots of ranks) {
    const crew = line.splice(0, slots.length), done = new Set();
    // cada lugar fica com quem está mais perto
    const pairs = crew.flatMap((u) => slots.map((s) => ({ u, s, d: Math.hypot(u.x - s.x, u.y - s.y) }))).sort((a, b) => a.d - b.d);
    for (const { u, s } of pairs) {
      if (done.has(u) || done.has(s)) continue;
      done.add(u).add(s);
      const post = posts.reduce((a, b) => (Math.hypot(b.x - s.x, b.y - s.y) < Math.hypot(a.x - s.x, a.y - s.y) ? b : a));
      give(u, { type: 'move', exact: true, attack: false, x: s.x, y: s.y, fx: post.x | 0, fy: post.y | 0 }, queue);
    }
  }
  const out = units.filter((u) => u.type !== 'ship').length - men.length;
  return out ? tr(`${out} em outra ilha ${out === 1 ? 'ficou' : 'ficaram'} de fora`, `${out} on another island left out`) : null;
}

export function orderAttack(w, units, target, queue = false) {
  if (!units.length) return null;
  if (target.type === 'ship') {
    // drakkar já em chamas também vale: ela espera o fogo acabar
    const able = units.filter((u) => !UNITS[u.type].sand || !noFlame(w, u));
    if (!able.length) return noFlame(w, units.find((u) => u.torch) ?? units[0]);
    units = able;
  }
  const me = units[0].owner;
  const apart = (u) => target.region > 0 && u.region > 0 && u.region !== target.region && !overSea(w, u, target) && !afoot(w, u, target.region, target.x, target.y);
  // atacar quem não é inimigo abre a guerra sem aviso, mas só se alguém consegue ir
  if (me !== target.owner && !foe(w, me, target.owner)) {
    const stuck = units.every(apart) && !freeShips(w, me).length;
    if (stuck) return NO_SHIP;
    surprise(w, me, target.owner);
  }
  const away = [];
  for (const u of units) {
    if (target.region > 0 && target.type !== 'ship' && u.type === 'ship' && u.cargo.length) give(u, unloadOrder(w, target.region, target.x, target.y, target), queue);
    else if (apart(u)) away.push(u);
    else give(u, { type: 'attack', target }, queue);
  }
  return away.length ? ferry(w, away, target.region, target.x, target.y, target, queue) : null;
}

export const unloadOrder = (w, region, x, y, target) => ({ type: 'unload', pair: nearestCoast(w.map, region, x, y), region, x, y, target });
const boarding = (w, ship) => w.units.filter((u) => u.order?.type === 'board' && u.order.ship === ship);

// Embarcar, atravessar ou pilhar depois das ordens atuais: o bando espera todos ficarem livres e parte junto.
// step é { ship }, { raid } ou { region, target }, com x e y para o traço no mapa. false: ninguém tem ordem, dá para ir já
export function later(troops, queue, step) {
  if (!queue || !troops.some((u) => u.order)) return false;
  for (const u of troops) give(u, { type: 'later', band: troops, ...step }, true);
  return true;
}
function depart(w, o) {
  const band = o.band.filter(alive);
  if (band.some((u) => u.queue.some((q) => q.band === o.band))) return;
  const crew = band.filter((u) => u.order?.band === o.band);
  crew.forEach(finish);
  const why = o.raid ? orderRaid(w, crew, o.raid) : !o.ship ? ferry(w, crew, o.region, o.x, o.y, o.target)
    : o.ship.hp > 0 ? orderBoard(w, crew, o.ship) : tr('O drakkar que ia levar as tropas afundou', 'The longship meant to carry the troops sank');
  if (why) w.events.push({ type: 'halt', x: crew[0].x, y: crew[0].y, owner: crew[0].owner, why });
}
// quem já vai embarcar não recebe mais um passo: a fila se perde a bordo
export const bound = (units) => units.some((u) => [u.order, ...u.queue].some((o) => ['later', 'board', 'raid'].includes(o?.type)));

export function orderBoard(w, units, ship, then = null, queue = false) {
  const troops = units.filter((u) => u.type !== 'ship');
  if (!troops.length || later(troops, queue, { ship, x: ship.x, y: ship.y })) return null;
  if (stuck(ship) || ship.order?.gentle) return tr('O drakkar está preso no gelo', 'The longship is stuck in the ice');
  const fleet = [ship, ...w.units.filter((s) => s !== ship && s.type === 'ship' && s.owner === ship.owner && !s.order && !stuck(s)
    && Math.hypot(s.x - ship.x, s.y - ship.y) < 10)];
  let left = troops;
  for (const s of fleet) {
    const room = seats(s) - spaceOf(s.cargo) - spaceOf(boarding(w, s).filter((u) => !troops.includes(u)));
    if (room <= 0 || !left.length) continue;
    const region = left[0].region;
    const crew = fitting(left.filter((u) => u.region === region), room);
    if (!crew.length) continue;
    left = left.filter((u) => !crew.includes(u));
    sendCrew(w, crew, s, then);
  }
  return left.length ? tr(`${left.length} ficaram em terra: o drakkar tem ${seats(ship)} espaços`, `${left.length} stayed ashore: the longship has ${seats(ship)} spaces`) : null;
}

export function sendCrew(w, crew, ship, then) {
  const cx = crew.reduce((s, u) => s + u.x, 0) / crew.length, cy = crew.reduce((s, u) => s + u.y, 0) / crew.length;
  const pair = nearestCoast(w.map, crew[0].region, (cx + ship.x) / 2, (cy + ship.y) / 2);
  give(ship, { type: 'pickup', pair, then });
  for (const u of crew) give(u, { type: 'board', ship, pair });
}

const NO_SHIP = tr('Sem drakkar livre: construa um em uma cidade sua', 'No free longship: build one in one of your towns');
export const freeShips = (w, o) => w.units.filter((s) => s.type === 'ship' && s.owner === o && !s.order && !s.cargo.length && !s.loot && !stuck(s));

// Travessia automática: navios livres buscam as tropas e desembarcam no destino
export function ferry(w, troops, region, x, y, target, queue = false) {
  if (later(troops, queue, { region, x, y, target })) return null;
  const owner = troops[0].owner;
  let left = troops.slice();
  while (left.length) {
    const from = left[0];
    const free = freeShips(w, owner);
    if (!free.length) break;
    const ship = free.reduce((a, b) => (Math.hypot(a.x - from.x, a.y - from.y) <= Math.hypot(b.x - from.x, b.y - from.y) ? a : b));
    const crew = fitting(left.filter((u) => u.region === from.region), seats(ship));
    left = left.filter((u) => !crew.includes(u));
    sendCrew(w, crew, ship, unloadOrder(w, region, x, y, target));
  }
  if (!left.length) return null;
  return left.length === troops.length ? NO_SHIP : tr(`${left.length} sem lugar: faltam drakkars`, `${left.length} without a seat: not enough longships`);
}

export function recruit(w, town, type) {
  const clan = w.clans[town.owner], cost = costOf(w, town, type);
  if (locked(w, town.owner, type)) return tr(`${UNITS[type].name}: libere em Recursos e pesquisas`, `${UNITS[type].name}: unlock it in Resources and research`);
  if (town.queue.length >= QUEUE_MAX) return tr('Fila de recrutamento cheia', 'Recruitment queue is full');
  if (type === 'ship') { if (fleetSize(w, town.owner) >= SHIP_MAX) return tr(`Limite de ${SHIP_MAX} drakkars`, `Limit of ${SHIP_MAX} longships`); } else if (popUsed(w, town.owner) + sizeOf(type) > popCap(w, town.owner)) return tr('Sem espaço: suas cidades precisam crescer', 'No room: your towns need to grow');
  if (clan.silver < cost) return tr('Prata insuficiente', 'Not enough silver');
  clan.silver -= cost;
  town.queue.push({ type, cost });
  return null;
}

// Divide n tropas entre as cidades na proporção do foco. Sobra de arredondamento e cidade
// cheia passam adiante na ordem de prioridade, uma tropa por cidade a cada volta.
function divide(w, o, n, share, roomOf) {
  const plan = townsOf(w, o).map((town) => ({ town, room: roomOf(town), n: 0 }))
    .sort((a, b) => share[b.town.focus] - share[a.town.focus] || b.room - a.room);
  const total = plan.reduce((s, p) => s + share[p.town.focus], 0);
  let left = Math.min(n, plan.reduce((s, p) => s + p.room, 0));
  const want = left;
  for (const p of plan) {
    p.n = Math.min(p.room, Math.floor((want * share[p.town.focus]) / total));
    left -= p.n;
  }
  while (left > 0) for (const p of plan) if (left > 0 && p.n < p.room) { p.n++; left--; }
  return plan;
}

export const splitOrder = (w, o, n) => divide(w, o, n, SHARE, (t) => QUEUE_MAX - t.queue.length);

// Recolhe as tropas (a bordo também) para as cidades do clã, divididas pelo foco.
// Devolve { n, stuck }: quantas voltam e quantas ficaram sem drakkar.
export function recall(w, units) {
  const troops = units.filter((u) => u.type !== 'ship'), loaded = units.filter((u) => u.cargo?.length);
  const n = troops.length + loaded.reduce((s, u) => s + u.cargo.length, 0);
  if (!n) return { n, stuck: 0 };
  const o = units[0].owner, far = (u, t) => Math.hypot(u.x - t.x, u.y - t.y);
  const plan = divide(w, o, n, GUARD_SHARE, () => n);
  orderStop(troops);
  // navio que só esperava essas tropas fica livre para trazê-las
  orderStop(w.units.filter((s) => s.owner === o && s.order?.type === 'pickup' && !s.cargo.length && !boarding(w, s).length));
  for (const s of loaded) {
    const p = plan.toSorted((a, b) => b.n - a.n || far(s, a.town) - far(s, b.town))[0];
    p.n = Math.max(0, p.n - s.cargo.length);
    orderMove(w, [s], p.town.x, p.town.y + 3);
  }
  // cada tropa pega a vaga mais próxima; atravessar o mar só quando não há vaga na ilha
  const pairs = troops.flatMap((u) => plan.map((p) => ({ u, p, d: far(u, p.town) + (joined(w.map, u.region, p.town.region) ? 0 : 300) }))).sort((a, b) => a.d - b.d);
  const going = new Map();
  for (const { u, p } of pairs) if (p.n && !going.has(u)) { going.set(u, p); p.n--; }
  for (const p of plan) orderMove(w, troops.filter((u) => going.get(u) === p), p.town.x, p.town.y + 3);
  // sem navio para todos: quem sobrou guarda a cidade da ilha em que está, se houver
  const left = troops.filter((u) => !u.order);
  for (const u of left) {
    const near = plan.filter((p) => joined(w.map, p.town.region, u.region)).sort((a, b) => far(u, a.town) - far(u, b.town))[0];
    if (near) orderMove(w, [u], near.town.x, near.town.y + 3);
  }
  return { n, stuck: left.filter((u) => !u.order).length };
}

// O que dá para treinar agora: { plan, n, cost, why }, com why explicando o que ficou de fora
export function planTraining(w, o, type, n) {
  const room = townsOf(w, o).reduce((s, t) => s + QUEUE_MAX - t.queue.length, 0);
  const shut = locked(w, o, type);
  const space = shut ? 0 : Math.max(0, type === 'ship' ? SHIP_MAX - fleetSize(w, o) : Math.floor((popCap(w, o) - popUsed(w, o)) / sizeOf(type)));
  let fit = Math.min(n, room, space);
  let why = shut ? tr('falta a pesquisa, em Recursos', 'research missing, see Resources') : fit === n ? null : space <= room ? (type === 'ship' ? tr(`limite de ${SHIP_MAX} drakkars`, `limit of ${SHIP_MAX} longships`) : tr('limite de tropas', 'troop limit')) : tr('filas cheias', 'queues full');
  for (;; fit--) {
    const plan = splitOrder(w, o, fit);
    const cost = plan.reduce((s, p) => s + p.n * costOf(w, p.town, type), 0);
    if (cost <= w.clans[o].silver) return { plan, n: fit, cost, why };
    why = tr('falta de prata', 'not enough silver');
  }
}

export function train(w, o, type, n) {
  const p = planTraining(w, o, type, n);
  for (const { town, n: count } of p.plan) for (let i = 0; i < count; i++) recruit(w, town, type);
  return p;
}

export function cancelRecruit(w, town, i) {
  const [q] = town.queue.splice(i, 1);
  if (!q) return;
  w.clans[town.owner].silver += q.cost;
  if (i === 0) town.progress = 0;
}

export function setFocus(town, focus) {
  const frac = town.hp / maxHp(town);
  town.focus = focus;
  town.hp = frac * maxHp(town);
}

// ---------- combate ----------
export const siege = (w) => (w.doom ? 1 + (w.time - w.doomAt) / 240 : 1);

export function damage(w, target, amount, from) {
  if (target.hp <= 0) return;
  if (built(target)) amount *= siege(w) / (target.kind === 'hut' || target.kind === 'camp' ? 1 : 1 + tech(w, target.owner, 'walls'));
  target.hp -= amount * hide(w, target);
  target.hurt = target.lastHit = w.time;
  if (target.kind === 'hut') target.town.lastHit = w.time;
  target.hitBy = from.owner;
  w.events.push({ type: 'hit', x: target.x, y: target.y, target, from });
  if (target.hp > 0) return;
  if (target.kind === 'town') capture(w, target, from.owner);
  else if (target.kind === 'tower') raze(w, target, from.owner);
  else if (target.kind === 'camp') fellCamp(w, target, from.owner);
  else if (target.kind === 'hut') wreck(w, target, from.unit ?? from);
  else if (target.kind === 'folk') w.events.push({ type: 'slain', x: target.x, y: target.y, folk: target });
  else { kill(w, target, from.owner); credit(w, from.unit ?? from); }
}

export function kill(w, u, by) {
  const lost = 1 + (u.cargo?.length ?? 0);
  u.hp = 0;
  for (const o of [by, u.owner]) addFaith(w, o, lost * FAITH.battle);
  if (w.clans[by]) w.clans[by].stats.kills += lost;
  if (w.clans[u.owner]) w.clans[u.owner].stats.lost += lost;
  for (const c of u.cargo ?? []) { Object.assign(c, { hp: 0, x: u.x, y: u.y }); fallen(w, c); }
  fallen(w, u);
  spill(w, u);
  w.events.push({ type: 'death', x: u.x, y: u.y, unit: u });
}

function capture(w, t, by) {
  const from = t.owner;
  Object.assign(t, { owner: by, level: Math.max(0, t.level - 1), grow: 0, queue: [], progress: 0, rally: null, focus: 'eco', fire: 0 });
  t.hp = maxHp(t) * 0.45;
  inherit(w, t, by, from);
  fellHall(w, t, from, by);
  updateBonus(w);
  if (w.clans[by]) w.clans[by].stats.captured++;
  w.events.push({ type: 'capture', x: t.x, y: t.y, town: t, from, by });
  // flechas e ordens antigas não podem ferir a cidade recém-tomada pelo próprio clã
  w.arrows = w.arrows.filter((a) => a.target !== t && a.target.town !== t);
  if (from === NEUTRAL) return;
  if (w.clans[by]) {
    like(w, from, by, -25);
    for (const c of others(w, by)) if (c !== from && foe(w, c, from)) like(w, c, by, 10);
  }
  if (townsOf(w, from).length) return;
  w.clans[from].alive = false;
  for (const u of w.units) if (u.owner === from) { u.hp = 0; for (const c of u.cargo ?? []) c.hp = 0; w.events.push({ type: 'death', x: u.x, y: u.y, unit: u }); }
  w.events.push({ type: 'fall', clan: from, by });
  const left = w.clans.flatMap((c, i) => (c.alive ? [i] : []));
  if (left.length === 1) w.winner = left[0];
}

function shoot(w, from, target, dmg, lit = false) {
  const d = Math.hypot(target.x - from.x, target.y - from.y);
  dmg *= UNITS[target.type]?.pierced ?? 1;
  w.arrows.push({ x0: from.x, y0: from.y, x: from.x, y: from.y, target, dmg, lit, from: { owner: from.owner, unit: from }, t: 0, dur: Math.max(0.12, d / (from.type === 'skadi' ? 20 : 13)) });
  w.events.push({ type: 'arrow', x: from.x, y: from.y });
}

export function strike(w, u, t) {
  const s = UNITS[u.type];
  u.cd = s.cd;
  u.struck = w.time;
  if (s.draw) u.drawn = 0;
  u.hidden = false; // atacou, apareceu
  u.flip = t.x < u.x;
  if (s.sand && t.type === 'ship') {
    pay(w, u.owner, FIRE.ship.cost);
    return shoot(w, u, t, 0, true);
  }
  let dmg = s.dmg * (s.beats === t.type ? BONUS : 1) * (1 + (w.clans[u.owner]?.bonus.iron ?? 0) * RESOURCES.iron.dmg) * (1 + tech(w, u.owner, 'blades')) * fury(w, u) * prowess(u) * (led(w, u) ? 1 + JARL.dmg : 1);
  if (built(t) && s.range > 2) dmg *= 0.6;
  // no vento a flecha do arqueiro pode cair ao lado: mira um ponto do chão, que não sofre dano
  const miss = u.type !== 'ship' && s.range > 2 && w.rng() < (WEATHER[w.weather.type].miss ?? 0);
  if (s.range > 2) shoot(w, u, miss ? { x: t.x + 1.5, y: t.y + 0.4 } : t, dmg, built(t) && t.kind !== 'hut' && kindle(w, u, t));
  else damage(w, t, dmg, u);
}

export const hostile = (w, u, t) => t && alive(t) && foe(w, u.owner, t.owner) && visible(u.owner, t) && canHit(w, u, t);

export function nearestEnemy(w, u, radius, reach) {
  let best = null, bd = radius;
  for (const e of w.units) {
    if (e.hp <= 0 || !foe(w, u.owner, e.owner) || !visible(u.owner, e) || !canHit(w, u, e)) continue;
    const d = gap(u, e);
    if (d < bd && reach(e, d)) { bd = d; best = e; }
  }
  if (best || built(u) || u.owner === NEUTRAL) return best;
  // sem tropas por perto: o que estiver mais próximo entre cidadãos, cidades, torres e acampamentos
  for (const e of [...w.folk, ...w.towns, ...w.towers, ...w.camps]) {
    if (!alive(e) || !foe(w, u.owner, e.owner) || !canHit(w, u, e)) continue;
    const d = gap(u, e);
    if (d < bd && reach(e, d)) { bd = d; best = e; }
  }
  return best;
}

// ---------- movimento ----------
export function walk(w, u, tx, ty) {
  const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
  if (d < 0.01 || stuck(u)) return;
  const slow = (wooded(w, idx(u.x | 0, u.y | 0)) ? 0.7 : 1) * (u.type === 'ship' ? 1 : WEATHER[w.weather.type].speed ?? 1);
  const s = Math.min(d, UNITS[u.type].speed * slow * DT * drag(w, u) * (u.blaze > 0 ? PANIC.speed : 1) * (u.type === 'ship' ? 1 + w.clans[u.owner].bonus.timber * RESOURCES.timber.speed + tech(w, u.owner, 'sails') : 1) * (u.type === 'ship' ? burden(u) : 1));
  u.moving = true;
  if (Math.abs(dx) > 0.05) u.flip = dx < 0;
  nudge(w, u, (dx / d) * s, (dy / d) * s);
}

function nudge(w, u, dx, dy) {
  if (stuck(u)) return;
  const land = w.map.root[u.region], ok = (x, y) => inside(x | 0, y | 0) && w.map.walk[idx(x | 0, y | 0)] === land;
  if (ok(u.x + dx, u.y + dy)) { u.x += dx; u.y += dy; }
  else if (ok(u.x + dx, u.y)) u.x += dx;
  else if (ok(u.x, u.y + dy)) u.y += dy;
  // pelo gelo se muda de ilha; no meio do caminho vale a última
  if (u.region > 0) u.region = w.map.region[idx(u.x | 0, u.y | 0)] || u.region;
}

// true quando chegou (ou quando a multidão não deixa chegar mais perto)
export function goTo(w, u, o, x, y, fx = Math.floor(x), fy = Math.floor(y)) {
  const d = Math.hypot(x - u.x, y - u.y);
  if (d < 0.12) return true;
  // preso no gelo, ou em um pedaço solto dele: espera com a mesma ordem
  if (stuck(u) || (w.ice.holes.length && w.map.walk[idx(u.x | 0, u.y | 0)] !== w.map.root[u.region])) return false;
  if (o.era !== w.map.era) Object.assign(o, { era: w.map.era, field: null });
  if (d < (u.type === 'ship' ? 4 : 2.5)) {
    if (!(d > (o.best ?? Infinity) - 0.05)) { o.best = d; o.since = w.time; }
    else if (w.time - o.since > (o.exact ? 3 : 0.8)) return true;
  }
  if (d < 6 && lineClear(w.map, u.region, u.x, u.y, x, y)) { walk(w, u, x, y); return false; }
  o.field ??= fieldTo(w, u.region, fx, fy);
  let step = nextStep(w.map, u.region, o.field, u.x | 0, u.y | 0);
  // na formação, o fim do caminho compartilhado pode ter uma pedra até o lugar: dali segue o próprio caminho
  if (!step && o.exact) step = nextStep(w.map, u.region, (o.field = fieldTo(w, u.region, x | 0, y | 0)), u.x | 0, u.y | 0);
  // a ponte quebrou no caminho, ou o drakkar está em um buraco sem saída para o mar: ele fecha logo
  if (!step) return !(w.ice.holes.length && o.field[idx(u.x | 0, u.y | 0)] === FAR);
  walk(w, u, step[0] + 0.5, step[1] + 0.5);
  return false;
}

// persegue e golpeia; false quando não há como alcançar
export function fight(w, u, o, t) {
  const s = UNITS[u.type], d = gap(u, t);
  if (d <= s.range) {
    if (s.draw) {
      u.flip = t.x < u.x;
      if (u.cd <= s.draw) Object.assign(u, { drawn: (u.drawn ?? 0) + DT, aimed: w.time });
    }
    if (u.cd <= 0 && !(u.drawn < s.draw)) strike(w, u, t);
    return true;
  }
  if (!joined(w.map, t.region, u.region)) {
    if (w.ice.holes.length && t.region > 0 && iced(w.map, idx(u.x | 0, u.y | 0))) return true;
    if (!o.coast || w.time > o.coastT) {
      const c = nearestCoast(w.map, u.region || t.region, t.x, t.y);
      if (!c) return false;
      o.coast = u.region ? [c.lx, c.ly] : [c.wx, c.wy];
      o.coastT = w.time + 1;
      o.field = null;
    }
    return !goTo(w, u, o, o.coast[0] + 0.5, o.coast[1] + 0.5);
  }
  if (d < 6 && lineClear(w.map, u.region, u.x, u.y, t.x, built(t) ? t.y + (half(t) + 0.5) * Math.sign(u.y - t.y || 1) : t.y)) { walk(w, u, t.x, t.y); return true; }
  const f = built(t) ? field(w, t.region, `t${t.id}`, () => ring(t)) : fieldTo(w, u.region, t.x | 0, t.y | 0);
  const step = nextStep(w.map, u.region, f, u.x | 0, u.y | 0);
  if (step) walk(w, u, step[0] + 0.5, step[1] + 0.5);
  else walk(w, u, t.x, t.y);
  return true;
}

export function finish(u) {
  // em formação guarda o lugar traçado, mesmo se um colega o empurrar
  u.home = u.order.exact && Math.hypot(u.order.x - u.x, u.order.y - u.y) < 1.5 ? { x: u.order.x, y: u.order.y } : { x: u.x, y: u.y };
  u.firm = !!u.order.exact;
  u.order = u.queue.shift() ?? null;
  u.target = null;
}

function act(w, u) {
  if (u.order?.type === 'later') depart(w, u.order);
  if (u.type === 'jarl' && holdBack(w, u)) return;
  const o = u.order, s = UNITS[u.type], far = Math.max(AGGRO, s.range);
  const scan = () => {
    if (hostile(w, u, u.target) && gap(u, u.target) < far + 2) return u.target;
    u.target = null;
    if (w.time < u.scan) return null;
    u.scan = w.time + 0.35;
    // sem ordem, navio não persegue; tropas ficam perto do posto
    const reach = (e, d) => d <= s.range || (joined(w.map, e.region, u.region) && u.region > 0
      && (o || Math.hypot(e.x - u.home.x, e.y - u.home.y) < AGGRO + 2) && (o || !built(e)) && !overWater(w.map, u, e));
    return (u.target = nearestEnemy(w, u, far, reach));
  };

  if (!o || o.type === 'later') {
    const t = scan();
    if (t && (gap(u, t) <= s.range || (u.region > 0 && Math.hypot(t.x - u.home.x, t.y - u.home.y) < AGGRO + 3))) {
      if (!fight(w, u, (u.chase ??= {}), t)) u.target = null;
    } else {
      u.target = null;
      if (Math.hypot(u.x - u.home.x, u.y - u.home.y) > (u.firm ? 0.6 : 2.2)) { if (goTo(w, u, (u.back ??= {}), u.home.x, u.home.y)) u.home = { x: u.x, y: u.y }; } else u.back = null;
    }
    return;
  }
  if (o.type === 'move') {
    const t = o.attack ? scan() : null;
    if (t && fight(w, u, (u.chase ??= {}), t)) { o.field = null; o.best = undefined; return; }
    if (goTo(w, u, o, o.x, o.y, o.fx, o.fy)) finish(u);
  } else if (o.type === 'attack') {
    // a Guarda Skadi segue o drakkar em chamas e espera para acendê-lo de novo
    const wait = s.sand && u.torch && o.target.type === 'ship' && alive(o.target) && foe(w, u.owner, o.target.owner) && alight(w, o.target);
    if (wait && gap(u, o.target) <= s.range) return;
    if (!wait && !hostile(w, u, o.target)) return finish(u);
    // cercando uma cidade, primeiro os guardas que estão em cima
    if (built(o.target) && u.region > 0) {
      if (!hostile(w, u, u.target) || gap(u, u.target) > GUARD_RANGE + 1) u.target = null;
      if (!u.target && w.time >= u.scan) {
        u.scan = w.time + 0.35;
        u.target = nearestEnemy(w, u, GUARD_RANGE, (e, d) => !built(e) && (d <= s.range || (joined(w.map, e.region, u.region) && e.kind !== 'folk')));
      }
      if (u.target && fight(w, u, (u.chase ??= {}), u.target)) { o.field = null; return; }
    }
    if (!fight(w, u, o, o.target)) finish(u);
  } else if (o.type === 'burn') {
    if (burnTree(w, u, o, s.range)) {
      Object.assign(u, { cd: s.cd, struck: w.time, hidden: false, flip: o.tree.x < u.x });
      shoot(w, u, o.tree, 0, true);
    }
  } else if (o.type === 'board') {
    const ship = o.ship;
    if (ship.hp <= 0 || spaceOf(ship.cargo) + sizeOf(u.type) > seats(ship) || (ship.order?.pair !== o.pair && gap(u, ship) > 3)) return finish(u);
    // a praia lota: quem chegou o mais perto que dá também sobe
    const reach = goTo(w, u, o, o.pair.lx + 0.5, o.pair.ly + 0.5) ? 7 : 3.2;
    if (Math.hypot(u.x - ship.x, u.y - ship.y) < reach) {
      u.aboard = ship;
      u.order = null;
      u.queue = [];
      ship.cargo.push(u);
      stow(w, u, ship);
      w.events.push({ type: 'splash', x: ship.x, y: ship.y, owner: u.owner });
    }
  } else if (o.type === 'pickup') {
    const there = o.there || goTo(w, u, o, o.pair.wx + 0.5, o.pair.wy + 0.5);
    if (there) o.there ??= w.time;
    // parte sem os atrasados depois de esperar o bastante
    if (there && (!boarding(w, u).length || ((u.cargo.length || u.loot) && w.time - o.there > BOARD_WAIT))) {
      if (o.then && (u.cargo.length || (o.then.home && u.loot))) u.order = o.then;
      else finish(u);
    }
  } else if (o.type === 'unload') {
    if (stuck(u) || goTo(w, u, o, o.pair.wx + 0.5, o.pair.wy + 0.5)) land(w, u, o);
  } else if (o.type === 'ram') ram(w, u, o);
  else if (o.type === 'raid') raid(w, u, o);
  else if (o.type === 'haven') haven(w, u, o);
}

function land(w, ship, o) {
  const crew = ship.cargo, held = stuck(ship), region = held ? ship.region : o.region;
  // de um drakkar preso se desce ali mesmo, no gelo
  const at = held ? spots(w.map, region, ship.x | 0, ship.y | 0, crew.length) : spots(w.map, region, o.pair.lx, o.pair.ly, crew.length);
  if (held && at.length < crew.length) return;
  ship.cargo = [];
  crew.forEach((u, i) => {
    Object.assign(u, { aboard: null, region, x: at[i][0] + 0.5, y: at[i][1] + 0.5, order: null, queue: [], target: null });
    u.home = { x: u.x, y: u.y };
    w.units.push(u);
  });
  w.events.push({ type: 'splash', x: ship.x, y: ship.y, owner: ship.owner });
  if (o.raid && !held) return startRaid(w, ship, crew, o.raid, o.pair);
  if (hostile(w, ship, o.target)) orderAttack(w, crew, o.target);
  else if (held) orderMove(w, crew, o.x, o.y, { attack: true });
  else formation(w, crew, o.region, Math.floor(o.x), Math.floor(o.y), true, false);
  finish(ship);
}

function separate(w) {
  const us = w.units;
  for (let i = 0; i < us.length; i++) {
    const a = us[i], r = a.type === 'ship' ? 2 : 0.72;
    for (let j = i + 1; j < us.length; j++) {
      const b = us[j];
      if (w.map.root[a.region] !== w.map.root[b.region]) continue;
      // navio em viagem passa pelos outros, senão um parado fecha o canal
      if (r === 2 && (a.moving || b.moving)) continue;
      // idem para quem ainda vai ao seu lugar na formação e quem já chegou, numa passagem estreita
      if ((a.firm && !a.order && b.order?.exact) || (b.firm && !b.order && a.order?.exact)) continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      if (dx > r || dx < -r || dy > r || dy < -r) continue;
      let d = Math.hypot(dx, dy);
      if (d >= r) continue;
      if (d < 0.01) { dx = ((a.id * 7) % 5) - 2.5; dy = ((a.id * 3) % 5) - 2.5; d = Math.hypot(dx, dy); }
      const p = ((r - Math.min(d, r)) * 0.25) / d;
      nudge(w, a, -dx * p, -dy * p);
      nudge(w, b, dx * p, dy * p);
    }
  }
}

function tickTower(w, t) {
  if (t.hp <= 0) return;
  tickWorks(w, t);
  if (!t.level) return;
  if (w.time - t.lastHit > REPAIR_DELAY) t.hp = Math.min(towerHp(t), t.hp + towerHp(t) * 0.01 * DT);
  t.cd -= DT;
  if (t.altar || t.cd > 0) return;
  const { range, dmg } = statsOf(t), e = nearestEnemy(w, t, range, () => true);
  t.cd = e ? 1.1 : 0.3;
  if (e) shoot(w, t, e, dmg);
}

// quanto do treino da vez a cidade completa por segundo
export const trainRate = (w, t) => (FOCUS[t.focus].train * (1 + tech(w, t.owner, 'forge'))) / UNITS[t.queue[0].type].train;
export const growth = (w, t) => FOCUS[t.focus].grow * w.clans[t.owner].boost
  * (1 + w.clans[t.owner].bonus.fertile * RESOURCES.fertile.grow + tech(w, t.owner, 'feasts'));

function tickTown(w, t) {
  const L = LEVELS[t.level], F = FOCUS[t.focus], clan = w.clans[t.owner];
  if (w.time - t.lastHit > REPAIR_DELAY) {
    t.hp = Math.min(maxHp(t), t.hp + maxHp(t) * 0.005 * F.repair * DT);
    // aldeias neutras crescem devagar e só até Vila
    if (clan || t.level < 1) t.grow += DT * (clan ? growth(w, t) : 0.25);
    if (t.grow >= L.grow) {
      const frac = t.hp / maxHp(t);
      t.level++;
      t.grow = 0;
      t.hp = frac * maxHp(t);
      w.events.push({ type: 'levelup', x: t.x, y: t.y, town: t });
    }
  }
  t.cd -= DT;
  if (t.cd <= 0) {
    t.cd = 0.3;
    const e = nearestEnemy(w, t, TOWN_RANGE, () => true);
    if (e) { t.cd = 1.1; shoot(w, t, e, L.dmg * F.dmg * (clan ? 1 : 0.6)); }
  }
  const q = t.queue[0];
  if (!q) return;
  t.progress += DT * trainRate(w, t);
  if (t.progress < 1) return;
  t.queue.shift();
  t.progress = 0;
  const [sx, sy] = q.type === 'ship' ? [t.dock.wx, t.dock.wy] : [t.tx, t.ty + 2];
  const u = spawn(w, q.type, t.owner, sx + 0.5, sy + 0.5);
  w.events.push({ type: 'trained', x: u.x, y: u.y, unit: u, town: t });
  const waits = t.rally && musters(w, t, u);
  if (waits) u.muster = w.time;
  if (t.rally && !waits && !(t.rally.camp && u.type === 'ship')) orderMove(w, [u], t.rally.x, t.rally.y);
  else if (q.type !== 'ship') {
    const list = spots(w.map, t.region, t.tx, t.ty + 4, 12);
    const [x, y] = list[(w.rng() * list.length) | 0];
    orderMove(w, [u], x, y);
    if (waits && u.order) u.order.yard = true;
  }
}

function heal(w, u) {
  if (u.owner === NEUTRAL || u.hp >= u.maxHp || w.time - u.hurt < REPAIR_DELAY) return;
  for (const t of w.towns) if (t.owner === u.owner && Math.hypot(t.x - u.x, t.y - u.y) < 11) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.03 * DT); return; }
  const c = campOf(w, u.owner);
  if (c && !c.work && Math.hypot(c.x - u.x, c.y - u.y) < CAMP.reach) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * CAMP.heal * DT);
}

export function tick(w) {
  if (w.winner !== null || w.duel) return;
  w.time += DT;
  tickWeather(w);
  tickDares(w);
  tickDiplomacy(w, DT);
  tickIce(w);
  tickEconomy(w, DT);
  tickRites(w);
  w.clans.forEach((c, o) => { if (c.alive) c.silver += income(w, o) * c.boost * DT; });
  for (const t of w.towns) tickTown(w, t);
  for (const t of w.towers) tickTower(w, t);
  tickHalls(w);
  tickCamps(w);
  if (Math.round(w.time / DT) % 4 === 0) { tickStealth(w); tickJarls(w); }
  tickFolk(w);
  const fires = burning(w);
  for (const u of w.units.slice()) {
    if (!alive(u)) continue;
    u.moving = false;
    u.cd -= DT;
    if (!panic(w, u, fires)) act(w, u);
    if (u.drawn > 0 && u.aimed !== w.time) u.drawn = Math.max(0, u.drawn - 2 * DT); // sem alvo, afrouxa o arco
    heal(w, u);
  }
  tickDrill(w);
  tickPlunder(w);
  separate(w);
  for (const a of w.arrows.slice()) {
    a.t += DT;
    const k = Math.min(1, a.t / a.dur);
    a.x = a.x0 + (a.target.x - a.x0) * k;
    a.y = a.y0 + (a.target.y - a.y0) * k;
    if (k === 1 && a.target.kind === 'tree') { kindleTree(w, a.target.i, a.from.owner); continue; }
    if (k < 1 || !alive(a.target) || !foe(w, a.from.owner, a.target.owner)) continue;
    // acende antes de ferir: a flecha que toma a cidade não a deixa queimando para o novo dono
    if (a.lit) ignite(w, a.target, a.from.owner);
    if (a.dmg) damage(w, a.target, a.dmg, a.from);
  }
  w.arrows = w.arrows.filter((a) => a.t < a.dur);
  tickFire(w);
  w.units = w.units.filter(alive);
  w.folk = w.folk.filter((f) => f.hp > 0);
  if (w.fog && Math.round(w.time / DT) % 4 === 0) w.fog.forEach((f, o) => { if (w.clans[o].alive) f.update(); });
  const turn = Math.round(w.time / DT) % 40;
  if (turn % 10 === 0 && w.clans[turn / 10].alive && w.clans[turn / 10].style) think(w, turn / 10);
}
