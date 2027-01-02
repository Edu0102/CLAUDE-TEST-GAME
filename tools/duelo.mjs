// Batalhas em campo aberto com a mesma prata: node tools/duelo.mjs [lutas por par]. AJUSTE='{"dane":{"cost":85}}' testa outros números; SO=Esc+Din mostra uma linha só
import { UNITS, CLANS, GRASS, W, H } from '../src/config.js';
import { idx } from '../src/map.js';
import { createWorld, spawn, orderMove, tick } from '../src/sim.js';

const SILVER = 600, N = Number(process.argv[2] ?? 12), ONLY = process.env.SO;
for (const [k, v] of Object.entries(JSON.parse(process.env.AJUSTE ?? '{}'))) Object.assign(UNITS[k], v);
// fração da prata em cada tropa
const MIXES = {
  'Esc+Din': { shield: 0.3, dane: 0.7 },
  'Gue+Lan': { axe: 0.5, spear: 0.5 }, 'Gue+Lan+Arq': { axe: 0.34, spear: 0.33, bow: 0.33 },
  'Esc+Arq': { shield: 0.4, bow: 0.6 }, 'Arq+Gue': { bow: 0.5, axe: 0.5 }, 'Arq+Lan': { bow: 0.5, spear: 0.5 },
  'Esc+Gue': { shield: 0.3, axe: 0.7 }, 'Esc+Lan': { shield: 0.3, spear: 0.7 }, 'Din+Arq': { dane: 0.5, bow: 0.5 },
  'Esc+Ska': { shield: 0.4, skadi: 0.6 }, Skadi: { skadi: 1 },
  Dinamarquês: { dane: 1 }, Escudo: { shield: 1 }, Arqueiro: { bow: 1 }, Guerreiro: { axe: 1 }, Lanceiro: { spear: 1 },
};
const worth = (us) => us.reduce((s, u) => s + UNITS[u.type].cost * Math.max(0, u.hp) / u.maxHp, 0);

// campo de grama livre, longe das cidades
function meadow(w) {
  for (let y = 8; y < H - 8; y++) for (let x = 12; x < W - 12; x++) {
    if (w.towns.some((t) => Math.hypot(t.x - x, t.y - y) < 17)) continue;
    let ok = true;
    for (let j = -5; j <= 5 && ok; j++) for (let i = -9; i <= 9 && ok; i++) ok = w.map.tiles[idx(x + i, y + j)] === GRASS;
    if (ok) return [x, y];
  }
}
function field(seed) {
  const w = createWorld(seed);
  // sem campo natural bastante grande: abre um na ilha da primeira cidade
  let at = meadow(w);
  if (!at) {
    const t = w.towns[0];
    at = [W / 2, H / 2];
    for (let j = -10; j <= 10; j++) for (let i = -16; i <= 16; i++) { const k = idx(at[0] + i, at[1] + j); w.map.tiles[k] = GRASS; w.map.region[k] = w.map.walk[k] = t.region; }
  }
  w.towns = []; w.towers = []; w.units = []; w.folk = [];
  for (const c of w.clans) c.style = null;
  for (const r of w.rel.flat()) if (r) r.state = 'war';
  return [w, at];
}

// diferença do que sobrou, em fração da prata; positivo é vantagem de a
function duel(a, b, seed) {
  const [w, [x, y]] = field(seed), flip = seed % 2 ? -1 : 1, sides = [];
  [a, b].forEach((mix, o) => {
    const side = (o ? 1 : -1) * flip, men = [];
    for (const [type, share] of Object.entries(mix)) {
      // o troco vira uma tropa ou nenhuma, na sorte, para o arredondamento não favorecer ninguém
      const n = (SILVER * share) / UNITS[type].cost, many = Math.floor(n) + (w.rng() < n % 1 ? 1 : 0);
      for (let i = 0; i < many; i++) men.push(spawn(w, type, o, x + side * (5 + w.rng() * 3), y + (w.rng() - 0.5) * 7));
    }
    sides.push(men);
  });
  sides.forEach((men, o) => orderMove(w, men, x + (o ? -1 : 1) * flip * 4, y, { attack: true }));
  for (let i = 0; i < 20 * 120 && sides.every((m) => m.some((u) => u.hp > 0)); i++) { tick(w); w.events.length = 0; }
  if (sides.flat().every((u) => u.hp === u.maxHp)) throw new Error(`ninguém se feriu na luta ${seed}: o campo do duelo não combina mais com o jogo`);
  return (worth(sides[0]) - worth(sides[1])) / SILVER;
}

const names = Object.keys(MIXES), pct = (v) => `${Math.round(v * 100)}`.padStart(5), table = {};
for (const a of names) for (const b of names) {
  if (a === b || (ONLY && a !== ONLY)) continue;
  table[a] ??= {};
  if (table[b]?.[a] !== undefined) { table[a][b] = -table[b][a]; continue; }
  let s = 0;
  for (let i = 1; i <= N; i++) s += duel(MIXES[a], MIXES[b], i);
  table[a][b] = s / N;
}
console.log('vantagem da linha sobre a coluna, em % da prata');
console.log(''.padEnd(12), names.map((n) => n.slice(0, 5).padStart(5)).join(''), ' média  pior');
for (const a of names) {
  if (!table[a]) continue;
  const v = names.filter((b) => b !== a).map((b) => table[a][b]);
  console.log(a.padEnd(12), names.map((b) => (a === b ? '    -' : pct(table[a][b]))).join(''), pct(v.reduce((s, x) => s + x) / v.length), pct(Math.min(...v)));
}
