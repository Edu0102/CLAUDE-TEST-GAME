import { W, H, DEEP, SHALLOW, SAND, GRASS, FOREST, ROCK, NEUTRAL, RESOURCES } from './config.js';
import { RARE } from './especiais.js';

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

// ---------- formato das ilhas ----------
// Medidas em raios da ilha, antes de girar. lobes: círculos [x, y, raio] que somam a terra; cut: enseada
// de mar [x0, y0, x1, y1, meia largura]; spine: caminho entre as cidades, sempre de terra e sem pedra;
// towns e sites: onde ficam as cidades e os recursos, estes longe delas
const arc = (...angles) => angles.map((g) => (g * Math.PI) / 180).map((g) => [0.84 * Math.cos(g), 0.84 * Math.sin(g)]);
const bow = arc(200, 155, 110, 70, 25, -20);
export const SHAPES = {
  redonda: { lobes: [[0, 0, 1]], spine: [[-0.48, 0], [0.48, 0]], towns: [[-0.48, 0], [0.48, 0]], sites: [[0, 0.7]] },
  comprida: { lobes: [-0.82, -0.28, 0.28, 0.82].map((x) => [x, 0, 0.64]), spine: [[-0.82, 0], [0.82, 0]], towns: [[-0.82, 0], [0.82, 0]], sites: [[0, 0.3]] },
  cintura: { lobes: [[-0.88, 0, 0.72], [0.88, 0, 0.72], [-0.2, 0, 0.24], [0.2, 0, 0.24]], spine: [[-0.88, 0], [0.88, 0]], towns: [[-0.94, 0], [0.94, 0]], sites: [[-0.6, 0.45]] },
  ferradura: { lobes: bow.map(([x, y]) => [x, y, 0.52]), spine: bow, towns: [[-0.82, 0.05], [0.82, 0.05]], sites: [[0, 0.84]] },
  fiorde: { lobes: [[-0.3, 0, 0.95], [0.3, 0, 0.95]], cut: [0, -2, 0, 0.3, 0.17], spine: [[-0.66, 0], [-0.25, 0.62], [0.25, 0.62], [0.66, 0]], towns: [[-0.72, 0], [0.72, 0]], sites: [[0, 0.85]] },
  // sem cidade: só o recurso, de quem acampar nela
  ilhota: { lobes: [[-0.22, 0, 0.86], [0.22, 0, 0.86]], spine: [[-0.2, 0], [0.2, 0]], towns: [], sites: [[0, -0.15]] },
  grande: { lobes: [[0, -0.71, 0.9], [-0.84, 0.52, 0.9], [0.84, 0.52, 0.9], [0, 0.13, 0.65]], spine: [[0, -0.9], [0, 0.13], [-0.97, 0.58], [0, 0.13], [0.97, 0.58]], towns: [[0, -0.9], [-0.97, 0.58], [0.97, 0.58]], sites: [[0, 0.85], [0.8, -0.35]] },
};
const COMMON = Object.keys(SHAPES).filter((k) => k !== 'grande' && k !== 'ilhota'), SINGLE = ['redonda', 'comprida', 'fiorde']; // os que cabem em ilha de uma cidade
const BEND = 5.5; // quanto o ruído entorta a ilha especial, em tiles de ponta a ponta
const SPINE = 3.2; // meia largura da passagem, em tiles
const far = (x, y) => Math.sqrt(x * x + y * y); // bem mais rápido que Math.hypot, e aqui são milhões
const turn = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const onMap = (is, p) => { const [x, y] = turn(p, is.a); return [is.x + x * is.r, is.y + y * is.r]; };
// distância de um ponto a um trecho reto
function toLine(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return far(x - ax - t * dx, y - ay - t * dy);
}

