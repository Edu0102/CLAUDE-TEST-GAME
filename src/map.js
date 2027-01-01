import { W, H, DEEP, SHALLOW, SAND, GRASS, FOREST, ROCK, NEUTRAL, RESOURCES } from './config.js';

// mulberry32
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.state = () => a; // makeRng(state) continua a sequência daqui
  return next;
}

export function hash2(x, y, s = 0) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const f = (t) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

export const idx = (x, y) => y * W + x;
export const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function flood(start, ok) {
  const seen = new Uint8Array(W * H);
  const list = [start];
  seen[start] = 1;
  for (let i = 0; i < list.length; i++) {
    const x = list[i] % W, y = (list[i] / W) | 0;
    for (const [dx, dy] of N4) {
      const n = idx(x + dx, y + dy);
      if (inside(x + dx, y + dy) && !seen[n] && ok(n)) { seen[n] = 1; list.push(n); }
    }
  }
  return { seen, list };
}

const NAMES = ['Hrafnvik', 'Ulfheim', 'Bjornstad', 'Ormsund', 'Skarholm', 'Frostvik', 'Eldby', 'Tyrsnes',
  'Grimfjord', 'Sælund', 'Vargness', 'Isborg', 'Kaldvik', 'Runheim', 'Stormey', 'Ravnsund', 'Hvalsey', 'Torshavn', 'Myrdal', 'Askvoll'];

// Casas crescem nestes lotes 2x2 (canto superior esquerdo relativo ao centro da cidade)
export const PLOTS = [[-5, -1], [4, -1], [-2, -5], [1, -5], [-5, 3], [4, 3], [-5, -4], [4, -4], [-1, 4]];

// ---------- posição das ilhas ----------
const CHANNEL = 4;
const FAIR = 10; // diferença aceita entre os clãs, em tiles
const span = (list) => Math.max(...list) - Math.min(...list);

// Diferenças, em tiles, entre o clã mais bem e o mais mal colocado: até a ilha livre mais
// próxima, até a mais rica, até o rival mais próximo e na média dos rivais.
export function unfairness(islands) {
  const homes = islands.filter((i) => i.owner !== NEUTRAL), free = islands.filter((i) => i.owner === NEUTRAL);
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
  const rivals = homes.map((h) => homes.filter((o) => o !== h).map((o) => gap(h, o)));
  return [
    span(homes.map((h) => Math.min(...free.map((f) => gap(h, f))))),
    span(homes.map((h) => gap(h, free.find((f) => f.rich === 3)))),
    span(rivals.map((d) => Math.min(...d))),
    span(rivals.map((d) => (d[0] + d[1] + d[2]) / 3)),
  ];
}

// 4 ilhas natais do mesmo tamanho e de 2 a 5 livres. Parte de posições sorteadas e move uma
// ilha por vez, ficando só com o que melhora, até estarem afastadas e o começo ser justo.
function layout(rng) {
  const int = (a, b) => a + ((rng() * (b - a + 1)) | 0);
  const count = int(2, 5), home = int(16, 18);
  const make = (r, owner, rich) => ({ r, owner, rich });
  const sizes = [0, 1, 2, 3].map((o) => make(home, o, 1)).concat(make(int(15, 16), NEUTRAL, 3), Array.from({ length: count - 1 }, () => make(int(12, 15), NEUTRAL, 2)));
  const put = (is) => ({ ...is, x: int(is.r + 5, W - is.r - 6), y: int(is.r + 4, H - is.r - 5) });
  const cost = (list) => {
    let crowd = 0;
    for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) {
      const a = list[i], b = list[j];
      crowd += Math.max(0, a.r + b.r + CHANNEL - Math.hypot(a.x - b.x, a.y - b.y));
    }
    return crowd * 5 + unfairness(list).reduce((s, d) => s + Math.max(0, d - FAIR), 0);
  };
  let best = null, low = Infinity;
  for (let round = 0; round < 24 && low > 0; round++) {
    // não coube: tira uma ilha livre e tenta de novo
    if (round && round % 4 === 0 && sizes.length > 6) { sizes.pop(); low = Infinity; }
    let now = sizes.map(put), c = cost(now);
    for (let i = 0; i < 1200 && c > 0; i++) {
      const k = (rng() * now.length) | 0, is = now[k], q = put(is);
      // às vezes pula para longe, em geral só dá um passo curto
      if (rng() > 0.15) { q.x = Math.max(is.r + 5, Math.min(W - is.r - 6, is.x + int(-6, 6))); q.y = Math.max(is.r + 4, Math.min(H - is.r - 5, is.y + int(-6, 6))); }
      const next = now.with(k, q), d = cost(next);
      if (d <= c) { now = next; c = d; }
    }
    if (c < low) { low = c; best = now; }
  }
  return best;
}

