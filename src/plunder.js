import { DT, UNITS, LEVELS, NEUTRAL, PORT, fitting } from './config.js';
import { foe, like } from './diplomacy.js';
import { idx, iced, joined, shores } from './map.js';
import { statsOf } from './towers.js';
import { tr } from './lang.js';
import { townsOf, freeShips, sendCrew, unloadOrder, give, goTo, fight, finish, hostile, nearestEnemy, orderMove, gap, alive, seats, later } from './sim.js';

// hold: prata que enche um drakkar; bag: máximo de um saco; share: fração da prata do dono dividida entre as casas da cidade;
// slow: quanto o navio cheio perde de velocidade; hp: vida de cada casa;
// rebuild: segundos até a casa ser refeita, só contados em paz; float: segundos que o baú boia
export const PLUNDER = { hold: 150, bag: 50, share: 1 / 3, slow: 0.3, hp: 180, rebuild: 75, float: 30 };
const CALM = 8; // segundos sem ataque para a casa começar a ser refeita
const GUARDS = 4; // guardas a esta distância são enfrentados antes das casas
const CLEAR = 8.5; // o drakkar espera fora do alcance das flechas da cidade

// o último lote é a mini mina, que nunca vira casa
export const housesOf = (t) => Math.min(t.plots.length - 1, Math.floor(((t.level + (t.level < 3 ? t.grow / LEVELS[t.level].grow : 0)) / 3) * t.plots.length + 0.35));
// t.down: um bit por casa derrubada; número simples, para a cidade lembrada na névoa guardar as ruínas de quando foi vista
export const fallen = (t, i) => (t.down >> i) & 1;
export const standing = (t) => t.huts.filter((h) => h.hp > 0);

export function initPlunder(w) {
  w.chests = [];
  for (const t of w.towns) {
    t.down = 0;
    t.huts = t.plots.slice(0, -1).map(([x, y], i) => ({
      id: w.nextId++, kind: 'hut', type: 'hut', town: t, i, owner: t.owner, region: t.region,
      tx: x, ty: y, x: x + 1, y: y + 1, hp: 0, maxHp: PLUNDER.hp, back: 0, hurt: -9, lastHit: -99, fire: 0,
    }));
  }
  tickHuts(w);
}

function tickHuts(w) {
  for (const t of w.towns) {
    const n = housesOf(t), { hp } = PLUNDER;
    for (const h of t.huts) {
      h.owner = t.owner;
      if (h.i >= n) { h.hp = h.back = 0; t.down &= ~(1 << h.i); continue; }
      if (h.back > 0) {
        if (w.time - t.lastHit < CALM || (h.back -= DT) > 0) continue;
        h.back = 0;
        h.hp = hp;
        t.down &= ~(1 << h.i);
        w.events.push({ type: 'house', plot: t.plots[h.i], x: h.x, y: h.y });
      }
      if (!h.hp) h.hp = hp; else if (w.time - h.lastHit > CALM) h.hp = Math.min(hp, h.hp + hp * 0.02 * DT);
    }
  }
}

// a casa caiu: quem a derrubou leva o saco, tirado do que o dono tem guardado
export function wreck(w, h, by) {
  const t = h.town, clan = w.clans[t.owner];
  h.hp = 0;
  h.back = PLUNDER.rebuild;
  t.down |= 1 << h.i;
  const n = clan && alive(by) && by.kind === 'unit' ? Math.floor(Math.min(PLUNDER.bag, (clan.silver * PLUNDER.share) / housesOf(t))) : 0;
  if (n) { clan.silver -= n; by.loot += n; by.robbed = t.owner; }
  if (clan && w.clans[by.owner]) like(w, t.owner, by.owner, -3);
  w.events.push({ type: 'wreck', x: h.x, y: h.y, hut: h, by: by.owner, thief: by, n });
}

// quem levava prata morreu: em terra ela volta ao dono; no mar boia em um baú
export function spill(w, u) {
  if (!u.loot) return;
  if (u.type === 'ship') {
    w.chests.push({ x: u.x, y: u.y, silver: u.loot, until: w.time + PLUNDER.float, robbed: u.robbed });
    w.events.push({ type: 'chest', x: u.x, y: u.y, n: u.loot, from: u.owner });
  } else if (w.clans[u.robbed]?.alive) w.clans[u.robbed].silver += u.loot;
  u.loot = 0;
}

export const burden = (u) => 1 - PLUNDER.slow * Math.min(1, u.loot / PLUNDER.hold);