// Ilha especial em tiles, a partir do centro do desenho: as partes de terra, cada uma com seus tiles, cidades, recursos
// e os círculos que a cobrem, para medir a distância até as outras ilhas
const traced = new Map();
function trace(id) {
  if (traced.has(id)) return traced.get(id);
  const { art, towns, sites, marks = [] } = RARE[id], ox = Math.max(...art.map((r) => r.length)) >> 1, oy = art.length >> 1;
  const land = new Map(art.flatMap((row, y) => [...row].flatMap((c, x) => (c === '.' ? [] : [[`${x - ox},${y - oy}`, { x: x - ox, y: y - oy, c }]])))), at = ([x, y]) => [x - ox, y - oy];
  const parts = [];
  for (const left = new Map(land); left.size;) {
    const cells = [left.values().next().value], has = ([x, y]) => cells.some((c) => c.x === x && c.y === y);
    left.delete(`${cells[0].x},${cells[0].y}`);
    for (const { x, y } of cells) for (const [dx, dy] of N4) { const k = `${x + dx},${y + dy}`; if (left.has(k)) { cells.push(left.get(k)); left.delete(k); } }
    if (!towns.map(at).some(has)) continue; // ilhotinha do contorno real
    const shore = cells.flatMap(({ x, y }) => N4.map(([dx, dy]) => [x + dx, y + dy]).filter((p) => !land.has(p.join())));
    const room = cells.map((c) => ({ ...c, r: Math.min(...shore.map(([x, y]) => far(x - c.x, y - c.y))) })).sort((a, b) => b.r - a.r), lobes = [];
    for (const { x, y, r } of room) if (!lobes.some(([a, b, q]) => far(a - x, b - y) < q + 1)) lobes.push([x, y, r]);
    parts.push({ cells, lobes, towns: towns.map(at).filter(has), sites: sites.map(at).filter(has), spine: [[0, 0]], calm: [...towns, ...sites].map(at), marks: marks.map(at) });
  }
  const shape = { parts, lobes: parts.flatMap((p) => p.lobes) };
  traced.set(id, shape);
  return shape;
}

// O desenho fica inteiro só no dicionário. No mapa, um ruído entorta costas, matas e pedras juntas, diferente a cada semente:
// tudo ondula sem rasgar, e menos nas marcas de cada uma, como olhos e boca, que ficam limpas (k). Cidades e recursos não saem do lugar.
function weathered({ cells, calm, marks }, ox, oy, seed) {
  const drawn = new Map(cells.map((c) => [`${c.x},${c.y}`, c.c])), out = [], xs = cells.map((c) => c.x), ys = cells.map((c) => c.y);
  for (let y = Math.min(...ys) - 4; y <= Math.max(...ys) + 4; y++) for (let x = Math.min(...xs) - 4; x <= Math.max(...xs) + 4; x++) {
    const X = x + ox, Y = y + oy, from = (list, free) => Math.max(0, Math.min(1, (Math.min(...list.map(([a, b]) => far(a - x, b - y))) - free) / 5)), mark = from(marks, 4);
    const k = Math.min(from(calm, 6), 0.35 + 0.65 * mark);
    const push = (s) => k * ((noise(X / 7, Y / 7, seed + s) - 0.5) * BEND + (noise(X / 2.5, Y / 2.5, seed + s + 1) - 0.5) * 2.4);
    const c = drawn.get(`${Math.round(x + push(50))},${Math.round(y + push(52))}`);
    if (c && inside(X, Y)) out.push({ x: X, y: Y, c: c === 't' ? (noise(X / 3, Y / 3, seed + 54) > 0.66 ? 'g' : c) : mark < 0.4 && '#g'.includes(c) ? 'k' : c });
  }
  // a boca da serpente se fechou, ou uma ponta sumiu: melhor outra semente
  if (Math.abs(out.length / cells.length - 1) > 0.15) throw new Cramped('ilha especial deformada demais');
  return out;
}

// a ilha especial do mapa e onde ficam as cidades dela, ou undefined
export function rareOf({ islands }) {
  const is = islands.find((i) => RARE[i.form]);
  return is && { id: is.form, spots: trace(is.form).parts.flatMap((p) => p.towns).map(([x, y]) => [is.x + x, is.y + y]) };
}

// ---------- posição das ilhas ----------
const CHANNEL = 4;
const STALE = 200; // passos sem melhora até recomeçar de outras posições
const FAIR = 10, FAIR_ISLET = 15; // diferença aceita entre os clãs, em tiles, e a aceita até a ilhota mais próxima
const span = (list) => Math.max(...list) - Math.min(...list);
// tiles de mar entre duas ilhas
function between(a, b) {
  let m = Infinity;
  for (const p of a.lobes) for (const q of b.lobes) m = Math.min(m, far(p[0] - q[0], p[1] - q[1]) - p[2] - q[2]);
  return m;
}
const gapsOf = (list) => list.map((a) => list.map((b) => (a === b ? Infinity : between(a, b))));