// poucas sementes dão uma ilha sem lugar para tudo: aí vale o mapa da próxima
export function makeMap(seed) {
  for (;; seed++) {
    try { return drawMap(seed); } catch (e) { if (!(e instanceof Cramped)) throw e; }
  }
}
class Cramped extends Error {}

function drawMap(seed) {
  const rng = makeRng(seed);
  const tiles = new Uint8Array(W * H).fill(DEEP);
  const blocked = new Uint8Array(W * H);
  const islands = layout(rng);

  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
    const edge = 0.68 + noise(x / 6, y / 6, seed) * 0.5 + (noise(x / 2.5, y / 2.5, seed + 1) - 0.5) * 0.14;
    // tiles até a margem de cada ilha; negativo é terra. Perto de duas ilhas fica um canal.
    const [near, next] = islands.map((is) => Math.hypot(x - is.x, (y - is.y) * 1.1) - edge * is.r).sort((p, q) => p - q);
    if (near < 0 && next > CHANNEL) tiles[idx(x, y)] = GRASS;
  }

  const free = NAMES.slice();
  const takeName = () => free.splice((rng() * free.length) | 0, 1)[0];
  const towns = [];
  const addTown = (x, y, owner) => {
    // garante chão firme em volta da cidade
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
      if (Math.hypot(dx, dy) < 7.6 && inside(x + dx, y + dy)) tiles[idx(x + dx, y + dy)] = GRASS;
    }
    towns.push({ x, y, owner, name: takeName() });
  };
  for (const is of islands) {
    // cidades se afastam uma da outra dentro da ilha
    const a = rng() * Math.PI * 2;
    const cx = Math.cos(a) * 8, cy = Math.sin(a) * 7;
    if (is.owner !== NEUTRAL) {
      addTown(Math.round(is.x + cx), Math.round(is.y + cy), is.owner);
      addTown(Math.round(is.x - cx), Math.round(is.y - cy), NEUTRAL);
    } else if (is.r > 14) {
      addTown(Math.round(is.x + 8), Math.round(is.y), NEUTRAL);
      addTown(Math.round(is.x - 8), Math.round(is.y), NEUTRAL);
    } else addTown(is.x, is.y, NEUTRAL);
  }

  // só o mar aberto conta como água; lagos e ilhotas somem
  const sea = flood(0, (n) => tiles[n] === DEEP).seen;
  for (let i = 0; i < tiles.length; i++) if (!sea[i]) tiles[i] = GRASS;
  const main = new Uint8Array(W * H);
  for (const t of towns) if (!main[idx(t.x, t.y)]) for (const n of flood(idx(t.x, t.y), (n) => tiles[n] !== DEEP).list) main[n] = 1;
  for (let i = 0; i < tiles.length; i++) if (tiles[i] !== DEEP && !main[i]) tiles[i] = DEEP;

  // distância até a água -> praia; distância até a terra -> água rasa
  const near = (x, y, r, test) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r + 1 && inside(x + dx, y + dy) && test(tiles[idx(x + dx, y + dy)])) return true;
    }
    return false;
  };
  const isWater = (t) => t === DEEP || t === SHALLOW;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    if (tiles[i] === GRASS && near(x, y, noise(x / 5, y / 5, seed + 7) > 0.45 ? 2 : 1, isWater)) tiles[i] = SAND;
    else if (tiles[i] === DEEP && near(x, y, 2, (t) => !isWater(t))) tiles[i] = SHALLOW;
  }

  const clear = (x, y) => towns.every((t) => Math.abs(t.x - x) > 7 || Math.abs(t.y - y) > 7);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    if (tiles[i] !== GRASS || !clear(x, y)) continue;
    if (noise(x / 4, y / 4, seed + 20) > 0.7) tiles[i] = ROCK;
    else if (noise(x / 5, y / 5, seed + 30) > 0.52 && hash2(x, y, seed) > 0.2) tiles[i] = FOREST;
  }

  for (const t of towns) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) blocked[idx(t.x + dx, t.y + dy)] = 1;
    t.plots = PLOTS.map(([dx, dy]) => [t.x + dx, t.y + dy])
      .filter(([x, y]) => [0, 1].every((a) => [0, 1].every((b) => tiles[idx(x + a, y + b)] === GRASS)));
    for (const [x, y] of t.plots) for (const a of [0, 1]) for (const b of [0, 1]) blocked[idx(x + a, y + b)] = 1;
  }
  for (const is of islands) is.site = placeSite(is, tiles, blocked);
  for (const t of towns) t.pads = placePads(t, towns, tiles, blocked, flood(idx(t.x, t.y + 2), (n) => !blocked[n] && tiles[n] !== ROCK && !isWater(tiles[n])).seen, seed);
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === ROCK || isWater(tiles[i])) blocked[i] = 1;

  // region: 0 = mar, 1..n = ilha, -1 = intransitável
  const region = new Int8Array(W * H).fill(-1);
  for (let i = 0; i < tiles.length; i++) if (isWater(tiles[i])) region[i] = 0;
  let nextRegion = 1;
  for (const t of towns) {
    const gate = idx(t.x, t.y + 2);
    if (region[gate] < 0) {
      for (const n of flood(gate, (n) => !blocked[n]).list) region[n] = nextRegion;
      nextRegion++;
    }
    t.region = region[gate];
  }
  // ilhas natais têm riqueza igual e um recurso cada; a maior ilha livre é a mais rica
  const kinds = Object.keys(RESOURCES);
  for (let i = 3; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  const isles = [];
  islands.forEach((is, i) => {
    const home = is.owner !== NEUTRAL;
    const region = towns.find((t) => Math.hypot(t.x - is.x, t.y - is.y) < 14).region;
    isles[region] = { region, home: is.owner, kind: home ? kinds[i] : kinds[(rng() * 4) | 0], rich: is.rich, site: is.site };
  });
  // bolsões cercados viram pedra para ninguém ficar preso
  for (let i = 0; i < tiles.length; i++) if (region[i] < 0 && !blocked[i]) { tiles[i] = ROCK; blocked[i] = 1; }

  // pares terra/água onde navios atracam
  const coast = Array.from({ length: nextRegion }, () => []);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const r = region[idx(x, y)];
    if (r <= 0) continue;
    for (const [dx, dy] of N4) {
      if (region[idx(x + dx, y + dy)] === 0) coast[r].push({ lx: x, ly: y, wx: x + dx, wy: y + dy });
    }
  }
  // walk e root mudam quando o mar congela (src/ice.js): walk é a região de cada tile para quem anda, e root leva
  // cada ilha ao número do grupo ligado a ela pelo gelo. era conta as mudanças, para refazer caminhos guardados
  const map = { seed, islands, tiles, blocked, region, walk: region.slice(), root: coast.map((_, r) => r), era: 0, coast, towns, isles };
  for (const t of towns) t.dock = nearestCoast(map, t.region, t.x, t.y);
  return map;
}

