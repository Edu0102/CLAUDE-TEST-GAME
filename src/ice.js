import { DT, W, H, RAGNAROK, NEUTRAL } from './config.js';
import { idx, inside, iced, joined, nearestCoast } from './map.js';
import { flowField, nextStep, spots } from './path.js';
import { foe, surprise } from './diplomacy.js';
import { alive, damage, finish, gap, give, orderStop, walk } from './sim.js';

// Fimbulwinter: os canais estreitos congelam early segundos antes do Ragnarök, ou aos viking segundos quando ele vale desde o começo.
// span: largura, em tiles, do canal que congela; warn: do aviso até fechar; thaw: do estalo até derreter;
// pocket: tiles de mar que o gelo pode deixar cercados, e que congelam junto;
// hull: vida que o drakkar perde por placa de 2x2 quebrada, uma a cada pace segundos; hole: segundos até o buraco fechar;
// dig: segundos que uma tropa leva para soltar um drakkar preso, divididos entre até crew tropas a near tiles dele
export const ICE = { early: 3 * 60, viking: 5 * 60, warn: 60, span: 8, thaw: 10, pocket: 40, hull: 24, pace: 1, hole: 10, dig: 12, crew: 4, near: 2.5 };
const FLOE = 127; // em map.walk: gelo solto de qualquer ilha, entre buracos
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// at: quando fecha; thawAt: quando derrete; tiles: o gelo, da praia para o meio do canal; holes: placas quebradas { tiles, until }
export const initIce = (w) => { w.ice = { at: RAGNAROK - ICE.early, now: 'open', thawAt: null, tiles: [], holes: [] }; };
// drakkar preso no gelo: a região dele deixa de ser o mar e passa a ser a de quem anda em volta
export const stuck = (u) => u.type === 'ship' && u.region > 0;
const here = (u) => idx(u.x | 0, u.y | 0);

function flood(starts, ok) {
  const seen = new Uint8Array(W * H), list = starts.filter(ok);
  for (const n of list) seen[n] = 1;
  for (const n of list) for (const [dx, dy] of N4) {
    const x = (n % W) + dx, y = ((n / W) | 0) + dy, m = idx(x, y);
    if (inside(x, y) && !seen[m] && ok(m)) { seen[m] = 1; list.push(m); }
  }
  return seen;
}

const known = new WeakMap(); // mapa -> canais, contados uma vez só
// Os tiles de mar que congelam, do mais perto da praia ao mais longe. Nenhum porto nem ilha fica sem saída para o mar aberto
export function canals(map) {
  if (!known.has(map)) known.set(map, channels(map));
  return known.get(map);
}
function channels(map) {
  const isles = map.coast.flatMap((list, r) => (list.length ? [[r, [...new Map(list.map((c) => [idx(c.lx, c.ly), c])).values()]]] : []));
  const pairs = new Map(), water = [], ice = new Map();
  const sea = () => flood([0], (n) => map.region[n] === 0 && !ice.has(n)), whole = sea();
  for (let i = 0; i < W * H; i++) {
    if (!whole[i]) continue; // lagoa no meio da ilha não congela
    water.push(i);
    const x = i % W, y = (i / W) | 0;
    const [a, b] = isles.map(([r, list]) => {
      let d = Infinity;
      for (const c of list) { const q = (c.lx - x) ** 2 + (c.ly - y) ** 2; if (q < d) d = q; }
      return { r, d: Math.sqrt(d) };
    }).sort((p, q) => p.d - q.d);
    if (!b) return [];
    const key = Math.min(a.r, b.r) * 99 + Math.max(a.r, b.r), wide = a.d + b.d - 1;
    if (!pairs.has(key)) pairs.set(key, { wide, list: [] });
    const p = pairs.get(key);
    p.wide = Math.min(p.wide, wide);
    p.list.push({ i, wide, d: a.d });
  }
  const sorted = [...pairs.values()].sort((p, q) => p.wide - q.wide);
  let pocket = [];
  const freeze = (p, limit) => {
    const list = p.list.filter((t) => t.wide <= limit);
    for (const t of list) ice.set(t.i, t.d);
    const open = sea(), shut = water.filter((n) => !ice.has(n) && !open[n]);
    if (shut.length <= ICE.pocket && map.towns.every((t) => open[idx(t.dock.wx, t.dock.wy)])
      && isles.every(([r]) => map.coast[r].some((c) => open[idx(c.wx, c.wy)]))) { pocket = shut; return true; }
    for (const t of list) ice.delete(t.i);
    return false;
  };
  for (const p of sorted) if (p.wide <= ICE.span) freeze(p, ICE.span + 0.5);
  // sem canal estreito no mapa, congela o menos largo
  if (!ice.size) sorted.some((p) => freeze(p, p.wide + 1.5));
  for (const n of pocket) ice.set(n, ICE.span / 2);
  return [...ice].sort((a, b) => a[1] - b[1]).map(([n]) => n);
}