// praia mais próxima da cidade fora do alcance das flechas dela, das torres e das outras cidades inimigas da ilha
function landing(w, town, o) {
  const towns = w.towns.filter((t) => t.region === town.region && foe(w, o, t.owner));
  const towers = w.towers.filter((t) => t.region === town.region && t.level && !t.altar && foe(w, o, t.owner));
  const far = (c, e) => Math.hypot(c.wx + 0.5 - e.x, c.wy + 0.5 - e.y);
  const safe = (c) => Math.min(...towns.map((t) => far(c, t) - CLEAR), ...towers.map((t) => far(c, t) - statsOf(t).range - 1));
  const coast = shores(w.map, town.region), ok = coast.filter((c) => safe(c) >= 0);
  return ok.length ? ok.reduce((a, b) => (far(b, town) < far(a, town) ? b : a)) : coast.reduce((a, b) => (safe(b) > safe(a) ? b : a));
}

// Manda tropas (e drakkars já carregados) pilhar a cidade. Devolve null ou um aviso para o jogador
export function orderRaid(w, units, town, queue = false) {
  const troops = units.filter((u) => u.type !== 'ship'), loaded = units.filter((u) => u.cargo?.length);
  if (!troops.length && !loaded.length) return tr('Selecione tropas para pilhar', 'Select troops to plunder');
  const o = units[0].owner;
  if (town.owner === NEUTRAL) return tr('Aldeias livres não guardam prata', 'Free villages hold no silver');
  if (town.owner === o) return tr('Escolha uma cidade inimiga', 'Choose an enemy town');
  if (!foe(w, o, town.owner)) return tr('Só dá para pilhar clãs em guerra com você', 'You can only plunder clans at war with you');
  const pair = landing(w, town, o);
  const then = () => ({ type: 'unload', pair, region: town.region, x: town.x, y: town.y, target: null, raid: town });
  for (const s of loaded) give(s, then(), queue);
  if (later(troops, queue, { raid: town, x: town.x, y: town.y })) return null;
  let left = troops;
  while (left.length) {
    const { region, x, y } = left[0], free = freeShips(w, o), to = region === town.region ? { x: pair.wx, y: pair.wy } : { x, y };
    if (!free.length) break;
    const ship = free.reduce((a, b) => (Math.hypot(a.x - to.x, a.y - to.y) <= Math.hypot(b.x - to.x, b.y - to.y) ? a : b));
    const crew = fitting(left.filter((u) => u.region === region), seats(ship));
    left = left.filter((u) => !crew.includes(u));
    if (region === town.region) startRaid(w, ship, crew, town, pair); else sendCrew(w, crew, ship, then());
  }
  if (!left.length) return null;
  return left.length === troops.length ? tr('Sem drakkar livre para levar a prata', 'No free longship to carry the silver') : tr(`${left.length} sem lugar: faltam drakkars`, `${left.length} without a seat: not enough longships`);
}

export function startRaid(w, ship, crew, town, pair) {
  give(ship, { type: 'haven', pair, town, crew, size: crew.length });
  for (const u of crew) give(u, { type: 'raid', pair, town, ship });
  w.events.push({ type: 'raid', x: town.x, y: town.y, by: ship.owner, town });
}

const homeOf = (w, u) => townsOf(w, u.owner).reduce((a, b) => (a && Math.hypot(a.x - u.x, a.y - u.y) <= Math.hypot(b.x - u.x, b.y - u.y) ? a : b), null);
const inRaid = (w, ship) => ship.order.crew.filter((u) => alive(u) && joined(w.map, u.region, ship.order.town.region));

// Navios que podem fugir: os que esperam um bando, os que vão pilhar e os que levam prata
export const raiders = (units) => [...new Set(units.map((u) => (u.order?.type === 'raid' ? u.order.ship : u)))]
  .filter((s) => s.type === 'ship' && s.hp > 0 && !s.order?.home && !s.order?.then?.home && (s.order?.type === 'haven' || s.order?.raid || s.loot));

// embarca o bando e leva tudo para a cidade do clã mais próxima
export function flee(w, ship) {
  const home = homeOf(w, ship);
  if (!home) return;
  const { pair } = ship.order ?? {}, crew = ship.order?.type === 'haven' ? inRaid(w, ship) : [];
  const then = { ...unloadOrder(w, home.region, home.x, home.y, null), pair: home.dock, home };
  if (ship.loot || crew.some((u) => u.loot)) w.events.push({ type: 'escape', x: ship.x, y: ship.y, by: ship.owner, robbed: ship.robbed ?? crew.find((u) => u.loot).robbed, n: ship.loot + crew.reduce((s, u) => s + u.loot, 0) });
  if (!crew.length) return give(ship, then);
  give(ship, { type: 'pickup', pair, then });
  for (const u of crew) give(u, { type: 'board', ship, pair });
}