// Diferenças, em tiles, entre o clã mais bem e o mais mal colocado: até a ilha livre mais
// próxima, até a mais rica, até o rival mais próximo e na média dos rivais. As ilhotas têm a própria conta, em scatter.
export function unfairness(islands, gaps = gapsOf(islands)) {
  const at = islands.map((_, i) => i), homes = at.filter((i) => islands[i].owner !== NEUTRAL), free = at.filter((i) => islands[i].owner === NEUTRAL && islands[i].form !== 'ilhota');
  const best = free.find((i) => islands[i].rich === 3), rivals = homes.map((h) => homes.filter((o) => o !== h).map((o) => gaps[h][o]));
  return [
    span(homes.map((h) => Math.min(...free.map((f) => gaps[h][f])))),
    span(homes.map((h) => gaps[h][best])),
    span(rivals.map((d) => Math.min(...d))),
    span(rivals.map((d) => (d[0] + d[1] + d[2]) / 3)),
  ];
}

// põe os lóbulos no lugar e empurra a ilha para dentro do mapa
function pose(is) {
  const place = () => is.shape.lobes.map(([x, y, r]) => [...onMap(is, [x, y]), r * is.r]);
  const lobes = place(), low = (k) => Math.min(...lobes.map((l) => l[k] - l[2])), high = (k) => Math.max(...lobes.map((l) => l[k] + l[2]));
  const dx = Math.round(Math.max(0, 5 - low(0)) - Math.max(0, high(0) - (W - 6))), dy = Math.round(Math.max(0, 4 - low(1)) - Math.max(0, high(1) - (H - 5)));
  is.x += dx;
  is.y += dy;
  is.lobes = lobes.map(([x, y, r]) => [x + dx, y + dy, r]);
  return is;
}

// 4 ilhas natais com a mesma forma e o mesmo tamanho, de 2 a 5 livres e até duas ilhotas. Parte de posições sorteadas e move
// uma ilha por vez, ficando só com o que melhora, até estarem afastadas e o começo ser justo.
function layout(rng, only, rare) {
  const int = (a, b) => a + ((rng() * (b - a + 1)) | 0), pick = (list) => only ?? list[(rng() * list.length) | 0];
  const make = (form, r, owner, rich, towns) => ({ form, r, owner, rich, towns });
  // a especial é grande: sobra mar para menos ilhas livres, e natais um pouco menores
  const home = int(16, rare ? 17 : 18), form = pick(COMMON), count = rare ? int(1, 3) : int(2, 5);
  const isles = [0, 1, 2, 3].map((o) => make(form, home, o, 1, 2));
  // a especial toma o lugar da mais rica
  isles.push(rare ? make(rare, 1, NEUTRAL, 3, 0) : rng() < 0.4 && !only ? make('grande', int(15, 16), NEUTRAL, 3, 3) : make(pick(COMMON), int(15, 16), NEUTRAL, 3, 2));
  for (let i = 1; i < count; i++) {
    const r = int(10, 15);
    isles.push(r > 14 ? make(pick(COMMON), r, NEUTRAL, 2, 2) : make(only && SINGLE.includes(only) ? only : SINGLE[(rng() * SINGLE.length) | 0], r, NEUTRAL, r < 12 ? 1 : 2, 1));
  }
  const put = (is) => pose({ ...is, shape: SHAPES[is.form] ?? trace(is.form), a: SHAPES[is.form] ? rng() * Math.PI * 2 : 0, x: int(is.r + 5, W - is.r - 6), y: int(is.r + 4, H - is.r - 5) });
  // pior que limit já basta: o aperto entre ilhas é barato de medir, e a justiça, cara
  const cost = (list, gaps, limit = Infinity) => {
    let crowd = 0;
    for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) crowd += Math.max(0, CHANNEL - gaps[i][j]);
    return crowd * 5 > limit ? Infinity : crowd * 5 + unfairness(list, gaps).reduce((s, d) => s + Math.max(0, d - FAIR), 0);
  };
  let tight = 0;
  for (let round = 0; round < 24; round++) {
    // não coube: tira uma ilha livre e tenta de novo
    if (round && round % 4 === 0 && isles.length > (rare ? 5 : 6)) isles.pop();
    let now = isles.map(put), gaps = gapsOf(now), c = cost(now, gaps);
    for (let i = 0, stale = 0; i < 1200 && c > 0 && stale < STALE; i++) {
      // às vezes pula para longe, em geral só dá um passo curto
      const k = (rng() * now.length) | 0, is = now[k];
      const q = rng() > 0.15 ? pose({ ...is, a: is.shape.parts ? 0 : is.a + rng() - 0.5, x: is.x + int(-6, 6), y: is.y + int(-6, 6) }) : put(is);
      const row = now.map((o, j) => (j === k ? Infinity : between(q, o))), next = now.with(k, q);
      const moved = gaps.map((g, j) => { if (j === k) return row; const o = g.slice(); o[k] = row[j]; return o; }), d = cost(next, moved, c);
      stale = d < c ? 0 : stale + 1;
      if (d <= c) { now = next; gaps = moved; c = d; }
    }
    if (c) continue;
    const islets = scatter(now, () => put(make('ilhota', int(7, 8), NEUTRAL, 1, 0)));
    // mar cheio demais em cinco arranjos: fica sem ilhota
    if (islets || ++tight === 5) return [...now, ...(islets ?? [])];
  }
  throw new Cramped('ilhas não couberam');
}