// Canteiro 3x2 do recurso, o mais central possível, com folga em volta para ninguém ficar preso.
// Ilha apertada aceita praia na folga e, em último caso, no próprio canteiro.
function placeSite(is, tiles, blocked) {
  for (const [ground, margin] of [[GRASS, GRASS], [GRASS, SAND], [SAND, SAND]]) {
    let best = null, bd = is.r - 2; // além disso já pode ser a ilha vizinha
    for (let y = is.y - 14; y <= is.y + 14; y++) for (let x = is.x - 17; x <= is.x + 17; x++) {
      const d = Math.hypot(x + 1 - is.x, y + 0.5 - is.y);
      if (d >= bd) continue;
      let ok = true;
      for (let b = -1; b <= 2 && ok; b++) for (let a = -1; a <= 3 && ok; a++) {
        const n = idx(x + a, y + b), core = a >= 0 && a < 3 && b >= 0 && b < 2;
        ok = inside(x + a, y + b) && !blocked[n] && tiles[n] >= (core ? ground : margin);
      }
      if (ok) { best = { x, y }; bd = d; }
    }
    if (!best) continue;
    for (let b = -1; b <= 2; b++) for (let a = -1; a <= 3; a++) {
      const n = idx(best.x + a, best.y + b), core = a >= 0 && a < 3 && b >= 0 && b < 2;
      if (core || tiles[n] > GRASS) tiles[n] = GRASS;
      if (core) blocked[n] = 1;
    }
    return best;
  }
  throw new Cramped('ilha sem espaço para o recurso');
}

