import { W, H, RAGNAROK, NEUTRAL } from './config.js';
import { idx, inside, iced, nearestCoast } from './map.js';
import { spots } from './path.js';
import { alive, damage, give } from './sim.js';

// Fimbulwinter: os canais estreitos congelam early segundos antes do Ragnarök, ou aos viking segundos quando ele vale desde o começo.
// span: largura, em tiles, do canal que congela; warn: do aviso até fechar; thaw: do estalo até derreter;
// pocket: tiles de mar que o gelo pode deixar cercados, e que congelam junto
export const ICE = { early: 3 * 60, viking: 5 * 60, warn: 60, span: 8, thaw: 10, pocket: 40 };
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// at: quando fecha; thawAt: quando derrete; tiles: o gelo, da praia para o meio do canal
export const initIce = (w) => { w.ice = { at: RAGNAROK - ICE.early, now: 'open', thawAt: null, tiles: [] }; };

function flood(starts, ok) {
  const seen = new Uint8Array(W * H), list = starts.filter(ok);
  for (const n of list) seen[n] = 1;
  for (const n of list) for (const [dx, dy] of N4) {
    const x = (n % W) + dx, y = ((n / W) | 0) + dy, m = idx(x, y);
    if (inside(x, y) && !seen[m] && ok(m)) { seen[m] = 1; list.push(m); }
  }
  return seen;
}

// Os tiles de mar que congelam, do mais perto da praia ao mais longe. Nenhum porto fica sem saída para o mar aberto
export function canals(map) {
  const isles = map.coast.flatMap((list, r) => (list.length ? [[r, [...new Map(list.map((c) => [idx(c.lx, c.ly), c])).values()]]] : []));
  const pairs = new Map(), water = [];
  for (let i = 0; i < W * H; i++) {
    if (map.region[i] !== 0) continue;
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
  const ice = new Map(), sorted = [...pairs.values()].sort((p, q) => p.wide - q.wide);
  const sea = () => flood([0], (n) => map.region[n] === 0 && !ice.has(n));
  let pocket = [];
  const freeze = (p, limit) => {
    const list = p.list.filter((t) => t.wide <= limit);
    for (const t of list) ice.set(t.i, t.d);
    const open = sea(), shut = water.filter((n) => !ice.has(n) && !open[n]);
    if (shut.length <= ICE.pocket && map.towns.every((t) => open[idx(t.dock.wx, t.dock.wy)])) { pocket = shut; return true; }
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

function shut(w) {
  const { map, ice } = w;
  for (const i of ice.tiles) map.walk[i] = 127; // ainda sem ilha: o número do grupo vem a seguir
  const done = new Set();
  map.coast.forEach((list, r) => {
    if (!list.length || done.has(r)) return;
    const reach = flood([idx(list[0].lx, list[0].ly)], (n) => map.walk[n] > 0);
    for (let n = 0; n < reach.length; n++) if (reach[n]) {
      map.walk[n] = r;
      if (map.region[n] > 0) { map.root[map.region[n]] = r; done.add(map.region[n]); }
    }
  });
  reroute(w);
  // o gelo empurra para fora os drakkars que estão no canal
  for (const s of w.units) if (s.type === 'ship' && iced(map, idx(s.x | 0, s.y | 0))) {
    const [[x, y]] = spots(map, 0, s.x | 0, s.y | 0, 1);
    Object.assign(s, { x: x + 0.5, y: y + 0.5 });
    s.home = { x: s.x, y: s.y };
  }
}

function melt(w) {
  const { map } = w, sunk = w.units.filter((u) => u.type !== 'ship' && alive(u) && iced(map, idx(u.x | 0, u.y | 0)));
  map.walk.set(map.region);
  map.root = map.root.map((_, r) => r);
  reroute(w);
  for (const u of sunk) {
    w.events.push({ type: 'splash', x: u.x, y: u.y, owner: u.owner });
    damage(w, u, Infinity, { owner: NEUTRAL });
  }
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
    ice.tiles = canals(map);
    say(w, 'coming');
  } else if (ice.now === 'coming' && w.time >= ice.at) {
    shut(w);
    say(w, 'shut');
  } else if (ice.now === 'cracking') {
    // quem está parado no gelo sai sozinho
    for (const u of w.units) if (!u.order && !u.target && u.type !== 'ship' && iced(map, idx(u.x | 0, u.y | 0))) {
      const c = nearestCoast(map, u.region, u.x, u.y);
      give(u, { type: 'move', attack: false, x: c.lx + 0.5, y: c.ly + 0.5, fx: c.lx, fy: c.ly });
    }
    if (w.time < ice.thawAt) return;
    melt(w);
    Object.assign(ice, { tiles: [], thawAt: null });
    say(w, 'open');
  }
}