// As ilhotas entram por último, no mar que sobrou: duas, com a mais próxima a distância parecida
// para os quatro clãs. Devolve null se nenhum par de lugares é justo
function scatter(isles, put) {
  const homes = isles.filter((is) => is.owner !== NEUTRAL), list = [];
  for (let i = 0; i < 1500 && list.length < 60; i++) {
    const is = put();
    if (isles.every((o) => between(is, o) >= CHANNEL)) list.push({ is, gaps: homes.map((h) => between(is, h)) });
  }
  const pairs = list.flatMap((a, i) => list.slice(0, i).filter((b) => between(a.is, b.is) >= CHANNEL).map((b) => [a, b]));
  const fair = (set) => span(homes.map((_, h) => Math.min(...set.map((s) => s.gaps[h])))) <= FAIR_ISLET;
  return pairs.find(fair)?.map(({ is }) => is) ?? null;
}

// poucas sementes dão uma ilha sem lugar para tudo: aí vale o mapa de outra, longe, para as vizinhas não se repetirem
// form: todas as ilhas comuns com um formato só, para os testes; rare: a ilha especial do mapa, ver draw em especiais.js
export function makeMap(seed, form, rare) {
  for (;; seed = (seed + 0x9e3779b9) | 0) {
    try { return drawMap(seed, form, rare); } catch (e) { if (!(e instanceof Cramped)) throw e; }
  }
}
class Cramped extends Error {}