// caminhos guardados e praias de embarque valiam para o mar de antes
function reroute(w) {
  w.fields.clear();
  w.map.era++;
  const swaps = new Map();
  const fix = (o) => {
    if (!o) return;
    fix(o.then);
    if (!o.pair || !iced(w.map, idx(o.pair.wx, o.pair.wy))) return;
    // tropas e drakkar se acham pelo mesmo par
    if (!swaps.has(o.pair)) swaps.set(o.pair, nearestCoast(w.map, w.map.region[idx(o.pair.lx, o.pair.ly)], o.pair.lx, o.pair.ly));
    Object.assign(o, { pair: swaps.get(o.pair), there: null });
  };
  for (const u of w.units) for (const o of [u.order, ...u.queue]) fix(o);
}

// refaz quem chega a pé aonde, com o gelo e os buracos de agora
function regroup(w) {
  const { map, ice } = w, done = new Set();
  map.walk.set(map.region);
  for (const i of ice.tiles) map.walk[i] = FLOE;
  for (const h of ice.holes) for (const i of h.tiles) map.walk[i] = 0;
  map.coast.forEach((list, r) => {
    if (!list.length || done.has(r)) return;
    const reach = flood([idx(list[0].lx, list[0].ly)], (n) => map.walk[n] > 0);
    for (let n = 0; n < reach.length; n++) if (reach[n]) {
      map.walk[n] = r;
      if (map.region[n] > 0) { map.root[map.region[n]] = r; done.add(map.region[n]); }
    }
  });
  // um buraco pode deixar quem está no gelo do lado de outra ilha
  for (const u of w.units) {
    const g = map.walk[here(u)];
    if (u.region > 0 && iced(map, here(u)) && g !== FLOE && map.root[u.region] !== g) u.region = g;
  }
  reroute(w);
}

function trap(w, s) {
  const g = w.map.walk[here(s)];
  s.region = g === FLOE ? w.map.towns[0].region : g;
  s.dig = 0;
  // quem ia desembarcar desce ali mesmo
  if (s.order?.type !== 'unload' || !s.cargo.length) orderStop([s]);
  w.events.push({ type: 'trapped', x: s.x, y: s.y, unit: s });
}
const trapAll = (w) => { for (const s of w.units) if (s.type === 'ship' && !stuck(s) && alive(s) && iced(w.map, here(s))) trap(w, s); };

function shut(w) {
  regroup(w);
  // o gelo empurra para fora os drakkars em viagem; os parados ficam presos
  for (const s of w.units) if (s.type === 'ship' && s.order && iced(w.map, here(s))) {
    const [at] = spots(w.map, 0, s.x | 0, s.y | 0, 1);
    if (at) Object.assign(s, { x: at[0] + 0.5, y: at[1] + 0.5 });
  }
  trapAll(w);
}

// Quebra a placa do tile i. Quem está nela afunda, de qualquer clã; gentle: as tropas abrem com cuidado, e ninguém cai
function crack(w, s, i, gentle) {
  const { map } = w, x = (i % W) & ~1, y = ((i / W) | 0) & ~1;
  const tiles = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => idx(x + a, y + b)).filter((n) => iced(map, n));
  const men = w.units.filter((u) => u.type !== 'ship' && alive(u) && tiles.includes(here(u)));
  w.ice.holes.push({ tiles, until: w.time + ICE.hole });
  // drakkar preso na placa, de qualquer clã, volta a boiar com a carga e as ordens que tinha
  for (const u of w.units) if (stuck(u) && tiles.includes(here(u))) u.region = u.dig = 0;
  regroup(w);
  w.events.push({ type: 'crack', x: x + 1, y: y + 1, owner: s.owner, sunk: gentle ? 0 : men.length });
  if (gentle) {
    for (const u of men) { const [at] = spots(map, u.region, u.x | 0, u.y | 0, 1); if (at) Object.assign(u, { x: at[0] + 0.5, y: at[1] + 0.5 }); }
    return;
  }
  // afundar tropas de quem não está em guerra é atacar sem aviso
  for (const o of new Set(men.map((u) => u.owner))) if (o !== s.owner && !foe(w, s.owner, o)) surprise(w, s.owner, o);
  drown(w, men, s);
  damage(w, s, ICE.hull, { owner: NEUTRAL, ice: true });
}
function drown(w, men, by) {
  for (const u of men) {
    w.events.push({ type: 'splash', x: u.x, y: u.y, owner: u.owner });
    damage(w, u, Infinity, by && by.owner !== u.owner ? by : { owner: NEUTRAL, ice: true });
  }
}