// Dois lugares 2x2 para torres, em lados diferentes da cidade; mato e pedra em volta são limpos.
// reach: tiles aonde se chega a pé saindo da cidade
function placePads(t, towns, tiles, blocked, reach, seed) {
  const around = (x, y, test) => [-1, 0, 1, 2].every((b) => [-1, 0, 1, 2].every((a) => inside(x + a, y + b) && test(idx(x + a, y + b), a >= 0 && a < 2 && b >= 0 && b < 2)));
  const list = [];
  for (let y = t.y - 11; y <= t.y + 10; y++) for (let x = t.x - 11; x <= t.x + 10; x++) {
    const far = (o) => Math.hypot(x + 0.5 - o.x, y + 0.5 - o.y), d = far(t);
    if (d < 6 || d > 10 || towns.some((o) => o !== t && far(o) < Math.max(6, d - 1))) continue;
    if (!around(x, y, (n, core) => !blocked[n] && tiles[n] >= (core ? GRASS : SAND)) || around(x, y, (n) => !reach[n])) continue;
    list.push({ x, y, cost: hash2(x, y, seed + 40) + (d < 7 || d > 9 ? 1 : 0) });
  }
  list.sort((a, b) => a.cost - b.cost);
  const [one] = list, away = (p) => Math.hypot(p.x - one?.x, p.y - one?.y);
  const two = list.find((p) => away(p) > 11) ?? list.reduce((a, b) => (away(b) > away(a) ? b : a), one);
  if (!one || away(two) < 3) throw new Cramped('cidade sem espaço para torres');
  return [one, two].map(({ x, y }) => {
    around(x, y, (n, core) => { if (tiles[n] > GRASS) tiles[n] = GRASS; if (core) blocked[n] = 1; return true; });
    return [x, y];
  });
}

// dá para ir a pé de uma ilha à outra
export const joined = (map, a, b) => map.root[a] === map.root[b];
// mar congelado no tile i
export const iced = (map, i) => map.region[i] === 0 && map.walk[i] > 0;
// praias da ilha que ainda dão para a água
export const shores = (map, region) => (map.coast[region] ?? []).filter((c) => !iced(map, idx(c.wx, c.wy)));

export function nearestCoast(map, region, x, y) {
  let best = null, bd = Infinity;
  for (const c of map.coast[region] ?? []) {
    const d = (c.lx - x) ** 2 + (c.ly - y) ** 2;
    if (d < bd && !iced(map, idx(c.wx, c.wy))) { bd = d; best = c; }
  }
  return best;
}