// tropa em pilhagem: derruba casas e leva cada saco ao drakkar
export function raid(w, u, o) {
  const { ship, pair, town } = o;
  if (ship.hp <= 0 || ship.order?.type !== 'haven' || !foe(w, u.owner, town.owner)) return finish(u);
  if (u.loot) {
    const there = goTo(w, u, (o.run ??= {}), pair.lx + 0.5, pair.ly + 0.5);
    if (Math.hypot(u.x - ship.x, u.y - ship.y) < (there ? 7 : 3.2)) { stow(w, u, ship); o.run = null; }
    return;
  }
  if (!hostile(w, u, u.target) || gap(u, u.target) > GUARDS + 1) u.target = null;
  if (!u.target && w.time >= u.scan) {
    u.scan = w.time + 0.35;
    u.target = nearestEnemy(w, u, GUARDS, (e) => e.kind === 'unit' && joined(w.map, e.region, u.region));
  }
  if (u.target && fight(w, u, (u.chase ??= {}), u.target)) return;
  if (!(o.hut?.hp > 0)) {
    // espalha o bando: cada colega na mesma casa a deixa "mais longe"
    const cost = (h) => gap(u, h) + 0.8 * ship.order.crew.filter((v) => v !== u && alive(v) && v.order?.hut === h).length;
    o.hut = standing(town).reduce((a, b) => (a && cost(a) <= cost(b) ? a : b), null);
  }
  if (o.hut) fight(w, u, o, o.hut); else goTo(w, u, (o.run ??= {}), pair.lx + 0.5, pair.ly + 0.5);
}

export function stow(w, u, ship) {
  if (!u.loot) return;
  const n = u.loot;
  ship.loot += n;
  ship.robbed = u.robbed;
  u.loot = 0;
  w.events.push({ type: 'stow', x: ship.x, y: ship.y, owner: ship.owner, ship, n, from: { x: u.x, y: u.y } });
}

// drakkar esperando na praia: defende-se e parte sozinho quando não há mais o que fazer ali
export function haven(w, s, o) {
  o.there ||= goTo(w, s, o, o.pair.wx + 0.5, o.pair.wy + 0.5);
  if (o.there) {
    const e = nearestEnemy(w, s, UNITS.ship.range, () => true);
    if (e) fight(w, s, (s.chase ??= {}), e);
  }
  const crew = inRaid(w, s), idle = !standing(o.town).length && !crew.some((u) => u.loot);
  if (crew.length && s.loot < PLUNDER.hold && !idle && foe(w, s.owner, o.town.owner)) return;
  if (s.loot || crew.length) flee(w, s); else finish(s);
}

export function tickPlunder(w) {
  tickHuts(w);
  for (const u of w.units) {
    if (!alive(u)) continue;
    const ship = u.type === 'ship';
    // o porto de destino caiu no caminho: procura outro
    if (ship && u.order?.home && u.order.home.owner !== u.owner) flee(w, u);
    // baú sobre o gelo: quem chegar a pé também leva
    for (const c of w.chests) if ((ship || iced(w.map, idx(c.x | 0, c.y | 0))) && Math.hypot(c.x - u.x, c.y - u.y) < 2.5) {
      u.loot += c.silver;
      u.robbed = c.robbed;
      w.events.push({ type: 'stow', x: u.x, y: u.y, owner: u.owner, ship: u, n: c.silver, from: c });
      c.silver = 0;
    }
    if (ship && !u.order && !u.loot) {
      const c = w.chests.find((v) => v.silver && Math.hypot(v.x - u.x, v.y - u.y) < 10);
      if (c) orderMove(w, [u], c.x, c.y);
    }
    const port = u.loot && townsOf(w, u.owner).find((t) => (ship ? Math.hypot(t.dock.wx + 0.5 - u.x, t.dock.wy + 0.5 - u.y) : gap(u, t)) < PORT);
    if (!port) continue;
    w.clans[u.owner].silver += u.loot;
    w.events.push({ type: 'spoils', x: u.x, y: u.y, by: u.owner, n: u.loot, robbed: u.robbed, town: port });
    u.loot = 0;
  }
  w.chests = w.chests.filter((c) => c.silver && c.until > w.time);
}