// Drakkar com ordem de quebrar o gelo até o.x, o.y: prefere a água livre e abre uma placa de cada vez
export function ram(w, u, o) {
  if (stuck(u)) return;
  const bare = { ...w.map, walk: w.map.region, root: [0] };
  o.field ??= flowField(bare, 0, [[o.x | 0, o.y | 0]], (n) => (iced(w.map, n) ? 4 : 1));
  const step = nextStep(bare, 0, o.field, u.x | 0, u.y | 0);
  if (!step) return Math.hypot(o.x - u.x, o.y - u.y) < 0.3 ? finish(u) : walk(w, u, o.x, o.y);
  const next = idx(...step);
  if (!iced(w.map, next)) return walk(w, u, step[0] + 0.5, step[1] + 0.5);
  if (w.time < (o.next ?? 0)) return;
  o.next = w.time + ICE.pace;
  crack(w, u, next, o.gentle);
}

// as tropas do clã em volta de um drakkar preso abrem um canal até o mar
function dig(w, s) {
  const crew = w.units.filter((u) => u.owner === s.owner && u.type !== 'ship' && !u.target && alive(u) && gap(u, s) <= ICE.near).length;
  s.dig += (DT * Math.min(crew, ICE.crew)) / ICE.dig;
  if (s.dig < 1) return;
  const open = flood([0], (n) => w.map.walk[n] === 0);
  let best = 0, bd = Infinity;
  open.forEach((v, n) => { const d = v ? Math.hypot((n % W) + 0.5 - s.x, ((n / W) | 0) + 0.5 - s.y) : Infinity; if (d < bd) { bd = d; best = n; } });
  s.region = s.dig = 0;
  if (s.order) s.queue.unshift(s.order);
  s.order = { type: 'ram', gentle: true, x: (best % W) + 0.5, y: ((best / W) | 0) + 0.5 };
  s.target = null;
  crack(w, s, here(s), true);
}

function melt(w) {
  const { map, ice } = w, sunk = w.units.filter((u) => u.type !== 'ship' && alive(u) && iced(map, here(u)));
  Object.assign(ice, { tiles: [], holes: [], thawAt: null });
  map.root = map.root.map((_, r) => r);
  regroup(w);
  for (const s of w.units) if (stuck(s)) s.region = 0;
  drown(w, sunk);
}

const say = (w, now) => { w.ice.now = now; w.events.push({ type: 'ice', now }); };

// O Ragnarök recuou: o gelo racha e logo derrete, e o próximo inverno fica para antes do próximo Ragnarök
export function thaw(w) {
  w.ice.at = w.doomAt - ICE.early;
  if (w.ice.now === 'coming') Object.assign(w.ice, { now: 'open', tiles: [] });
  if (w.ice.now !== 'shut') return;
  w.ice.thawAt = w.time + ICE.thaw;
  say(w, 'cracking');
}

export function tickIce(w) {
  const { ice, map } = w;
  if (ice.now === 'open' && w.time >= ice.at - ICE.warn) {
    ice.tiles = [...canals(map)];
    say(w, 'coming');
  } else if (ice.now === 'coming' && w.time >= ice.at) {
    shut(w);
    say(w, 'shut');
  } else if (ice.now === 'cracking') {
    // quem está parado no gelo sai sozinho, para a terra mais próxima
    for (const u of w.units) if (!u.order && !u.target && u.type !== 'ship' && iced(map, here(u))) {
      const c = map.coast.flatMap((list, r) => (joined(map, r, u.region) ? list : [])).reduce((a, b) => (a && Math.hypot(b.lx - u.x, b.ly - u.y) >= Math.hypot(a.lx - u.x, a.ly - u.y) ? a : b), null);
      if (c) give(u, { type: 'move', attack: false, x: c.lx + 0.5, y: c.ly + 0.5, fx: c.lx, fy: c.ly });
    }
    if (w.time >= ice.thawAt) { melt(w); return say(w, 'open'); }
  }
  if (ice.holes.some((h) => h.until <= w.time)) {
    ice.holes = ice.holes.filter((h) => h.until > w.time);
    regroup(w);
    trapAll(w);
  }
  for (const s of w.units) if (stuck(s) && alive(s)) dig(w, s);
}