function drawMap(seed, form, rare) {
  const rng = makeRng(seed);
  const tiles = new Uint8Array(W * H).fill(DEEP);
  const blocked = new Uint8Array(W * H);
  // cada parte da especial é uma ilha: o yin yang são duas
  const islands = layout(rng, form, rare).flatMap(({ shape: { parts }, ...is }) => (parts
    ? parts.map((p) => ({ ...is, shape: p, towns: p.towns.length, rich: parts.length > 1 ? 2 : is.rich, lobes: p.lobes.map(([x, y, r]) => [is.x + x, is.y + y, r]) }))
    : [{ ...is, shape: SHAPES[is.form] }]));
  const own = new Int8Array(W * H).fill(-1); // de que ilha o tile pode ser; -1 é sempre mar
  const paint = new Map(); // o desenho da especial, por tile
  const wild = !!rare && RARE[rare].group !== 'reais'; // as ilhas reais ficam como no desenho, sem ruído
  const moat = new Uint8Array(W * H), ring = wild ? 3 : 0; // mar em volta da especial, que nenhuma vizinha ocupa
  islands.forEach(({ x, y, shape }, i) => shape.cells && (wild ? weathered(shape, x, y, seed) : shape.cells.map((c) => ({ x: x + c.x, y: y + c.y, c: c.c }))).forEach((c) => {
    const n = idx(c.x, c.y);
    own[n] = i; tiles[n] = GRASS; paint.set(n, c.c);
    for (let b = -ring; b <= ring; b++) for (let a = -ring; a <= ring; a++) if (inside(c.x + a, c.y + b)) moat[idx(c.x + a, c.y + b)] = 1;
  }));

  const spines = islands.map((is) => is.shape.spine.map((p) => onMap(is, p)));
  const along = (i, x, y) => { let m = Infinity; for (let k = 1; k < spines[i].length; k++) m = Math.min(m, toLine(x, y, spines[i][k - 1], spines[i][k])); return m; };
  const cuts = islands.map(({ shape: { cut }, ...is }) => cut && { a: onMap(is, cut), b: onMap(is, cut.slice(2)), half: cut[4] * is.r });
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
    const edge = Math.min(1.06, 0.72 + noise(x / 6, y / 6, seed) * 0.5 + (noise(x / 2.5, y / 2.5, seed + 1) - 0.5) * 0.14);
    // tiles até a margem de cada ilha; negativo é terra. Perto de duas ilhas fica um canal.
    let near = Infinity, next = Infinity, i = -1;
    islands.forEach(({ lobes }, k) => {
      let d = Infinity;
      for (const [a, b, r] of lobes) d = Math.min(d, far(x - a, y - b) - edge * r);
      if (d < near) { next = near; near = d; i = k; } else if (d < next) next = d;
    });
    if (islands[i].shape.cells || moat[idx(x, y)]) continue;
    const cut = cuts[i];
    // o fiorde serpenteia um pouco, sem estreitar
    const sway = (s) => (noise(x / 7, y / 7, seed + s) - 0.5) * 5;
    if (next <= CHANNEL || (cut && toLine(x + sway(3), y + sway(4), cut.a, cut.b) < cut.half)) continue;
    own[idx(x, y)] = i;
    if (near < 0 || along(i, x, y) < SPINE) tiles[idx(x, y)] = GRASS;
  }

  const free = NAMES.slice();
  const takeName = () => free.splice((rng() * free.length) | 0, 1)[0];
  const towns = [], isleOf = []; // isleOf: índice da ilha de cada cidade
  const addTown = (px, py, owner, i) => {
    const x = Math.round(px), y = Math.round(py);
    // garante chão firme em volta da cidade
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
      if (Math.hypot(dx, dy) < 7.6 && inside(x + dx, y + dy) && own[idx(x + dx, y + dy)] === i) tiles[idx(x + dx, y + dy)] = GRASS;
    }
    towns.push({ x, y, owner, name: takeName() });
    isleOf.push(i);
  };
  islands.forEach((is, i) => {
    const spots = is.towns === 1 && is.form !== 'fiorde' && !is.shape.cells ? [[0, 0]] : is.shape.towns.slice(0, is.towns);
    if (is.owner !== NEUTRAL && rng() < 0.5) spots.reverse(); // em que ponta o clã começa
    spots.forEach((p, k) => addTown(...onMap(is, p), k ? NEUTRAL : is.owner, i));
  });

  // só o mar aberto conta como água; lagos e ilhotas somem
  const sea = flood(0, (n) => tiles[n] === DEEP).seen;
  for (let i = 0; i < tiles.length; i++) if (!sea[i]) tiles[i] = GRASS;
  const main = new Uint8Array(W * H);
  const hearts = [...towns, ...islands.filter((is) => !is.towns).map((is) => ({ x: Math.round(is.x), y: Math.round(is.y) }))];
  for (const t of hearts) if (!main[idx(t.x, t.y)]) for (const n of flood(idx(t.x, t.y), (n) => tiles[n] !== DEEP).list) main[n] = 1;
  for (let i = 0; i < tiles.length; i++) if (tiles[i] !== DEEP && !main[i]) tiles[i] = DEEP;

  // distância até a água -> praia; distância até a terra -> água rasa
  const near = (x, y, r, test) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r + 1 && inside(x + dx, y + dy) && test(tiles[idx(x + dx, y + dy)])) return true;
    }
    return false;
  };
  const isWater = (t) => t === DEEP || t === SHALLOW;
  const clear = (x, y, r = 7) => towns.every((t) => Math.abs(t.x - x) > r || Math.abs(t.y - y) > r);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    if (tiles[i] === GRASS && near(x, y, noise(x / 5, y / 5, seed + 7) > (!paint.has(i) ? 0.45 : wild && clear(x, y) ? 0.6 : 1) ? 2 : 1, isWater)) tiles[i] = SAND;
    else if (tiles[i] === DEEP && near(x, y, 2, (t) => !isWater(t))) tiles[i] = SHALLOW;
  }

  const LOOK = { g: GRASS, k: GRASS, s: SAND, t: FOREST, r: ROCK };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    if (tiles[i] !== GRASS) continue;
    const grove = wild && paint.get(i) === 'g' && clear(x, y) && noise(x / 4, y / 4, seed + 31) > 0.7, look = grove ? FOREST : LOOK[paint.get(i)];
    if (look) { if (look < FOREST || clear(x, y, 6)) tiles[i] = look; continue; }
    if (!clear(x, y)) continue;
    if (noise(x / 4, y / 4, seed + 20) > 0.7) { if (own[i] < 0 || (paint.has(i) ? !near(x, y, 5, isWater) : islands[own[i]].towns && along(own[i], x, y) >= SPINE)) tiles[i] = ROCK; }
    else if (noise(x / 5, y / 5, seed + 30) > 0.52 && hash2(x, y, seed) > 0.2) tiles[i] = FOREST;
  }

  for (const t of towns) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) blocked[idx(t.x + dx, t.y + dy)] = 1;
    t.plots = PLOTS.map(([dx, dy]) => [t.x + dx, t.y + dy])
      .filter(([x, y]) => [0, 1].every((a) => [0, 1].every((b) => tiles[idx(x + a, y + b)] === GRASS)));
    if (t.plots.length < 5) throw new Cramped('cidade sem espaço para casas');
    for (const [x, y] of t.plots) for (const a of [0, 1]) for (const b of [0, 1]) blocked[idx(x + a, y + b)] = 1;
  }
  const sites = islands.map((is, i) => is.shape.sites.map((p) => placeSite(onMap(is, p).map(Math.round), (n, x, y) => own[n] === i && (paint.has(n) || along(i, x, y) > 1.5), tiles, blocked)));
  for (const t of towns) t.pads = placePads(t, towns, tiles, blocked, flood(idx(t.x, t.y + 2), (n) => !blocked[n] && tiles[n] !== ROCK && !isWater(tiles[n])).seen, seed);
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === ROCK || isWater(tiles[i])) blocked[i] = 1;

  // region: 0 = mar, 1..n = ilha, -1 = intransitável
  const region = new Int8Array(W * H).fill(-1);
  for (let i = 0; i < tiles.length; i++) if (isWater(tiles[i])) region[i] = 0;
  let nextRegion = 1;
  const claim = (gate) => {
    if (region[gate] < 0) {
      for (const n of flood(gate, (n) => !blocked[n]).list) region[n] = nextRegion;
      nextRegion++;
    }
    return region[gate];
  };
  for (const t of towns) t.region = claim(idx(t.x, t.y + 2));
  // ilhas natais têm riqueza igual e um recurso cada; a maior ilha livre é a mais rica
  const kinds = Object.keys(RESOURCES);
  for (let i = 3; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  const isles = [];
  islands.forEach((is, i) => {
    const home = is.owner !== NEUTRAL, [site, second] = sites[i];
    const region = is.towns ? towns[isleOf.indexOf(i)].region : claim(idx(site.x, site.y + 2)), kind = RARE[is.form]?.kind ?? (home ? kinds[i] : kinds[(rng() * 4) | 0]);
    isles[region] = { region, home: is.owner, kind, rich: is.rich, site, more: [] };
    if (second) isles[region].more.push({ kind: kinds[(kinds.indexOf(kind) + 1 + ((rng() * 3) | 0)) % 4], rich: 2, site: second });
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
  const map = { seed, islands: islands.map(({ x, y, r, owner, rich, form, lobes }) => ({ x, y, r, owner, rich, form, lobes })), tiles, blocked, region, walk: region.slice(), root: coast.map((_, r) => r), era: 0, coast, towns, isles };
  for (const t of towns) t.dock = nearestCoast(map, t.region, t.x, t.y);
  return map;
}

// recursos de uma ilha: o principal e, na grande, mais um. Partidas salvas antes das ilhas grandes não têm `more`
export const deposits = (isle) => [isle, ...(isle.more ?? [])];

// Canteiro 3x2 do recurso, o mais perto possível do lugar pedido, com folga em volta para ninguém ficar preso.
// Ilha apertada aceita praia na folga e, em último caso, no próprio canteiro.
function placeSite([cx, cy], mine, tiles, blocked) {
  for (const [ground, margin] of [[GRASS, GRASS], [GRASS, SAND], [SAND, SAND]]) {
    let best = null, bd = 16;
    for (let y = cy - 16; y <= cy + 16; y++) for (let x = cx - 16; x <= cx + 16; x++) {
      const d = Math.hypot(x + 1 - cx, y + 0.5 - cy);
      if (d >= bd) continue;
      let ok = true;
      for (let b = -1; b <= 2 && ok; b++) for (let a = -1; a <= 3 && ok; a++) {
        const n = idx(x + a, y + b), core = a >= 0 && a < 3 && b >= 0 && b < 2;
        ok = inside(x + a, y + b) && !blocked[n] && tiles[n] >= (core ? ground : margin) && mine(n, x + a, y + b);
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
