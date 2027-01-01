import { TILE, W, H, SAND, GRASS, FOREST, ROCK, clanOf } from './config.js';
import { hash2, noise, idx, inside } from './map.js';
import { RARE } from './especiais.js';
import { flowField, nextStep } from './path.js';

// ---------------------------------------------------------------- paleta (rampas do escuro ao claro)
const INK = '#1d1b2c';
const WOOD = ['#33232b', '#50352f', '#75503a', '#9a7046', '#c39a5f'];
const THATCH = ['#5e4229', '#87602e', '#b0833a', '#d0a64f', '#ecd083'];
const STONE = ['#363c4d', '#525c6d', '#737f8b', '#9aa5a9', '#c6cdc8'];
const SLATE = ['#25303f', '#33445a', '#466073', '#5f7f8b', '#8aa7aa'];
const SNOW = ['#7d9ab5', '#a5c0d2', '#cddde4', '#e6eff0', '#f8fbf7'];
const PINE = ['#142b2f', '#1c3f3c', '#295446', '#3f6f4f', '#64905a'];
const LEAF = ['#33513f', '#46694a', '#54784c', '#668a50', '#8aa75c'];
const EARTH = ['#5a4336', '#765a43', '#90704f', '#a98860', '#c5a679'];
const SCREE = ['#46504e', '#5f6b66', '#727d72', '#89917f', '#a9ad97'];
const BEACH = ['#8f7355', '#b3946a', '#d0b585', '#e2cb9c', '#f0e0b8'];
const CREAM = ['#8f8470', '#b8ab8e', '#dccfae', '#efe5c8', '#fbf6e2'];
const STEEL = ['#4a5567', '#6f7d8e', '#9caab3', '#cbd5d6', '#f2f6f2'];
const GOLD = ['#7d4f22', '#b0762a', '#dca23a', '#f3c95c', '#fdeb9e'];
const FIRE = ['#9c2f2b', '#d4552f', '#f08a35', '#ffc24d', '#fff0a8'];
const SEA = ['#132742', '#183553', '#1f4765', '#2a6078', '#3f808b', '#66a5a1'];
const FOAM = '#d9ece4';
const SKIN = ['#8a5148', '#c38467', '#ebb891'];
const BEARD = { axe: ['#8c4526', '#c96d33', '#e8974a'], spear: ['#9a7036', '#d6a94d', '#f0d482'], bow: ['#432e2c', '#694434', '#8d6042'], dane: ['#6b6258', '#a39a8c', '#d3cbbb'], shield: ['#3a2a2a', '#5c3d33', '#7d5642'], skadi: ['#7a2f1c', '#b04a26', '#d9733a'], jarl: ['#4d2a24', '#7a4430', '#a5663f'] };

const memoAll = new Map();
export const clearSprites = () => memoAll.clear(); // as cores dos clãs mudaram
const memo = (key, make) => {
  let s = memoAll.get(key);
  if (!s) memoAll.set(key, (s = make()));
  return s;
};
// inverno: dentro de winter(true, ...), construções, lotes, árvores e cais saem cobertos de neve, guardados à parte
let cold = false;
export function winter(on, draw) {
  cold = on;
  try { return draw(); } finally { cold = false; }
}
const frosty = (key, make) => memo(cold ? key + ' neve' : key, make);
const colors = new Map();
function rgba(c) {
  let v = colors.get(c);
  if (v === undefined) {
    const n = parseInt(c.slice(1), 16);
    v = (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
    colors.set(c, v);
  }
  return v;
}
function mix(a, b, t) {
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((p >> s) & 255) * (1 - t) + ((q >> s) & 255) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}
const clanRamp = (o) => memo('clan' + o, () => {
  const { color, dark } = clanOf(o);
  return [mix(dark, INK, 0.45), dark, color, mix(color, '#ffe9c0', 0.3), mix(color, '#fff6dc', 0.6)];
});
const SHADOW = 0x55281a14;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const newCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// ---------------------------------------------------------------- tela de pixels
class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint32Array(w * h); }
  // c: cor '#rrggbb', inteiro ABGR ou função (x, y) => cor; null não pinta
  set(x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    if (typeof c === 'function') c = c(x, y);
    if (c != null) this.d[y * this.w + x] = typeof c === 'string' ? rgba(c) : c;
  }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  line(x0, y0, x1, y1, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
  ell(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, c);
    }
  }
  poly(pts, c) {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.ceil(Math.min(...ys)); y <= Math.max(...ys); y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= y) !== (y1 <= y)) xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x <= Math.round(xs[i + 1]); x++) this.set(x, y, c);
    }
  }
  art(x, y, rows, key) {
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (key[r[i]]) this.set(x + i, y + j, key[r[i]]); });
  }
  outline(c = INK) {
    const src = this.d.slice(), v = rgba(c), { w, h } = this;
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[y * w + x] !== 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!src[y * w + x] && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) this.d[y * w + x] = v;
    }
  }
  // pinta só onde está vazio: sombra no chão por trás do desenho pronto
  under(draw) {
    const top = this.d;
    this.d = new Uint32Array(top.length);
    draw();
    for (let i = 0; i < top.length; i++) if (top[i]) this.d[i] = top[i];
  }
  blit(o, x, y) { for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) { const v = o.get(i, j); if (v) this.set(x + i, y + j, v); } }
  // desenha com contorno próprio, para destacar sobre algo já pintado
  stamp(draw, c) { const t = new Pix(this.w, this.h); draw(t); t.outline(c); this.blit(t, 0, 0); }
  // como stamp, mas só contorna o que cobre: por fora, o traço vem do outline() e não dobra
  over(draw, c) { const t = new Pix(this.w, this.h); draw(t); const own = t.d.slice(); t.outline(c); t.d.forEach((v, i) => { if (own[i] || (v && this.d[i])) this.d[i] = v; }); }
  flip() { for (let y = 0; y < this.h; y++) this.d.subarray(y * this.w, (y + 1) * this.w).reverse(); }
  sprite(ax, ay) {
    const canvas = newCanvas(this.w, this.h);
    const img = new ImageData(new Uint8ClampedArray(this.d.buffer), this.w, this.h);
    canvas.getContext('2d').putImageData(img, 0, 0);
    return { canvas, ax, ay };
  }
}

// ---------------------------------------------------------------- materiais: (x, y) => índice na rampa
const rnd = (x, y, s = 9) => hash2(x | 0, y | 0, s);
const TEX = {
  flat: () => 2,
  plank: (x, y) => (x % 3 === 0 ? 1 : 2 + (rnd(x / 3, 0) > 0.6 ? 1 : 0) - (rnd(x, y) > 0.93 ? 1 : 0)),
  log: (x, y) => [3, 2, 1][y % 3] - (rnd(x, y / 3) > 0.94 ? 1 : 0),
  daub: (x, y) => (rnd(x, y) > 0.86 ? 1 : rnd(x / 3, y / 2) > 0.72 ? 3 : 2),
  brick: (x, y) => {
    const row = (y / 4) | 0, u = x + (row % 2) * 3;
    if (y % 4 === 3 || u % 6 === 5) return 1;
    return 2 + (rnd(u / 6, row) > 0.62 ? 1 : 0) - (rnd(u / 6, row, 4) > 0.8 ? 1 : 0) + (y % 4 === 0 && rnd(u / 6, row) > 0.8 ? 1 : 0);
  },
  thatch: (x, y) => 2 + (rnd(x, y / 4) > 0.66 ? 1 : 0) - (rnd(x, y / 3, 5) > 0.74 ? 1 : 0) - (y % 6 === 5 && rnd(x, y / 6, 2) > 0.35 ? 1 : 0),
  shingle: (x, y) => {
    const row = (y / 3) | 0, u = x + (row % 2) * 2;
    if (y % 3 === 2) return 1;
    return u % 4 === 3 ? 1 : 2 + (rnd(u / 4, row) > 0.6 ? 1 : 0) - (rnd(u / 4, row, 3) > 0.82 ? 1 : 0);
  },
  stripe: (x) => (((x / 3) | 0) % 2 ? 2 : 4),
};
const mat = (ramp, tex, shift = 0) => (x, y) => ramp[clamp(TEX[tex](x, y) + shift, 0, 4)];

const DRAGON = ['.hh...', 'hhhhh.', 'hehhhh', 'hhd.tt', '.hhd..', '..hh..', '..dh..'];
function dragon(b, x, y, dir, ramp = WOOD) {
  const key = { h: ramp[4], d: ramp[2], e: INK, t: FIRE[1] };
  b.stamp((t) => t.art(x, y, dir > 0 ? DRAGON : DRAGON.map((r) => [...r].reverse().join('')), key));
}

// quadros do vento e do fogo nas construções; o quadro 0 é o desenho parado
export const BEATS = 4;
const gust = (f) => (f * 2 * Math.PI) / BEATS;

function flag(b, x, y, h, ramp, len = 11, tall = 8, f = 0) {
  b.rect(x, y, 1, h, WOOD[3]);
  b.set(x, y - 1, GOLD[3]);
  for (let i = 0; i < len; i++) {
    const wave = Math.round(Math.sin(i * 0.75 - gust(f)) * 0.9);
    const cut = i > len - 4 ? Math.abs(((tall - 1) / 2)) - (len - i) + 1 : -1;
    for (let j = 0; j < tall; j++) {
      if (cut > 0 && Math.abs(j - (tall - 1) / 2) < cut) continue;
      b.set(x + 1 + i, y + 1 + j + wave, ramp[j === 0 ? 3 : i % 5 === 3 ? 1 : j === tall - 1 ? 1 : 2]);
    }
  }
  b.rect(x + 4, y + 4 + Math.round(Math.sin(3.4 - gust(f)) * 0.9), 2, 2, CREAM[3]);
}

function bannerCloth(b, x, y, w, h, ramp, f = 0) {
  const sway = (j) => (f && j > h / 3 ? Math.round(Math.sin(gust(f) - j * 0.35) * 0.8) : 0); // só a barra balança
  for (let i = 0; i < w; i++) {
    const len = h - Math.round(Math.abs(i - (w - 1) / 2) * 0.9);
    for (let j = 0; j < len; j++) b.set(x + i + sway(j), y + j, ramp[i === 0 ? 3 : i === w - 1 ? 1 : 2]);
  }
  b.rect(x - 1, y - 1, w + 2, 1, GOLD[2]);
  const m = (w / 2) | 0;
  for (let j = 2; j <= h - 4; j++) b.set(x + m + sway(j), y + j, CREAM[3]);
  if (w > 4) { b.set(x + m - 1 + sway(3), y + 3, CREAM[3]); b.set(x + m + 1 + sway(4), y + 4, CREAM[3]); }
}

function shield(b, cx, cy, r, ramp, alt = CREAM) {
  b.ell(cx, cy, r + 0.35, r + 0.35, WOOD[0]);
  b.ell(cx, cy, r - 0.65, r - 0.65, (x, y) => {
    if (r > 3 && (x === Math.round(cx) || y === Math.round(cy))) return alt[3];
    return ramp[x + y < cx + cy - 1 ? 3 : 2];
  });
  b.set(cx, cy, STEEL[4]);
  if (r > 3) { b.set(cx + 1, cy, STEEL[2]); b.set(cx, cy + 1, STEEL[2]); }
}

// casa de cumeeira horizontal; base = linha do chão
function sideHouse(b, x, base, w, wallH, roofH, wall, roof, opt = {}) {
  const { lift = 2, trim = WOOD } = opt, snow = cold ? 0.62 : opt.snow ?? 0;
  b.rect(x + 2, base - wallH, w - 4, wallH, wall);
  if (opt.foot) b.rect(x + 2, base - 3, w - 4, 3, opt.foot);
  for (const px of [x + 2, x + w - 3]) b.rect(px, base - wallH, 1, wallH, WOOD[1]);
  const eave = base - wallH + 1;
  b.rect(x + 2, eave, w - 4, 2, WOOD[0]);
  for (let i = 0; i < w; i++) {
    const u = i / (w - 1) * 2 - 1;
    const inset = Math.min(6, w >> 2), e = Math.min(i, w - 1 - i);
    const top = eave - (e < inset ? Math.round((roofH + lift) * (0.12 + 0.88 * e / inset)) : roofH + Math.round(lift * u * u));
    const end = i < 1 || i > w - 2;
    const jag = !end && rnd(i, 3, x) > 0.55 ? 1 : 0;
    for (let y = top; y <= eave + jag; y++) {
      const v = (y - top) / (eave - top);
      let c = end ? trim[i < 2 ? 4 : 2] : roof(i + 40, y - top, v);
      if (!end && y - top < (e < inset ? 3 : 2)) c = trim[y === top ? 4 : u > 0 ? 1 : 2];
      if (y >= eave) c = trim[end ? 1 : 0];
      if (snow && !end && v < snow * (0.7 + rnd(i / 2, 1, x) * 0.6)) c = SNOW[y - top < 3 ? 4 : rnd(i, y) > 0.7 ? 2 : 3];
      b.set(x + i, y, c);
    }
  }
}

// salão com a empena de frente; depth = quanto o telhado recua para cima
function gableHouse(b, cx, base, hw, wallH, roofH, depth, wall, roof, opt = {}) {
  const { trim = WOOD } = opt, snow = cold ? 0.72 : opt.snow ?? 0;
  const apex = base - wallH - roofH;
  const slope = (d) => Math.round(roofH * Math.pow(d / hw, 0.88));
  b.rect(cx - hw + 2, base - wallH, hw * 2 - 3, wallH, wall);
  if (opt.foot) b.rect(cx - hw + 2, base - 3, hw * 2 - 3, 3, opt.foot);
  for (let dx = -hw; dx <= hw; dx++) {
    const d = Math.abs(dx), yf = apex + slope(d);
    for (let y = yf; y < base - wallH; y++) b.set(cx + dx, y, y - yf < 5 ? WOOD[0] : wall);
    for (let y = yf - depth; y < yf; y++) {
      const t = roof(y - yf + 90, d + 30, dx);
      let c = t[clamp(t.i + (dx < 0 ? 1 : dx > 0 ? -1 : 2), 0, 4)];
      if (d < 1) c = trim[4];
      if (d === hw) c = trim[dx < 0 ? 2 : 0];
      if (snow && d > 0 && d < hw * snow * (0.6 + rnd(y / 2, dx > 0 ? 1 : 2, cx) * 0.7)) c = SNOW[dx < 0 ? 4 : 2];
      b.set(cx + dx, y, c);
    }
    b.rect(cx + dx, yf, 1, 2, trim[dx <= 0 ? 4 : 3]);
    b.set(cx + dx, yf + 2, trim[1]);
  }
}
// o telhado de empena precisa da rampa e do índice separados, para clarear um lado
const roofOf = (ramp, tex) => (x, y) => { const t = [...ramp]; t.i = TEX[tex](x, y); return t; };

function door(b, x, base, w, h, light) {
  b.rect(x - 1, base - h - 1, w + 2, h + 1, WOOD[1]);
  b.rect(x, base - h, w, h, light ? FIRE[2] : INK);
  if (light) { b.rect(x, base - h, w, 2, FIRE[0]); b.rect(x, base - h, 1, h, FIRE[1]); b.rect(x + w - 1, base - h, 1, h, FIRE[1]); b.rect(x + (w >> 1) - 1, base - (h >> 1), 2, h >> 1, FIRE[3]); }
}
const windowLit = (b, x, y) => { b.rect(x - 1, y - 1, 4, 4, WOOD[0]); b.rect(x, y, 2, 2, FIRE[3]); b.set(x + 1, y + 1, FIRE[2]); };

function palisade(b, x0, x1, base, h) {
  for (let x = x0; x <= x1; x += 3) {
    const k = rnd(x, 1, 7) > 0.6 ? 1 : 0;
    b.rect(x, base - h - k + 1, 2, h + k, WOOD[3]);
    b.rect(x + 1, base - h - k + 1, 1, h + k, WOOD[2]);
    b.set(x, base - h - k, WOOD[4]);
    b.rect(x + 2, base - h + 2, 1, h - 1, WOOD[0]);
  }
  b.rect(x0, base - (h >> 1), x1 - x0 + 2, 1, WOOD[1]);
}

function tower(b, x, base, w, h, ramp, roofH, opt = {}) {
  const shade = (i) => (i < 2 ? 1 : i > w - 4 ? -1 : 0);
  for (let i = 0; i < w; i++) b.rect(x + i, base - h, 1, h, mat(STONE, 'brick', shade(i)));
  b.rect(x + (w >> 1) - 1, base - h + 9, 2, 4, INK);
  b.rect(x - 1, base - h + 3, w + 2, 1, STONE[0]);
  for (let i = -1; i <= w; i++) if (((i + 1) >> 1) % 2 === 0) b.rect(x + i, base - h - 2, 1, 5, STONE[i < w / 2 ? 4 : 2]);
  else b.rect(x + i, base - h, 1, 3, STONE[i < w / 2 ? 3 : 1]);
  if (roofH) {
    const cx = x + (w - 1) / 2, top = base - h - roofH;
    for (let y = 0; y < roofH; y++) {
      const hw = (y / roofH) ** 1.15 * (w / 2 + 2) + 0.4;
      for (let d = Math.ceil(-hw); d <= hw; d++) {
        const u = d / hw, row = y % 4 === 3 ? -1 : 0;
        b.set(cx + d, top + y, ramp[clamp((u < -0.35 ? 3 : u < 0.35 ? 2 : 1) + row, 0, 4)]);
      }
    }
    b.rect(cx, top - 3, 1, 4, GOLD[3]);
    if (opt.snow || cold) for (let y = 0; y < (cold ? 9 : 5); y++) for (let d = -y >> 1; d <= y >> 1; d++) if (rnd(d + 9, y, x) > (y > 5 ? 0.45 : 0.2)) b.set(cx + d, top + y, SNOW[d < 0 ? 4 : 3]);
  }
}

const BLAZE = [
  ['.y.', '.yo', 'oyo', 'oWo', 'rWr', 'rWr'],
  ['y..', '.y.', 'oyo', 'oWy', 'oWo', 'rWr'],
  ['...', 'y..', 'yo.', 'oWo', 'oWr', 'rWr'],
  ['..y', '...', '.yo', 'oWo', 'rWo', 'rWr'],
];
function campfire(b, x, y, f = 0) {
  for (const [i, j] of [[-3, 1], [-2, 2], [0, 3], [2, 2], [3, 1], [-2, 0], [2, 0]]) b.set(x + i, y + j, STONE[3 - (j >> 1)]);
  b.line(x - 2, y + 1, x + 2, y + 2, WOOD[2]);
  b.art(x - 1, y - 5, BLAZE[f], { y: FIRE[3], o: FIRE[2], r: FIRE[1], W: FIRE[4] });
}
// tocha em poste de altura h, com o pé em y
const torch = (b, x, y, h, f) => b.stamp((t) => {
  t.rect(x, y - h, 2, h, WOOD[3]); t.rect(x + 1, y - h, 1, h, WOOD[1]);
  t.art(x - 1, y - h - 5, BLAZE[f % BEATS].slice(1), { y: FIRE[3], o: FIRE[2], r: FIRE[1], W: FIRE[4] });
});
function barrel(b, x, y) {
  b.rect(x, y - 5, 4, 5, (i) => WOOD[4 - (i - x)]);
  b.rect(x, y - 4, 4, 1, STEEL[1]); b.rect(x, y - 2, 4, 1, STEEL[0]);
}
function logs(b, x, y, n = 3) {
  for (let r = 0; r < n; r++) for (let i = 0; i < n - r; i++) {
    const px = x + i * 4 + r * 2, py = y - r * 3;
    b.rect(px, py - 3, 4, 3, WOOD[3]); b.set(px + 1, py - 2, WOOD[4]); b.set(px + 2, py - 2, WOOD[4]);
    b.rect(px + 3, py - 3, 1, 3, WOOD[1]);
  }
}

// Neve do inverno sobre um desenho já contornado: um dedo em cima de cada tora, pedra, muro e palha, e o chão do lote salpicado.
// Pano, escudo, gente, fogo e ouro ficam limpos, para o clã continuar fácil de ler
const catches = new Set([WOOD, THATCH, STONE, LEAF, BEACH, SCREE].flatMap((ramp) => ramp.map(rgba)));
function frost(b) {
  if (!cold) return;
  const src = b.d.slice(), ink = rgba(INK), { w } = b;
  for (let y = 1; y < b.h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, above = src[p - w];
    if (!catches.has(src[p]) || (above && above !== ink)) continue;
    b.d[p] = rgba(SNOW[rnd(x >> 1, y, 21) > 0.3 ? 4 : 3]);
    if (catches.has(src[p + w]) && rnd(x >> 1, y, 22) > 0.45) b.d[p + w] = rgba(SNOW[2]);
  }
}
// manchas de neve no chão do lote, da mina ou do acampamento; null onde o chão aparece
const drift = (x, y) => (cold && noise(x / 6, y / 4, 23) + bayer(x, y) * 0.2 > 0.36 ? SNOW[noise(x / 9, y / 6, 24) > 0.5 ? 3 : 2] : null);

// ---------------------------------------------------------------- cidades
// wear: estrago à mostra, de 0 a 3
export function townSprite(level, owner, frame = 0, wear = 0) {
  return frosty(`town${level},${owner},${frame},${wear}`, () => {
    const b = new Pix(80, 96), c = clanRamp(owner), X = 40, F = 87;
    [camp, village, hall, fortress, greatHall][level](b, c, X, F, frame);
    BREACH[level].slice(0, wear * 2).forEach(([x, y, r], i) => breach(b, X + x, F + y, r, i));
    b.outline();
    frost(b);
    if (wear) rubble(b, X, F, wear);
    b.under(() => b.ell(X + 3, F - 4, level === 4 ? 36 : 31, 7, SHADOW));
    return b.sprite(X, F - 24);
  });
}

// rombos de cada nível, dois por passo de estrago: [x, y, raio] a partir do meio do chão
const BREACH = [
  [[-14, -29, 3], [18, -17, 3], [-6, -36, 3], [11, -22, 3], [-15, -37, 3], [20, -24, 2.5]],
  [[-8, -29, 4], [6, -25, 3.5], [18, -27, 3.5], [-18, -24, 3], [2, -33, 4], [-12, -12, 3]],
  [[-9, -42, 4], [9, -36, 4], [-19, -32, 3], [11, -49, 4], [18, -32, 3.5], [-10, -50, 4]],
  [[-20, -17, 3], [9, -45, 4], [19, -42, 3], [-8, -52, 4], [21, -20, 3.5], [-19, -44, 3]],
  [[-24, -26, 3.5], [9, -44, 4], [23, -24, 3.5], [-9, -52, 4], [27, -30, 3], [-28, -20, 3]],
];
// rombo: breu dentro, borda lascada em cima e uma viga partida atravessada; nunca passa do que já está pintado
function breach(b, cx, cy, r, seed) {
  const on = (x, y, c) => { if (b.get(Math.round(x), Math.round(y))) b.set(x, y, c); };
  const R = Math.ceil(r + 2);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x / 1.25, y) - (rnd(x + seed * 17, y + 40, 77) - 0.5) * 1.8;
    if (d < r - 0.8) on(cx + x, cy + y, INK);
    else if (d < r + 0.4) on(cx + x, cy + y, y < 0 ? WOOD[0] : WOOD[4]);
  }
  const dir = seed % 2 ? 1 : -1;
  for (let i = -r; i <= r; i++) on(cx + i * dir, cy + Math.round(i * 0.6), WOOD[2]);
  // rachaduras que saem do rombo
  for (let i = 1; i < 4; i++) { on(cx + dir * (r + i), cy + r - 1 + i, WOOD[0]); on(cx - dir * (r - 1 + (i >> 1)), cy - r - i + 1, WOOD[0]); }
}
// tábuas e pedras caídas na frente
function rubble(b, X, F, wear) {
  b.stamp((t) => {
    for (let i = 0; i < wear * 3; i++) {
      const x = X - 25 + rnd(i, 5, 31) * 48, y = F + rnd(i, 6, 31) * 4, w = 2 + Math.round(rnd(i, 7, 31) * 3);
      t.rect(x, y, w, 1, i % 3 ? WOOD[4] : STONE[3]); t.rect(x, y + 1, w, 1, i % 3 ? WOOD[2] : STONE[1]);
    }
  });
}
// onde uma flecha pode cravar em cada nível: telhados e paredes, [x, y, largura, altura] a partir do meio do chão
const FACES = [
  [[-17, -36, 14, 12], [9, -23, 13, 10]],
  [[-18, -33, 36, 12], [-18, -33, 36, 12], [-17, -16, 12, 6], [6, -16, 12, 6]],
  [[-14, -48, 11, 16], [4, -48, 11, 16], [-14, -18, 9, 7], [6, -18, 9, 7], [-23, -33, 6, 8], [17, -33, 6, 8]],
  [[-11, -56, 9, 14], [3, -56, 9, 14], [-25, -24, 9, 20], [16, -24, 9, 20], [-14, -15, 8, 12], [8, -15, 7, 12]],
  [[-13, -54, 10, 16], [4, -54, 10, 16], [-30, -32, 13, 10], [18, -32, 13, 10], [-30, -16, 12, 7], [18, -16, 12, 7]],
];
// u, v, s de 0 a 1 escolhem o lugar; devolve [x, y] a partir da âncora do desenho da cidade
export function skinSpot(level, { u, v, s }) {
  const [x, y, w, h] = FACES[level][Math.floor(s * FACES[level].length)];
  return [Math.round(x + u * w), Math.round(y + v * h) + 24];
}
// flecha cravada: a ponta some na parede e a haste sai para o lado e para cima, de onde veio.
// Âncora no furo; dir 1 inclina para a direita. A da Guarda Skadi é maior, com penas na cor do clã
export function stuckSprite(big, owner, dir) {
  return memo(`stuck${big},${big && owner},${dir}`, () => {
    const b = new Pix(27, 20), X = 13, Y = 16, n = big ? 10 : 6, c = clanRamp(owner);
    const dot = (t, i, down, color) => t.set(X + dir * i, Y - Math.round(i * 0.8) + down, color);
    const draw = (t) => {
      for (let i = 0; i < n; i++) dot(t, i, 0, i < n - (big ? 5 : 2) ? WOOD[4] : big ? c[3] : CREAM[4]);
      if (big) for (let i = n - 5; i < n; i++) { dot(t, i, -1, c[4]); dot(t, i, 1, c[2]); }
    };
    // a comum leva só sombra por baixo: com contorno, várias juntas viram um borrão
    if (big) b.stamp(draw); else { for (let i = 0; i < n; i++) dot(b, i, 1, INK); draw(b); }
    return b.sprite(X, Y);
  });
}

function tent(b, cx, base, hw, h, depth, ramp) {
  const cloth = (x, y) => { const t = [...(((y / 4) | 0) % 2 ? ramp : CREAM)]; t.i = x % 5 === 0 ? 1 : 2; return t; };
  gableHouse(b, cx, base, hw, 0, h, depth, INK, cloth);
  for (let y = 0; y < h - 4; y++) {
    const w = Math.round((y / h) * hw * 0.8);
    b.rect(cx - w, base - h + 5 + y, w * 2 + 1, 1, y > h - 8 ? WOOD[1] : INK);
  }
  b.line(cx - 2, base - h - 3, cx + 1, base - h + 1, WOOD[4]);
  b.line(cx + 2, base - h - 3, cx - 1, base - h + 1, WOOD[3]);
}

function camp(b, c, X, F, f) {
  tent(b, X - 10, F - 19, 10, 15, 10, c);
  flag(b, X + 7, F - 54, 40, c, 14, 10, f);
  tent(b, X + 15, F - 9, 9, 13, 9, c);
  logs(b, X - 23, F - 5, 2);
  campfire(b, X - 4, F - 8, f);
  b.rect(X - 13, F - 3, 7, 2, WOOD[3]); b.rect(X - 13, F - 1, 7, 1, WOOD[1]);
  shield(b, X + 3, F - 16, 3, c);
}

function village(b, c, X, F, f) {
  flag(b, X + 17, F - 58, 40, c, 13, 10, f);
  sideHouse(b, X - 23, F - 8, 46, 11, 17, mat(WOOD, 'plank', 1), mat(THATCH, 'thatch'), { lift: 4 });
  // faixa do clã sobre o telhado
  for (const x of [X - 16, X + 12]) b.rect(x, F - 34, 5, 16, (i, j) => c[i === x ? 3 : i === x + 4 ? 1 : j > F - 20 ? 1 : 2]);
  door(b, X - 3, F - 8, 6, 8, true);
  b.poly([[X - 4, F - 22], [X + 3, F - 22], [X + 6, F - 17], [X - 7, F - 17]], (x) => c[x % 4 < 2 ? 2 : 3]);
  for (const x of [X - 16, X - 10, X + 10, X + 16]) shield(b, x, F - 12, 2.6, c);
  dragon(b, X + 16, F - 44, 1); dragon(b, X - 22, F - 44, -1);
  palisade(b, X - 23, X - 9, F - 1, 5);
  palisade(b, X + 9, X + 22, F - 1, 5);
  barrel(b, X + 5, F - 5);
  torch(b, X - 28, F, 11, f); torch(b, X + 26, F, 11, f + 2);
}

function hall(b, c, X, F, f) {
  sideHouse(b, X - 25, F - 21, 20, 8, 12, mat(WOOD, 'log'), mat(SLATE, 'shingle'), { lift: 2 });
  sideHouse(b, X + 6, F - 21, 20, 8, 12, mat(WOOD, 'log'), mat(SLATE, 'shingle'), { lift: 2 });
  flag(b, X - 20, F - 62, 22, c, 11, 9, f);
  flag(b, X + 19, F - 62, 22, c, 11, 9, (f + 1) % BEATS);
  gableHouse(b, X, F - 8, 18, 11, 22, 17, mat(WOOD, 'plank', 1), roofOf(SLATE, 'shingle'), { foot: mat(STONE, 'brick') });
  // barras de empena na cor do clã
  for (let d = 2; d <= 18; d++) {
    const y = F - 41 + Math.round(22 * Math.pow(d / 18, 0.88));
    b.set(X - d, y + 1, c[3]); b.set(X + d, y + 1, c[2]); b.set(X - d, y + 2, c[1]); b.set(X + d, y + 2, c[1]);
  }
  dragon(b, X + 1, F - 48, 1); dragon(b, X - 6, F - 48, -1);
  door(b, X - 3, F - 8, 7, 10, true);
  bannerCloth(b, X - 3, F - 33, 7, 12, c, f);
  for (const x of [X - 13, X - 8, X + 8, X + 13]) shield(b, x, F - 14, 2.6, c);
  palisade(b, X - 25, X - 9, F, 8);
  palisade(b, X + 8, X + 24, F, 8);
  torch(b, X - 7, F + 1, 18, f); torch(b, X + 6, F + 1, 18, f + 2);
}

function fortress(b, c, X, F, f) {
  tower(b, X - 23, F - 26, 10, 27, c, 14, { snow: 1 });
  tower(b, X + 14, F - 26, 10, 27, c, 14, { snow: 1 });
  flag(b, X - 18, F - 77, 10, c, 10, 7, f); flag(b, X + 19, F - 77, 10, c, 10, 7, (f + 1) % BEATS);
  gableHouse(b, X, F - 17, 15, 12, 20, 18, mat(STONE, 'brick', 1), roofOf(SLATE, 'shingle'));
  for (let d = 2; d <= 15; d++) {
    const y = F - 49 + Math.round(20 * Math.pow(d / 15, 0.88));
    b.set(X - d, y + 1, c[3]); b.set(X + d, y + 1, c[2]);
  }
  dragon(b, X + 1, F - 56, 1); dragon(b, X - 6, F - 56, -1);
  bannerCloth(b, X - 3, F - 41, 7, 14, c, f);
  windowLit(b, X - 9, F - 27); windowLit(b, X + 8, F - 27);
  // muralha da frente
  b.rect(X - 17, F - 17, 35, 17, mat(STONE, 'brick'));
  b.rect(X - 17, F - 17, 35, 1, STONE[4]);
  for (let x = X - 17; x < X + 17; x += 4) { b.rect(x, F - 20, 2, 3, STONE[3]); b.set(x, F - 20, STONE[4]); }
  b.rect(X - 17, F - 14, 35, 1, STONE[0]);
  b.rect(X - 7, F - 21, 15, 21, mat(STONE, 'brick', 1));
  b.rect(X - 7, F - 21, 15, 2, STONE[4]);
  b.ell(X, F - 10, 5, 5, WOOD[0]); b.rect(X - 5, F - 10, 11, 10, WOOD[0]);
  b.rect(X - 4, F - 11, 9, 11, mat(WOOD, 'plank'));
  b.rect(X - 4, F - 8, 9, 1, STEEL[1]); b.rect(X - 4, F - 3, 9, 1, STEEL[1]); b.rect(X, F - 13, 1, 13, WOOD[0]);
  shield(b, X, F - 17, 3, c);
  tower(b, X - 26, F, 12, 27, c, 15);
  tower(b, X + 15, F, 12, 27, c, 15);
  bannerCloth(b, X - 23, F - 14, 5, 10, c, f); bannerCloth(b, X + 18, F - 14, 5, 10, c, (f + 1) % BEATS);
  torch(b, X - 11, F - 4, 5, f); torch(b, X + 10, F - 4, 5, f + 2);
}

// Grande Salão: casa longa de telhado dourado, com a empena alta no meio. O dourado o separa da Fortaleza, toda de pedra
function greatHall(b, c, X, F, f) {
  flag(b, X - 24, F - 66, 34, c, 11, 9, f); flag(b, X + 23, F - 66, 34, c, 11, 9, (f + 1) % BEATS);
  sideHouse(b, X - 35, F - 5, 71, 13, 19, mat(WOOD, 'plank', 1), mat(THATCH, 'shingle', 1), { lift: 5, trim: GOLD, foot: mat(STONE, 'brick') });
  // a moldura escura separa o pano do Urso, também dourado, do telhado
  for (const x of [X - 29, X + 25]) { b.rect(x - 1, F - 36, 7, 18, THATCH[0]); b.rect(x, F - 36, 5, 17, (i, j) => c[i === x ? 3 : i === x + 4 ? 1 : j > F - 23 ? 1 : 2]); }
  for (const x of [X - 27, X + 26]) windowLit(b, x, F - 13);
  for (const x of [X - 21, X + 21]) shield(b, x, F - 12, 3, c);
  dragon(b, X + 27, F - 45, 1, GOLD); dragon(b, X - 32, F - 45, -1, GOLD);
  b.stamp((t) => gableHouse(t, X, F - 3, 17, 15, 23, 18, mat(WOOD, 'plank', 1), roofOf(THATCH, 'shingle'), { trim: GOLD, foot: mat(STONE, 'brick', 1) }));
  for (let d = 2; d <= 17; d++) {
    const y = F - 41 + Math.round(23 * Math.pow(d / 17, 0.88));
    b.set(X - d, y + 3, c[3]); b.set(X + d, y + 3, c[2]); b.set(X - d, y + 4, c[1]); b.set(X + d, y + 4, c[1]);
  }
  // lanternim por onde sai a fumaça do fogo central
  b.stamp((t) => gableHouse(t, X, F - 54, 7, 5, 9, 6, mat(WOOD, 'plank', 1), roofOf(THATCH, 'shingle'), { trim: GOLD }));
  b.rect(X - 2, F - 59, 5, 4, FIRE[1]); b.rect(X - 1, F - 58, 3, 3, FIRE[3]);
  dragon(b, X + 1, F - 80, 1, GOLD); dragon(b, X - 6, F - 80, -1, GOLD);
  bannerCloth(b, X - 4, F - 33, 9, 14, c, f);
  for (const x of [X - 12, X + 10]) { b.rect(x, F - 17, 3, 14, (i) => WOOD[[4, 3, 1][i - x]]); b.rect(x, F - 13, 3, 1, GOLD[3]); b.rect(x, F - 8, 3, 1, GOLD[2]); }
  door(b, X - 4, F - 3, 9, 12, true);
  // escada de pedra
  for (const [y, w] of [[-3, 8], [-1, 10]]) { b.rect(X - w, F + y, w * 2 + 1, 2, STONE[2]); b.rect(X - w, F + y, w * 2 + 1, 1, STONE[4]); }
  torch(b, X - 16, F + 1, 15, f); torch(b, X + 15, F + 1, 15, f + 2);
}

// ---------------------------------------------------------------- torres
// level 0: só a base de pedra, à espera da obra
export function towerSprite(level, owner, frame = 0) {
  return frosty(`tower${level},${level && owner},${level && frame}`, () => {
    const b = new Pix(48, 92), X = 24, F = 82, c = clanRamp(owner);
    [footing, watchtower, logTower, stoneTower][level](b, c, X, F, frame);
    if (!level) frost(b);
    if (level) { b.outline(); frost(b); b.under(() => b.ell(X + 2, F - 3, 17, 5, SHADOW)); }
    return b.sprite(X, F - 12);
  });
}
// chão pisado em volta da obra, com a sombra à direita e na frente
const worn = (b, X, F) => b.rect(X - 20, F - 24, 41, 34, (x, y) => {
  const d = 1.12 - Math.hypot((x - X) / 19, (y - F + 8) / 13.5) - noise(x / 3, y / 3, 64) * 0.3 + bayer(x, y) * 0.1;
  const shade = x > X - 12 && x < X + 18 && Math.abs(x - X) > 3 && y > F - 13 && y < F + 4;
  return d > 0 ? EARTH[d < 0.1 || shade ? 1 : noise(x / 5, y / 4, 62) > 0.6 ? 3 : 2] : null;
});
// alicerce de pedra seca com quatro esteios calçados nos cantos e o vão da porta: é dele que as três torres sobem
function footing(b, c, X, F) {
  b.rect(X - 14, F - 19, 29, 19, STONE[0]); b.rect(X - 13, F - 20, 27, 21, STONE[0]);
  b.rect(X - 10, F - 14, 21, 8, (x, y) => EARTH[x < X - 8 || y < F - 12 ? 0 : 1]);
  // [x, y, largura, altura, tom] de cada pedra, com a aresta de cima clara
  for (const [x, y, w, h, k] of [
    [-13, -20, 5, 3, 3], [-7, -20, 5, 3, 3], [-1, -20, 7, 3, 3], [7, -20, 3, 3, 2], [11, -20, 3, 3, 3],
    [-10, -17, 4, 3, 1], [-5, -17, 6, 3, 1], [2, -17, 5, 3, 1], [8, -17, 3, 3, 1],
    [-14, -16, 3, 4, 3], [-14, -11, 3, 4, 3], [12, -16, 3, 5, 2], [12, -10, 3, 3, 3],
    [-14, -6, 5, 3, 3], [-8, -6, 4, 3, 3], [5, -6, 6, 3, 3], [12, -6, 3, 3, 2],
    [-13, -2, 3, 3, 2], [-9, -2, 5, 3, 2], [5, -2, 3, 3, 2], [9, -2, 5, 3, 1],
  ]) { b.rect(X + x, F + y, w, h, STONE[k]); if (k > 1) b.rect(X + x, F + y, w - 1, 1, STONE[k + 1]); }
  for (const [x, y, h] of [[-8, -11, 17], [6, -11, 13], [-13, -2, 11], [11, -2, 8]]) b.over((t) => {
    for (let i = 0; i < 3; i++) t.rect(X + x + i, F + y - h, 1, h, WOOD[[4, 3, 1][i]]);
    t.rect(X + x, F + y - h, 3, 2, THATCH[3]); t.set(X + x + 1, F + y - h, THATCH[4]);
  }, WOOD[0]);
  for (const [x, y, w] of [[-7, -6, 3], [-14, -3, 2], [9, -2, 3], [0, -20, 3], [12, -13, 2]]) { b.rect(X + x, F + y, w, 1, LEAF[4]); b.rect(X + x, F + y + 1, w - 1, 1, LEAF[2]); } // musgo: a base espera há tempo
  b.outline();
  b.rect(X - 3, F - 10, 7, 12, (x, y) => EARTH[Math.abs(x - X) < 1 + (y - F + 10) / 4 ? 2 : 1]); // o vão da porta fica aberto para o chão
  b.under(() => worn(b, X, F));
}
// arqueiro de vigia, da cintura para cima
function lookout(b, x, y, c) {
  b.stamp((t) => {
    t.rect(x - 2, y - 4, 5, 5, (i) => c[i < x ? 3 : 2]);
    t.rect(x - 2, y - 9, 5, 5, (i) => c[i < x ? 3 : 1]);
    t.rect(x - 1, y - 7, 3, 3, SKIN[2]); t.set(x - 1, y - 6, INK); t.set(x + 1, y - 6, INK);
    for (let a = -1.2; a <= 1.2; a += 0.15) t.set(x + 3 + Math.cos(a) * 3, y - 4 + Math.sin(a) * 5, WOOD[4]);
  });
}
// parapeito de tábuas com faixa do clã
function parapet(b, x, y, w, c) {
  b.stamp((t) => { t.rect(x, y - 6, w, 6, mat(WOOD, 'plank', 1)); t.rect(x, y - 6, w, 1, WOOD[4]); t.rect(x, y - 3, w, 2, (i) => c[(i - x) % 6 < 3 ? 2 : 3]); t.rect(x - 1, y, w + 2, 1, WOOD[1]); });
}
function canopy(b, X, top, hw, h, paint) {
  b.stamp((t) => { for (let y = 0; y < h; y++) { const w = Math.round(((y + 1) / h) * hw); for (let d = -w; d <= w; d++) t.set(X + d, top + y, cold && y < h * (0.45 + rnd(d >> 1, 3, h) * 0.3) && Math.abs(d) < w ? SNOW[d < -1 ? 4 : d < w * 0.5 ? 3 : 2] : paint(d / (w || 1), X + d, top + y)); } });
}
const roofing = (ramp, tex) => (u, x, y) => ramp[clamp(TEX[tex](x, y) + (u < -0.35 ? 1 : u > 0.35 ? -1 : 0), 0, 4)];

function watchtower(b, c, X, F, f) {
  for (const [x0, x1] of [[X - 11, X - 8], [X + 10, X + 7]]) { b.line(x0, F, x1, F - 32, WOOD[3]); b.line(x0 + 1, F, x1 + 1, F - 32, WOOD[1]); }
  b.line(X - 10, F - 6, X + 8, F - 26, WOOD[2]); b.line(X + 9, F - 6, X - 9, F - 26, WOOD[2]);
  for (const y of [F - 6, F - 27]) b.rect(X - 10, y, 20, 2, WOOD[3]);
  for (let y = F - 3; y > F - 32; y -= 4) b.rect(X - 2, y, 5, 1, WOOD[4]); // escada
  for (const x of [X - 10, X + 9]) b.rect(x, F - 52, 2, 20, WOOD[3]);
  lookout(b, X, F - 36, c);
  parapet(b, X - 12, F - 31, 25, c);
  canopy(b, X, F - 62, 15, 11, roofing(THATCH, 'thatch'));
  flag(b, X, F - 72, 11, c, 10, 7, f);
}
function logTower(b, c, X, F, f) {
  b.rect(X - 12, F - 9, 25, 9, mat(STONE, 'brick'));
  b.rect(X - 12, F - 9, 25, 1, STONE[4]);
  for (let i = -10; i <= 10; i++) b.rect(X + i, F - 36, 1, 27, mat(WOOD, 'log', i < -6 ? 1 : i > 6 ? -1 : 0));
  door(b, X - 3, F, 6, 9);
  windowLit(b, X - 1, F - 24);
  for (const x of [X - 12, X + 11]) b.rect(x, F - 54, 2, 18, WOOD[3]);
  lookout(b, X - 4, F - 40, c); lookout(b, X + 5, F - 40, c);
  parapet(b, X - 14, F - 35, 29, c);
  canopy(b, X, F - 66, 17, 13, roofing(SLATE, 'shingle'));
  flag(b, X, F - 77, 12, c, 11, 7, f);
  for (const x of [X - 8, X + 8]) shield(b, x, F - 15, 2.6, c);
}
function stoneTower(b, c, X, F, f) {
  b.rect(X - 14, F - 6, 29, 6, mat(STONE, 'brick', -1));
  for (let i = -11; i <= 11; i++) b.rect(X + i, F - 42, 1, 38, mat(STONE, 'brick', i < -6 ? 1 : i > 6 ? -1 : 0));
  door(b, X - 3, F, 6, 10, true);
  bannerCloth(b, X - 3, F - 31, 7, 14, c, f);
  for (const x of [X - 8, X + 7]) b.rect(x, F - 25, 2, 5, INK);
  for (const x of [X - 12, X + 11]) b.rect(x, F - 58, 2, 17, WOOD[3]);
  lookout(b, X - 5, F - 45, c); lookout(b, X + 6, F - 45, c);
  b.stamp((t) => {
    t.rect(X - 14, F - 44, 29, 5, mat(STONE, 'brick', 1));
    for (let x = X - 14; x < X + 14; x += 6) t.rect(x, F - 47, 4, 3, STONE[x < X ? 4 : 3]);
    t.rect(X - 14, F - 40, 29, 1, STONE[0]);
  });
  canopy(b, X, F - 71, 17, 14, (u, x, y) => (y < F - 66 && rnd(x, y) > 0.25 ? SNOW[u < 0 ? 4 : 3] : c[clamp((u < -0.35 ? 3 : u < 0.35 ? 2 : 1) - (y % 4 === 3 ? 1 : 0), 0, 4)]));
  flag(b, X, F - 80, 10, c, 11, 7, f);
}

// ---------------------------------------------------------------- altar
const RUNES = [['#..', '##.', '#.#', '#..', '#..'], ['#.#', '#.#', '###', '#.#', '#.#'], ['.#.', '###', '#.#', '.#.', '.#.'], ['#..', '##.', '#.#', '##.', '#..']];
export function altarSprite(owner, frame = 0) {
  return frosty(`altar${owner},${frame}`, () => {
    const b = new Pix(48, 60), X = 24, F = 50, c = clanRamp(owner);
    b.ell(X, F - 7, 17, 9, mat(STONE, 'brick', -1));
    b.ell(X, F - 9, 15, 7, mat(STONE, 'brick', 1));
    const stone = (x, y, h, r) => b.stamp((t) => {
      for (let j = 0; j < h; j++) { const w = j < 3 ? 2 + j : 5; t.rect(x - (w >> 1), y - h + j, w + 1, 1, (i, k) => STONE[clamp((i < x ? 3 : 1) + (rnd(i, k, r) > 0.8 ? 1 : 0), 0, 4)]); }
      t.art(x - 1, y - h + 6, RUNES[r], { '#': frame === r ? GOLD[4] : GOLD[3] });
    });
    stone(X - 12, F - 9, 21, 0); stone(X + 12, F - 9, 21, 1);
    stone(X, F - 14, 29, 2);
    b.stamp((t) => { t.rect(X - 7, F - 9, 15, 6, STONE[2]); t.rect(X - 8, F - 11, 17, 3, STONE[4]); t.rect(X - 4, F - 11, 9, 9, (x) => c[x < X ? 3 : x > X + 2 ? 1 : 2]); t.rect(X - 4, F - 2, 9, 1, GOLD[2]); });
    b.stamp((t) => t.art(X - 1, F - 18, BLAZE[frame], { y: FIRE[3], o: FIRE[2], r: FIRE[1], W: FIRE[4] }));
    b.outline();
    frost(b);
    b.under(() => b.ell(X + 2, F - 4, 18, 6, SHADOW));
    return b.sprite(X, F - 12);
  });
}

// ---------------------------------------------------------------- acampamento de guerra
// built false: o monte de varas e pano, de onde a tenda sobe
export function campSprite(owner, frame = 0, built = true) {
  return frosty(`camp${owner},${built && frame}`, () => {
    const b = new Pix(64, 64), X = 32, F = 50, c = clanRamp(owner);
    if (built) tentCamp(b, c, X, F, frame); else bundle(b, c, X, F);
    b.outline();
    frost(b);
    b.under(() => { trodden(b, X, F); });
    b.under(() => b.ell(X + 2, F - 1, 23, 7, SHADOW));
    return b.sprite(X, F - 12);
  });
}
// relva pisada em volta, mais escura na sombra da tenda
const trodden = (b, X, F) => b.rect(X - 28, F - 16, 57, 28, (x, y) => {
  const d = 1.1 - Math.hypot((x - X) / 27, (y - F + 2) / 12) - noise(x / 3, y / 3, 71) * 0.3 + bayer(x, y) * 0.12;
  return d > 0 ? drift(x, y) ?? EARTH[(d < 0.1 ? 1 : noise(x / 5, y / 4, 73) > 0.6 ? 3 : 2) - (Math.hypot((x - X - 2) / 23, (y - F + 1) / 7) < 1 ? 1 : 0)] : null;
});
function bundle(b, c, X, F) {
  for (const [x, y, n] of [[-17, -2, 30], [-15, -5, 27], [-12, -8, 22]]) { b.rect(X + x, F + y, n, 2, WOOD[3]); b.rect(X + x, F + y, n, 1, WOOD[4]); b.rect(X + x + n - 2, F + y, 2, 2, THATCH[4]); }
  b.over((t) => { t.ell(X + 2, F - 11, 10, 5, (x, y) => (y > F - 9 ? CREAM[1] : x % 7 < 3 ? c[3] : CREAM[3])); t.rect(X - 3, F - 15, 2, 9, WOOD[2]); t.rect(X + 6, F - 15, 2, 9, WOOD[2]); });
}
// pano listrado entre a cumeeira e o chão: u de 0 a 1 ao longo da tenda, v de cima para baixo
function cloth(b, [ax, ay], [bx, by], [cx, cy], [dx, dy], c, n) {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay)) * 2;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, x0 = ax + (bx - ax) * u, y0 = ay + (by - ay) * u, x1 = dx + (cx - dx) * u, y1 = dy + (cy - dy) * u, m = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) * 2;
    const own = Math.floor(u * n) % 2 === 0, fold = (u * n) % 1;
    for (let j = 0; j <= m; j++) {
      const v = j / m, sag = Math.sin(v * Math.PI) * 1.4, k = clamp((v < 0.16 ? 4 : v < 0.62 ? 3 : 2) - (fold > 0.82 ? 1 : 0), 0, 4);
      b.set(x0 + (x1 - x0) * v, y0 + (y1 - y0) * v + sag, (own ? c : CREAM)[own ? clamp(k - 1, 0, 4) : k]);
    }
  }
}
// par de varas cruzadas com cabeças de dragão, como nas tendas achadas no navio de Oseberg
function gablePoles(b, [x0, y0], [x1, y1], [ax, ay], back = 0) {
  b.over((t) => {
    for (const [x, y, s] of [[x0, y0, 1], [x1, y1, -1]]) {
      const ex = ax + (ax - x) * 0.3, ey = ay + (ay - y) * 0.3;
      t.line(x, y, ex, ey, WOOD[4 - back]); t.line(x + 1, y, ex + 1, ey, WOOD[2 - back]);
      t.art(Math.round(ex) - (s > 0 ? 1 : 3), Math.round(ey) - 3, s > 0 ? ['.ww..', 'wewww', 'ww.g.', 'ww...'] : ['..ww.', 'wwwew', '.g.ww', '...ww'], { w: WOOD[4 - back], e: INK, g: GOLD[3] });
    }
  });
}
function tentCamp(b, c, X, F, f) {
  const front = [X - 11, F - 27], back = [X + 14, F - 30];
  gablePoles(b, [X + 6, F - 8], [X + 23, F - 5], back, 1);
  b.over((t) => { t.poly([front, [X - 1, F], [X - 21, F]], INK); t.poly([[X - 11, F - 24], [X - 4, F - 1], [X - 18, F - 1]], (x, y) => (y > F - 7 ? EARTH[1] : WOOD[0])); cloth(t, front, back, [X + 23, F - 5], [X - 1, F], c, 7); });
  // abas do pano presas para os lados da entrada
  b.over((t) => { t.poly([front, [X - 21, F], [X - 15, F]], (x) => CREAM[x < X - 17 ? 4 : 2]); });
  gablePoles(b, [X - 22, F], [X, F + 1], front);
  for (const [x, y] of [[X + 27, F - 3], [X + 4, F + 3]]) { b.line(x, y, x - 3, y - 5, CREAM[2]); b.rect(x, y - 2, 1, 3, WOOD[4]); }
  shield(b, X + 11, F - 8, 4, c);
  campfire(b, X - 11, F + 7, f);
}

// ---------------------------------------------------------------- casas e lotes
export function houseSprite(variant, level) {
  return frosty(`house${variant},${level}`, () => {
    const b = new Pix(40, 48), x0 = 4, y0 = 14, F = y0 + 30, cx = x0 + 16;
    const wall = level < 2 ? mat(CREAM, 'daub', variant % 2 ? -1 : 0) : mat(WOOD, level < 3 ? 'log' : 'plank', 1);
    const ramp = level < 2 ? THATCH : level < 3 ? WOOD : SLATE, tex = level < 2 ? 'thatch' : 'shingle';
    const roof = mat(ramp, tex, level === 2 ? 1 : 0), foot = level === 3 ? mat(STONE, 'brick', 1) : level === 2 ? mat(STONE, 'brick') : null;
    const snow = level === 3 && variant % 2 ? 0.35 : 0;
    const wH = level ? 9 : 7;
    if (variant === 0) {
      sideHouse(b, x0 + 1, F - 3, 28, wH, 13, wall, roof, { foot, snow });
      door(b, x0 + 8, F - 3, 4, 6); if (level) windowLit(b, x0 + 19, F - 9);
      barrel(b, x0 + 25, F);
    } else if (variant === 1) {
      gableHouse(b, cx - 1, F - 2, 11, wH, 13, 10, wall, roofOf(ramp, tex), { foot, snow });
      door(b, cx - 3, F - 2, 5, 7, level > 0); if (level > 1) windowLit(b, cx - 2, F - 17);
      logs(b, x0 + 23, F, 2);
    } else if (variant === 2) {
      sideHouse(b, x0, F - 7, 21, wH, 10, wall, roof, { foot, snow });
      if (level) windowLit(b, x0 + 7, F - 13);
      b.over((t) => gableHouse(t, x0 + 23, F - 1, 8, wH, 10, 8, wall, roofOf(ramp, tex), { foot, snow }));
      door(b, x0 + 21, F - 1, 4, 6, level > 0);
      // carroça de feno no terreiro
      b.over((t) => { t.line(x0 + 3, F - 4, x0 - 1, F - 1, WOOD[3]); t.poly([[x0 + 2, F - 5], [x0 + 12, F - 5], [x0 + 11, F - 2], [x0 + 3, F - 2]], (x, y) => WOOD[y < F - 4 ? 4 : 2]); t.ell(x0 + 7, F - 6, 4, 2.4, (x, y) => (y < F - 5 ? THATCH[x < x0 + 9 && y < F - 6 ? 4 : 3] : null)); });
      b.over((t) => { t.ell(x0 + 8, F - 2, 2.4, 2.4, WOOD[1]); t.rect(x0 + 7, F - 2, 3, 1, WOOD[4]); t.rect(x0 + 8, F - 3, 1, 3, WOOD[4]); });
    } else {
      sideHouse(b, x0 + 1, F - 4, 21, wH, 12, wall, roof, { foot, snow });
      door(b, x0 + 6, F - 4, 4, 6, level > 0);
      // varal de peixe
      b.rect(x0 + 23, F - 11, 1, 11, WOOD[3]); b.rect(x0 + 30, F - 11, 1, 11, WOOD[2]); b.rect(x0 + 22, F - 11, 10, 1, WOOD[4]);
      for (const x of [24, 26, 28]) b.rect(x0 + x + 0, F - 9, 1, 4, STEEL[x % 4 ? 3 : 2]);
    }
    if (level >= 2) { // chaminé
      const hx = variant === 1 ? x0 + 7 : x0 + 6, hy = F - [26, 27, 29, 26][variant];
      b.rect(hx, hy, 4, 7, mat(STONE, 'brick', 1)); b.rect(hx, hy, 4, 1, STONE[4]); b.rect(hx + 1, hy, 2, 1, INK);
    }
    b.outline();
    frost(b);
    b.under(() => b.ell(cx + 2, F - 2, 16, 4, SHADOW));
    return b.sprite(x0, y0);
  });
}

// casa derrubada: vigas queimadas sobre o chão batido, no mesmo lote
export function ruinSprite(look) {
  return frosty('ruin' + look, () => {
    const b = new Pix(40, 48), F = 44;
    b.rect(8, F - 6, 24, 4, mat(STONE, 'brick', -1));
    for (const [x, h] of look ? [[9, 13], [20, 7], [29, 10]] : [[10, 8], [17, 12], [30, 6]]) { b.rect(x, F - 4 - h, 3, h, WOOD[1]); b.rect(x, F - 4 - h, 1, h, WOOD[2]); b.rect(x, F - 5 - h, 3, 2, WOOD[0]); }
    b.line(11, F - 4, 25, F - 11, WOOD[2]); b.line(11, F - 3, 25, F - 10, WOOD[1]);
    b.line(16, F - 9, 31, F - 3, WOOD[3]); b.line(16, F - 8, 31, F - 2, WOOD[1]);
    for (let i = 0; i < 14; i++) b.rect(8 + rnd(i, look) * 23, F - 3 + rnd(look, i) * 3, 2, 1, i % 3 ? THATCH[1] : STONE[1]);
    b.outline();
    frost(b);
    b.under(() => b.ell(20, F - 2, 17, 5, (x, y) => (rnd(x, y) > 0.35 ? EARTH[0] : EARTH[1])));
    return b.sprite(4, 14);
  });
}
export const chestSprite = () => memo('chest', () => {
  const b = new Pix(26, 20);
  b.rect(5, 6, 15, 9, (x, y) => WOOD[y < 9 ? 4 : 3]); b.rect(5, 9, 15, 1, WOOD[1]); b.rect(7, 6, 2, 9, GOLD[2]); b.rect(16, 6, 2, 9, GOLD[2]); b.rect(11, 8, 3, 4, GOLD[4]);
  b.rect(6, 4, 13, 2, (x) => STEEL[x % 3 ? 4 : 3]);
  b.outline();
  b.rect(2, 14, 21, 2, FOAM); b.rect(4, 16, 17, 1, SEA[5]);
  return b.sprite(13, 13);
});

function fence(b, x, y, w, h) {
  for (const yy of [y, y + h]) {
    b.rect(x, yy, w, 1, WOOD[3]); b.rect(x, yy + 2, w, 1, WOOD[2]);
    for (let i = 0; i <= w; i += 6) { b.rect(x + Math.min(i, w - 1), yy - 1, 1, 5, WOOD[4]); b.set(x + Math.min(i, w - 1), yy + 3, WOOD[1]); }
  }
  for (const xx of [x, x + w - 1]) b.rect(xx, y, 1, h, WOOD[2]);
}
export const TOIL = 16; // quadros do trabalho nos lotes e nas ilhas; o quadro 0 é o parado
const FLOCK = [
  ['.WWWW...', 'WWWWWkk.', 'wWWWWkkk', 'wwWWw...', '.k..k...'], // olhando
  ['.WWWW...', 'WWWWWkk.', 'wWWWWkkk', 'wwWWw...', '..kk....'], // andando
  ['.WWWW...', 'WWWWW...', 'wWWWWkk.', 'wwWWwkkk', '.k..k.k.'], // pastando
  ['.WWWW...', 'WWWWW...', 'wWWWWkk.', 'wwWWwkkk', '.k..kk..'],
];
const STROLL = [[0, 0], [0, 0], [0, 0], [1, 1], [2, 0], [2, 2], [2, 3], [2, 2], [2, 3], [2, 0], [2, 0], [1, 1], [0, 0], [0, 2], [0, 3], [0, 2]]; // [passos, pose]
function sheep(b, x, y, dir, f) {
  const s = new Pix(9, 7), [step, pose] = STROLL[f % TOIL];
  x += step * dir;
  s.art(0, 0, FLOCK[pose], { W: CREAM[4], w: CREAM[2], k: INK });
  if (dir < 0) s.flip();
  b.blit(s, x, y);
}

// lenhador de frente para o cepo, à esquerda; o machado sobe, racha a tora e descansa
const CHOP = [0, 0, 0, 0, 1, 1, 2, 2, 2, 1, 0, 0, 0, 0, 0, 0];
function woodcutter(b, x, base, f) {
  const cut = f > 9 || f < 2, pose = CHOP[f];
  b.stamp((t) => { t.rect(x, base - 4, 5, 4, WOOD[3]); t.rect(x, base - 4, 5, 1, WOOD[4]); });
  if (f > 3 && f < 10) b.stamp((t) => { t.rect(x + 1, base - 8, 3, 4, WOOD[3]); t.rect(x + 1, base - 8, 3, 1, THATCH[4]); });
  if (cut) { const d = f === 10 ? 1 : 2; b.stamp((t) => { t.rect(x - d, base - (f === 10 ? 6 : 3), 2, 3, THATCH[3]); t.rect(x + 3 + d, base - (f === 10 ? 6 : 2), 2, 2, THATCH[2]); }); }
  const man = new Pix(10, 12);
  man.art(0, 0, FOLK[0], { h: WOOD[1], H: WOOD[2], S: SKIN[2], s: SKIN[1], e: INK, N: CREAM[3], n: CREAM[2], m: CREAM[0], C: LEAF[2], c: LEAF[0] });
  man.art(0, 9, LEGS.idle, { P: '#5c5468', p: '#423c51', O: WOOD[2], o: WOOD[1] });
  man.flip();
  b.stamp((t) => t.blit(man, x + 6, base - 11));
  const [hx, hy] = [[2, -6], [3, -13], [12, -16]][pose]; // cabeça do machado
  b.stamp((t) => { t.line(x + 8, base - 5, x + hx, base + hy, WOOD[4]); t.rect(x + hx - 1, base + hy, 3, 3, STEEL[3]); t.set(x + hx - 1, base + hy + 2, STEEL[4]); });
  if (f === 10 || f === 11) for (const [i, j] of [[-3, -7], [0, -9], [5, -8]]) b.set(x + i * (f - 9), base + j + (f - 10) * 3, THATCH[4]);
}

// horta em três canteiros: alho-poró, repolho e a leira nova, com o cesto da colheita e a enxada fincada
function garden(b, x, y) {
  for (const [j, i, w] of [[6, 3, 25], [15, 2, 27], [24, 4, 25]]) { b.rect(x + i, y + j, w, 5, EARTH[2]); b.rect(x + i + 1, y + j - 1, w - 2, 1, EARTH[4]); b.rect(x + i, y + j, w, 1, EARTH[3]); b.rect(x + i + 1, y + j + 5, w - 1, 2, EARTH[0]); }
  const cabbage = (t, i, j) => t.art(x + i, y + j, ['..ll..', '.lwll.', 'dlllLd', 'dLllLd', '.dddd.'], { l: LEAF[4], w: CREAM[3], L: LEAF[3], d: LEAF[1] });
  for (const i of [4, 9, 14, 19, 24]) b.stamp((t) => t.art(x + i, y + 3, ['l..L', 'lL.L', '.lL.', '.lL.', '.wv.', '.vv.'], { l: LEAF[4], L: LEAF[2], w: CREAM[4], v: CREAM[2] }), LEAF[0]);
  for (const i of [3, 10, 17]) b.stamp((t) => cabbage(t, i, 12), LEAF[0]);
  for (const i of [15, 19]) { b.rect(x + i, y + 23, 1, 2, LEAF[4]); b.rect(x + i + 1, y + 24, 1, 2, LEAF[2]); }
  b.stamp((t) => { cabbage(t, 3, 20); cabbage(t, 7, 20); t.rect(x + 3, y + 23, 10, 5, (i, j) => THATCH[(j - y) % 2 ? 3 : 1 + (i - x) % 2]); t.rect(x + 3, y + 23, 10, 1, THATCH[4]); });
  b.stamp((t) => { t.line(x + 22, y + 10, x + 27, y + 23, WOOD[4]); t.line(x + 23, y + 10, x + 28, y + 23, WOOD[2]); t.rect(x + 23, y + 23, 6, 2, STEEL[3]); t.rect(x + 23, y + 25, 5, 1, STEEL[1]); });
}
export function plotSprite(variant, frame = 0) {
  if (variant < 2) frame = 0;
  return frosty(`plot${variant},${frame}`, () => {
    const b = new Pix(36, 38), x0 = 2, y0 = 4;
    const soil = (r) => (x, y) => { // borda irregular, sem cara de quadrado
      const d = Math.min(x - x0, y - y0, x0 + 31 - x, y0 + 31 - y) - noise(x / 4, y / 4, variant) * 4;
      return d < 0 ? null : (variant !== 2 && drift(x, y)) || r(x, y); // no curral a neve some com as ovelhas
    };
    if (variant < 2) {
      const furrow = (x, y) => (y - y0 + Math.round(noise(x / 9, y / 9, 31) * 2)) % 5;
      b.rect(x0, y0, 32, 32, soil((x, y) => EARTH[[2, 2, 1, 1, 2][furrow(x, y)] + (rnd(x, y) > 0.92 ? 1 : 0)]));
      if (variant === 0) {
        b.stamp((t) => { // trigo em pé: topo claro, talos na sombra
          for (let i = 3; i < 29; i++) {
            const top = 5 + Math.round(noise(i / 2, 1, 32) * 2.5);
            for (let j = top; j < 18; j++) t.set(x0 + i, y0 + j, THATCH[j > 15 ? 1 : clamp(4 - (((j - top) / 3) | 0) % 2 - (rnd(i, j, 33) > 0.6 ? 1 : 0), 2, 4)]);
          }
        }, THATCH[0]);
        for (const j of [22, 27]) for (let i = 4; i < 27; i += 5) {
          b.rect(x0 + i, y0 + j, 3, 3, LEAF[2]); b.rect(x0 + i, y0 + j, 2, 2, LEAF[4]); b.rect(x0 + i, y0 + j + 3, 3, 1, EARTH[0]);
        }
      } else garden(b, x0, y0);
    } else if (variant === 2) {
      const s = new Pix(36, 38);
      s.rect(x0, y0, 32, 32, 0);
      fence(s, x0 + 1, y0 + 4, 30, 23);
      sheep(s, x0 + 5, y0 + 10, 1, frame); sheep(s, x0 + 18, y0 + 15, -1, frame + 6); sheep(s, x0 + 8, y0 + 19, 1, frame + 11);
      s.rect(x0 + 21, y0 + 9, 7, 3, THATCH[3]); s.rect(x0 + 21, y0 + 11, 7, 1, THATCH[1]);
      s.outline();
      b.rect(x0, y0, 32, 32, soil((x, y) => (rnd(x, y) > 0.93 ? LEAF[4] : noise(x / 5, y / 5, 3) > 0.55 ? EARTH[2] : LEAF[2])));
      b.blit(s, 0, 0);
    } else if (variant === 4) { // mini mina: um carrinho entra vazio e sai cheio
      const F = y0 + 29, out = [0, 0, 1, 2, 3, 4, 5, 6, 6, 6, 5, 4, 3, 2, 1, 0][frame];
      b.rect(x0, y0, 32, 32, soil((x, y) => mix(EARTH[noise(x / 5, y / 5, 12) > 0.5 ? 3 : 2], RUST[2], 0.3)));
      mound(b, x0 + 13, F - 6, 13, 21, STONE, 5, RUST);
      adit(b, x0 + 9, F - 6, 7, 9, frame);
      for (const d of [0, 5]) b.line(x0 + 10 + d, F - 5, x0 + 18 + d, F + 1, STEEL[1]);
      pile(b, x0 + 26, F - 6, 4, RUST, 7);
      cart(b, x0 + 9 + out, F - 1 + (out >> 2), frame < 9 ? RUST : WOOD);
    } else {
      const s = new Pix(36, 38);
      logs(s, x0 + 2, y0 + 17, 4); logs(s, x0 + 19, y0 + 28, 3);
      s.outline();
      woodcutter(s, x0 + 4, y0 + 29, frame);
      b.rect(x0, y0, 32, 32, soil((x, y) => (noise(x / 5, y / 5, 8) > 0.4 ? EARTH[rnd(x, y) > 0.85 ? 4 : 3] : null)));
      b.blit(s, 0, 0);
    }
    frost(b);
    return b.sprite(x0, y0);
  });
}

// ---------------------------------------------------------------- recursos das ilhas (3x2 tiles)
const RUST = ['#3a1f2a', '#6d2f2d', '#9c4632', '#c8683c', '#e9995c'];
const ORE = ['#5d7596', '#8fb0cc', '#c3dcea', '#e9f6fa', '#ffffff'];

// morro de pedra com a face esquerda clara; vein pinta veios de minério
function mound(b, cx, base, hw, h, ramp, seed, vein) {
  b.stamp((t) => {
    let ridge = cx;
    for (let k = 0; k <= h; k++) {
      const v = k / h, wob = noise(k / 4, seed, 41) * 5 - 2.5, w = hw * Math.min(1, 0.06 + v ** 0.75 * 0.96) - (k > 2 ? rnd(k >> 1, seed, 40) * 1.5 : 0);
      ridge += rnd(k >> 1, seed, 42) > 0.6 ? 1 : 0;
      for (let x = Math.round(cx - w + wob * (1 - v)); x <= cx + w + wob * (1 - v); x++) {
        const y = base - h + k, n = noise(x / 3, y / 4, seed + 43);
        let i = (x < ridge ? 3 : 1) + (n > 0.66 ? 1 : n < 0.3 ? -1 : 0) - (v > 0.8 ? 1 : 0);
        if (x === ridge - 1 && v < 0.6) i = 4;
        const ore = vein && noise(x / 4, (y + x * 0.6) / 3, seed + 44) > 0.66 && v > 0.12;
        t.set(x, y, ore ? vein[clamp(i + (rnd(x, y, 45) > 0.7 ? 1 : 0), 1, 4)] : ramp[clamp(i, 0, 4)]);
      }
    }
  });
}
function adit(b, x, base, w, h, f) { // boca da mina escorada
  b.stamp((t) => {
    t.rect(x, base - h, w, h, INK);
    t.rect(x - 2, base - h, 2, h, WOOD[3]); t.rect(x - 1, base - h, 1, h, WOOD[1]);
    t.rect(x + w, base - h, 2, h, WOOD[3]); t.rect(x + w + 1, base - h, 1, h, WOOD[1]);
    t.rect(x - 3, base - h - 2, w + 6, 3, WOOD[3]); t.rect(x - 3, base - h - 2, w + 6, 1, WOOD[4]);
    t.rect(x + 1, base - h + 2, 2, 3, FIRE[f % 4 < 2 ? 3 : 2]); t.set(x + 1 + (f >> 1) % 2, base - h + 1 + (f % 3 >> 1), FIRE[4]); // lampião
  });
}
function cart(b, x, base, ore) {
  b.stamp((t) => {
    t.ell(x + 5, base - 7, 5, 3, (i, j) => ore[clamp(4 - (rnd(i, j, 46) * 3 | 0), 1, 4)]);
    t.poly([[x - 1, base - 7], [x + 11, base - 7], [x + 9, base - 2], [x + 1, base - 2]], (i, j) => (j === base - 7 ? STEEL[2] : WOOD[i % 3 ? 2 : 1]));
    for (const i of [2, 7]) { t.rect(x + i, base - 2, 3, 3, STEEL[0]); t.set(x + i + 1, base - 1, STEEL[3]); }
  });
}
const pile = (b, x, base, rx, ore, seed) => b.stamp((t) => {
  for (let i = -rx; i <= rx; i++) for (let j = 0; j <= rx * 0.75 * (1 - (i / rx) ** 2); j++) t.set(x + i, base - j, ore[clamp((i < 0 ? 3 : 1) + ((rnd((i + 20) >> 1, j >> 1, seed) * 3) | 0) - 1, 0, 4)]);
});
function gems(b, x, base, h, ramp) { // cristal: haste facetada, clara à esquerda
  b.stamp((t) => { for (let j = 0; j < h; j++) { const w = j < 2 ? j : 2; t.rect(x - w + 1, base - h + j, w, 1, ramp[4]); t.rect(x + 1, base - h + j, w, 1, ramp[1]); t.set(x, base - h + j + 1, ramp[3]); } }, '#33425e');
}
function trunks(b, x, base, n, len) { // pilha de toras deitadas, topos cortados à direita
  b.stamp((t) => {
    for (let r = 0; r < n; r++) for (let k = 0; k < n - r; k++) {
      const px = x + r * 2.5 + k * 5, py = base - r * 4;
      if (!k) t.rect(px - len, py - 3, len, 4, (i, j) => WOOD[[3, 3, 2, 1][j - Math.round(py) + 3] ?? 2]);
      t.rect(px, py - 3, 5, 4, WOOD[1]); t.rect(px, py - 3, 4, 3, THATCH[3]); t.rect(px + 1, py - 2, 2, 1, WOOD[2]);
    }
  });
}
function wheat(b, x, y, w, h, seed) { // canteiro de trigo em pé
  b.stamp((t) => {
    for (let i = 0; i < w; i++) {
      const top = Math.round(noise((x + i) / 2.5, seed, 47) * 3);
      for (let j = top; j < h; j++) {
        const row = (j - top) % 6;
        t.set(x + i, y + j, j > h - 3 ? THATCH[0] : row > 4 ? THATCH[1] : (row < 2 ? GOLD : THATCH)[clamp(4 - row + (rnd(x + i, y + j, 48) > 0.7 ? -1 : 0), 2, 4)]);
      }
    }
  }, '#6b4a22');
}
function windmill(b, cx, base, f) {
  b.stamp((t) => {
    for (let j = 0; j < 24; j++) { const w = 4 + j * 0.14; for (let i = -Math.round(w); i <= w; i++) t.set(cx + i, base - 23 + j, j > 19 ? STONE[i < 0 ? 3 : 1] : CREAM[i < -2 ? 4 : i < 2 ? 3 : i < 4 ? 2 : 1]); }
    t.poly([[cx - 6, base - 23], [cx, base - 32], [cx + 1, base - 32], [cx + 7, base - 23]], (i, j) => FIRE[i < cx ? 1 : 0]);
    t.rect(cx - 2, base - 7, 4, 7, WOOD[1]); t.rect(cx - 1, base - 6, 3, 6, WOOD[2]);
  });
  b.stamp((t) => {
    const turn = 0.42 + (f / 8) * (Math.PI / 2); // quatro pás iguais: 8 quadros fecham o giro
    for (let q = 0; q < 4; q++) {
      const a = Math.cos(turn + (q * Math.PI) / 2) * 1.1, c = Math.sin(turn + (q * Math.PI) / 2) * 1.1;
      for (let r = 5; r < 15; r += 0.5) for (let k = 1; k < 3.6; k += 0.5) t.set(cx + a * r - c * k, base - 24 + c * r + a * k, CREAM[Math.floor(r) % 3 ? 4 : 2]);
      for (let r = 2; r < 15; r += 0.5) t.set(cx + a * r, base - 24 + c * r, WOOD[3]);
    }
    t.rect(cx - 1, base - 25, 2, 2, GOLD[3]);
  }, '#4a3a35');
}

const ROLL = [0, 0, 0, 1, 2, 3, 4, 5, 6, 6, 6, 5, 4, 3, 2, 1]; // vaivém do carrinho, da tora e do guindaste
const SITES = {
  iron(b, r, x, F, f) {
    if (r > 2) mound(b, x + 37, F - 11, 13, 25, STONE, 5, RUST);
    if (r > 1) mound(b, x + 10, F - 11, 12, 21, STONE, 9, RUST);
    mound(b, x + 23, F - 8, 13 + r * 2, 20 + r * 5, STONE, 3, RUST);
    adit(b, x + 19, F - 8, 9, 11, f);
    for (let i = 0; i < 20; i += 3) b.rect(x + 19 + i * 0.7, F - 7 + i * 0.35, 8, 1, WOOD[1]);
    for (const d of [0, 6]) b.line(x + 20 + d, F - 8, x + 34 + d, F - 1, STEEL[2]);
    cart(b, x + 27 - ROLL[f], F - 1 - (ROLL[f] >> 1), RUST);
    pile(b, x + 8, F - 2, 4 + r, RUST, 7);
    if (r > 1) pile(b, x + 43, F - 7, 5, RUST, 8);
    if (r > 2) cart(b, x + 1, F - 9, RUST);
  },
  silver(b, r, x, F, f) {
    // pedreira clara em degraus, com cristais e guindaste
    const pale = ['#465068', '#61708a', '#8290a5', '#a7b4c0', '#d3dcdf'], top = 11 + r * 4;
    for (const [i, w, y, h] of [[2, 44, F - 15, top], [5 - r, 26 + r * 2, F - 9, 8 + r], [30 - r * 2, 16 + r * 2, F - 5, 7 + r]].slice(0, r > 1 ? 3 : 2)) b.stamp((t) => {
      for (let q = 0; q < w; q++) {
        const lift = Math.round(noise((q + i) / 5, h, 49) * 4) - 2, edge = Math.min(q, w - 1 - q) < 2 ? 2 : 0;
        for (let j = lift + edge; j < h; j++) {
          const block = (j + ((q / 7) | 0) * 2) % 5 === 4 || (q + ((j / 5) | 0) * 3) % 7 === 6;
          t.set(x + i + q, y - h + j, j < lift + edge + 3 ? pale[4] : pale[clamp((block ? 1 : 2) + (q < w * 0.35 ? 1 : 0) - (q > w * 0.8 ? 1 : 0), 0, 4)]);
        }
      }
    });
    b.stamp((t) => { // guindaste
      t.rect(x + 40, F - 34 - r * 2, 2, 28 + r * 2, WOOD[3]); t.line(x + 41, F - 34 - r * 2, x + 28, F - 38 - r * 2, WOOD[4]); t.line(x + 41, F - 26 - r * 2, x + 34, F - 35 - r * 2, WOOD[2]);
      const y = F - 26 - ROLL[f];
      t.line(x + 29, F - 37 - r * 2, x + 29, y, CREAM[1]); t.rect(x + 27, y, 5, 4, ORE[3]); t.rect(x + 27, y + 3, 5, 1, ORE[1]);
    });
    const spots = [[10, -2, 9], [15, -1, 6], [35, -4, 7], [6, -8, 7], [20, -5, 11], [25, -2, 7], [40, -2, 9], [14, -17, 9], [22, -19, 12], [30, -16, 8], [44, -8, 8]];
    const shown = spots.slice(0, [3, 7, 11][r - 1]);
    for (const [i, j, h] of shown) gems(b, x + i, F + j, h, ORE);
    if (r > 1) cart(b, x + 27, F, ORE);
    shown.forEach(([i, j, h], n) => { // brilho que passa de cristal em cristal
      const q = (f + 14 - n * 5 + 48) % TOIL;
      if (q > 2) return;
      const px = x + i, py = F + j - h + 2, w = q === 1 ? 2 : 1;
      b.rect(px - w, py, w * 2 + 1, 1, ORE[4]); b.rect(px, py - w, 1, w * 2 + 1, ORE[4]);
    });
  },
  timber(b, r, x, F, f) {
    const push = ROLL[f];
    // serraria aberta, com a tora na serra
    if (r > 1) trunks(b, x + 18, F - 17, r, 14);
    b.stamp((t) => {
      const sx = x + 22, w = 24, y = F - 12;
      for (const i of [1, w - 3]) t.rect(sx + i, y - 11, 2, 12, WOOD[3]);
      t.rect(sx + 3, y - 10, w - 6, 9, WOOD[0]);
      for (let i = -1; i <= w; i++) for (let j = 0; j < 9 + r; j++) if (i > (8 - j) * 0.4 - 1 && i < w - (8 - j) * 0.4) t.set(sx + i, y - 19 - r + j, mat(WOOD, 'shingle', j < 1 ? 2 : j > 7 + r ? -1 : 1)(sx + i, j + 30));
    });
    b.stamp((t) => { t.rect(x + 24 - push, F - 13, 20, 4, WOOD[3]); t.rect(x + 24 - push, F - 13, 20, 1, WOOD[4]); t.rect(x + 42 - push, F - 13, 3, 4, THATCH[3]); t.rect(x + 25, F - 9, 2, 4, WOOD[1]); t.rect(x + 41, F - 9, 2, 4, WOOD[1]); });
    b.stamp((t) => { // a serra gira: dentes alternam e o reflexo dá a volta
      const a = (f * Math.PI) / 4 - 2.36;
      t.ell(x + 33, F - 13, 5.4, 5.4, (i, j) => { const dx = i - x - 33, dy = j - F + 13; return STEEL[Math.hypot(dx, dy) > 4.3 ? ((i + j + f) % 2 ? 1 : 3) : dx * Math.cos(a) + dy * Math.sin(a) > 1.4 ? 4 : 2]; });
      t.rect(x + 33, F - 13, 2, 2, INK);
    });
    for (let k = 0; f && k < 5; k++) { const q = (f + k * 3) % 8; b.set(x + 38 + q * 0.8 + (k % 2), F - 15 + (q * q) / 5, THATCH[k % 2 ? 4 : 3]); } // serragem
    trunks(b, x + 11, F - 2, r, 9);
    if (r > 1) trunks(b, x + 33, F - 1, r - 1, 8);
    if (r > 2) b.stamp((t) => { for (let j = 0; j < 5; j++) t.rect(x + 41, F - 2 - j * 2, 9, 2, (i, k) => (k % 2 ? THATCH[4] : THATCH[2])); });
    for (const [i, j] of [[3, -18], [14, -13], [1, -11]].slice(r > 2 ? 2 : r > 1 ? 1 : 0)) b.stamp((t) => { t.rect(x + i, F + j - 2, 5, 4, WOOD[2]); t.rect(x + i, F + j - 3, 5, 2, THATCH[3]); t.set(x + i + 2, F + j - 2, WOOD[2]); });
  },
  fertile(b, r, x, F, f) {
    windmill(b, x + (r > 1 ? 12 : 23), F - 14, f);
    if (r > 2) b.stamp((t) => sideHouse(t, x + 25, F - 15, 21, 8, 11, mat(['#5a2420', '#7d2f28', '#9c4032', '#b5583f', '#d6825a'], 'plank', 1), mat(THATCH, 'thatch'), { lift: 2 }));
    if (r > 2) door(b, x + 33, F - 15, 5, 6);
    else if (r > 1) b.stamp((t) => { for (const i of [28, 39]) t.ell(x + i, F - 17, 5, 5, (k, j) => THATCH[clamp(4 - ((j - F + 22) >> 1) - (k > x + i + 1 ? 1 : 0), 1, 4)]); });
    if (r > 2) b.stamp((t) => { for (const i of [21, 46]) t.ell(x + i, F - 16, 4, 4, (k, j) => THATCH[clamp(4 - ((j - F + 20) >> 1) - (k > x + i + 1 ? 1 : 0), 1, 4)]); });
    const beds = [[[2, -12, 19, 10], [27, -12, 19, 10]], [[0, -15, 23, 13], [25, -15, 23, 13]], [[-1, -17, 16, 15], [16, -17, 16, 15], [33, -17, 16, 15]]][r - 1];
    beds.forEach(([i, j, w, h], n) => wheat(b, x + i, F + j + 1, w, h, n));
    if (r > 1) b.stamp((t) => { for (let i = 1; i < 46; i += r > 2 ? 6 : 9) { t.rect(x + i, F - 1, 4, 2, LEAF[4]); t.rect(x + i + 1, F - 1, 2, 1, i % 2 ? FIRE[2] : CREAM[4]); } }, LEAF[0]);
  },
};
export function resourceSprite(kind, richness, frame = 0) {
  return frosty(`site${kind},${richness},${frame}`, () => {
    const b = new Pix(64, 72), x0 = 8, y0 = 38, F = y0 + 31;
    SITES[kind](b, richness, x0, F, frame);
    frost(b);
    const [ramp, k] = { iron: [RUST, 0.45], silver: [SCREE, 0], timber: [EARTH, 0], fertile: [LEAF, 0.75] }[kind];
    b.under(() => {
      for (let y = y0 - 2; y < 72; y++) for (let x = x0 - 4; x < x0 + 52; x++) {
        const d = Math.min(x - x0 + 4, y - y0 + 2, x0 + 51 - x, 71 - y) - noise(x / 5, y / 5, 50) * 8 + bayer(x, y) * 3;
        if (d > 0) b.set(x, y, drift(x, y) ?? mix((kind === 'silver' ? SCREE : EARTH)[noise(x / 6, y / 5, 51) + bayer(x, y) * 0.3 > 0.5 ? 3 : 2], ramp[2], k));
      }
    });
    return b.sprite(x0, y0);
  });
}

// ---------------------------------------------------------------- natureza
// lean: quantos pixels a copa pende para o lado do vento
// grow: tamanho da muda que rebrota no chão queimado, ao lado do toco; 1 é a árvore inteira
export function treeSprite(variant, lean = 0, grow = 1) {
  return frosty(`tree${variant} ${lean} ${grow}`, () => {
    const b = new Pix(24, 34), cx = 11, F = 30;
    const [h, hw, tiers, snow] = [[25, 8, 4, 0], [20, 8, 3, 0], [26, 8, 4, 1], [18, 7, 3, 1]][variant].map((v, i) => (i < 2 ? v * grow : i > 2 && grow < 1 ? 0 : v));
    b.rect(cx, F - 4, 2, 4, WOOD[2]); b.rect(cx + 1, F - 4, 1, 4, WOOD[1]);
    const step = (h - 3) / tiers;
    for (let t = tiers - 1; t >= 0; t--) {
      const top = F - h + t * step - 1, bot = F - h + (t + 1) * step + 1;
      const wide = hw * (0.45 + 0.55 * ((t + 1) / tiers));
      for (let y = Math.round(top); y <= bot; y++) {
        const v = (y - top) / (bot - top), w = Math.max(0.4, wide * v);
        for (let d = -Math.round(w); d <= Math.round(w); d++) {
          const edge = Math.abs(d) > w - 1;
          if (y >= bot - 1 && (d + t) % 3 === 0) continue;
          let i = d < -w * 0.35 ? 3 : d < w * 0.3 ? 2 : 1;
          if (v > 0.75) i--;
          if (rnd(d + 20, y, variant) > 0.8) i++;
          let c = PINE[clamp(i, 0, 4)];
          if (edge && d < 0 && v < 0.8) c = PINE[4];
          if (cold && v < 0.42 + rnd(d + 20, t, 3) * 0.4 && d < w * 0.75) c = SNOW[d < -1 ? 4 : d < 2 ? 3 : 1];
          else if (snow && v < 0.3 + rnd(d + 20, t, 3) * 0.4 && d < w * 0.6) c = SNOW[d < -1 ? 3 : d < 1 ? 2 : 0];
          b.set(cx + d + Math.round(lean * ((F - y) / 26) ** 1.5), y, c);
        }
      }
    }
    if (grow < 1) { b.rect(cx + 6, F - 4, 3, 4, WOOD[0]); b.set(cx + 6, F - 5, WOOD[0]); b.rect(cx + 6, F - 4, 1, 3, STONE[1]); }
    b.outline('#13212b');
    b.under(() => (grow < 1 ? ashes(b, cx, F, variant) : b.ell(cx + 2, F - 1, 7, 2.6, SHADOW)));
    return b.sprite(cx, F);
  });
}
// chão queimado em volta do pé
function ashes(b, cx, F, seed) {
  b.ell(cx + 3, F - 1, 9, 2.6, SHADOW);
  b.ell(cx + 1, F - 1, 9, 3.4, (x, y) => (rnd(x, y, seed) > 0.8 ? STONE[2] : rnd(x, y, seed) > 0.45 ? STONE[0] : WOOD[0]));
}

// árvore carbonizada: a mesma altura de treeSprite(variant), só tronco e galhos quebrados; hot: ainda em brasa
const SNAGS = [ // topo quebrado em relação ao pé e galhos [altura, dx, dy]
  { top: 21, tilt: 1, arms: [[8, -6, 4], [12, 6, 4], [16, -4, 3]] },
  { top: 16, tilt: -1, arms: [[7, 6, 4], [11, -5, 4]] },
  { top: 22, tilt: 0, arms: [[7, 5, 2], [11, -6, 5], [15, 5, 4], [18, -3, 2]] },
  { top: 13, tilt: 1, arms: [[6, -5, 3], [9, 5, 4]] },
];
export function charredSprite(variant, hot) {
  return frosty(`charred${variant} ${hot}`, () => {
    const b = new Pix(24, 34), cx = 11, F = 30, { top, tilt, arms } = SNAGS[variant];
    const lean = (h) => Math.round((tilt * h) / 12);
    for (const [h, dx, dy] of arms) { b.line(cx + lean(h), F - h, cx + lean(h) + dx, F - h - dy, WOOD[dx < 0 ? 1 : 0]); b.set(cx + lean(h) + dx, F - h - dy - 1, WOOD[0]); }
    for (let h = 0; h < top; h++) {
      const x = cx + lean(h), wide = h < 3 ? 4 : h < top * 0.6 ? 3 : 2;
      for (let i = 0; i < wide; i++) b.set(x - (h < 3 ? 1 : 0) + i, F - 1 - h, i ? WOOD[0] : rnd(h, variant, 4) > 0.3 ? STONE[1] : STONE[2]);
      if (hot && h < top * 0.7 && rnd(h, variant, 7) > 0.6) b.set(x + 1, F - 1 - h, FIRE[rnd(h, variant) > 0.5 ? 2 : 1]);
    }
    b.set(cx + lean(top), F - top - 1, WOOD[0]); // lasca do topo
    b.outline('#13212b');
    frost(b);
    b.under(() => {
      ashes(b, cx, F, variant);
      if (hot) for (let i = 0; i < 7; i++) b.set(cx - 6 + rnd(i, variant, 2) * 15, F - 3 + rnd(i, variant, 3) * 4, FIRE[i % 3 + 1]);
    });
    return b.sprite(cx, F);
  });
}

// bote amarrado na ponta da doca: sobe e desce com a água
function rowboat(b, x, y, f) {
  const bob = f % TOIL < 8 ? 0 : 1, wide = bob ? 9 : 8;
  b.rect(x - wide, y + 4, wide * 2, 1, SEA[5]);
  b.stamp((t) => {
    t.poly([[x - 8, y - 2 + bob], [x + 8, y - 2 + bob], [x + 5, y + 3 + bob], [x - 5, y + 3 + bob]], (i, j) => WOOD[j < y + bob - 1 ? 4 : j < y + bob + 1 ? 3 : 2]);
    t.rect(x - 5, y - 2 + bob, 11, 1, WOOD[0]); t.rect(x - 1, y - 2 + bob, 2, 1, WOOD[4]);
    t.line(x - 3, y - 4 + bob, x + 5, y + 1 + bob, CREAM[2]); // remo
  });
}
export function dockSprite(dx, dy, frame = 0) {
  return frosty(`dock${dx},${dy},${frame}`, () => {
    const b = new Pix(80, 88), X = 40, Y = 44, L = 34;
    const post = (x, y) => { b.rect(x, y - 5, 2, 8, WOOD[3]); b.rect(x + 1, y - 5, 1, 8, WOOD[1]); b.rect(x, y - 6, 2, 1, SNOW[3]); };
    if (dx) {
      const x0 = dx > 0 ? X - 5 : X - L, w = L + 6;
      for (let i = 2; i < w; i += 9) post(x0 + i, Y - 5);
      b.rect(x0, Y - 5, w, 10, (x, y) => ((x - x0) % 4 === 3 ? WOOD[1] : WOOD[(y === Y - 5 ? 4 : 3) - (rnd((x - x0) / 4, 1) > 0.65 ? 1 : 0)]));
      b.rect(x0, Y + 5, w, 2, WOOD[0]);
      for (let i = 2; i < w; i += 9) post(x0 + i, Y + 6);
      b.stamp((t) => barrel(t, X + dx * 24 - 2, Y + 2));
      torch(b, X + dx * 31, Y - 2, 9, frame);
    } else {
      const y0 = dy > 0 ? Y - 5 : Y - L, h = L + 6;
      for (let j = 6; j < h; j += 9) { post(X - 7, y0 + j); post(X + 6, y0 + j); }
      b.rect(X - 5, y0, 11, h, (x, y) => ((y - y0) % 4 === 3 ? WOOD[1] : WOOD[(x === X - 5 ? 4 : 3) - (rnd((y - y0) / 4, 1) > 0.65 ? 1 : 0)]));
      b.rect(X - 5, y0 + h, 11, 2, WOOD[0]);
      b.stamp((t) => barrel(t, X + 1, Y + dy * 24 + 2));
      torch(b, X - 4, Y + dy * 31 + 2, 9, frame);
    }
    b.outline();
    frost(b);
    b.under(() => (dx ? b.rect(X + (dx > 0 ? 6 : -L), Y + 8, L - 5, 3, SHADOW) : b.rect(X + 7, Y + (dy > 0 ? 6 : -L + 3), 3, L - 5, SHADOW)));
    if (dx) rowboat(b, X + dx * 26, Y + 16, frame); else rowboat(b, X + 19, Y + dy * 26, frame);
    return b.sprite(X, Y);
  });
}

// ---------------------------------------------------------------- tropas
const BODY = {
  axe: ['n.......n.', 'nn.hHh.nn.', '.nhHHhhn..', '.hHHhhhk..', '.GGGGGGg..', '.bSSeSeS..', '.bBSSSSS..', '.bBBBBBB..', 'FFCbBBCFf.', 'LCCCbCCCc.', 'LCCCCCCcc.', '.WWWGWWw..', 'LCCCCCCc..'],
  spear: ['.LLLC.....', 'LLCCk.....', '.C.hHh....', '..hHHhk...', '.hHHhhhk..', '.GGGGGGg..', '.bSSeSeS..', '.bBSSSSS..', 'cMbBBBBMm.', 'cLCbBBCCc.', 'cLCCbCCCc.', 'cWWWGWWw..', 'cLCCCCCc..'],
  bow: ['..CC......', '.LCCCc....', '.LCCCCCc..', 'LCCCCCCcc.', 'LCcccccCc.', 'CCcSeSeS..', '.CcSSSSS..', '.ccBBBBb..', '.CCcBBcCc.', '.QCCCCCQq.', '.QQCCCQQq.', '.WWWGWWw..', '.CCCCCcc..'],
  shield: ['..........', '...hHHh...', '..hHHhhk..', '.hHHhhhkk.', '.GGGGGGGg.', '.hSSeSeSh.', '.hBSSSSSh.', '.CbBBBBbc.', 'LCCbBBCCcc', 'LCCCbCCCcc', 'LCCCCCCCcc', '.WWWGWWWw.', 'LCCCCCCCcc'],
  dane: ['....hH....', '...hHHh...', '..hHHHhk..', '.hHHHhhhk.', '.kGGGGGGk.', '.bSGeGeG..', '.bBSSSSS..', 'LCBBBBBBc.', 'LCbBBBBbcc', 'LCCbBBbCcc', 'LCCCbCCCc.', '.WWWGWWw..', 'mMhMhMhm..'],
  // mais largo que os outros, com pele de urso nos ombros
  skadi: ['....hHHHhk..', '...hHHHHhhk.', '...GGGGGGGg.', '...bSSSeSeS.', '...bBSSSSSS.', '.FfbBBBBBBfF', 'FFFbBBBBBBFf', 'FfFfBBBBBfFf', 'LCCCbBBBbCcc', 'LCCCCbBbCCcc', 'LCCCCCbCCCcc', '.WWWWWGWWww.', 'LCCCCCCCCCcc'],
  // cota de malha, gola de pele e manto do clã, que manPix desce até os pés
  jarl: ['.....hG.....', '....hHGhk...', '...hHHGhhk..', '..hHHhGhhhk.', '..GGGGGGGGg.', '..bSSGeGeGG.', '.FbBSSSSSSF.', 'FFfBBBBBBBFF', 'FfFbBBBBBfFf', 'LCCMbBBBmMCc', 'LCCmMbBmMmcc', 'LCCWWWGWWwcc', 'LCCMmMmMmmcc'],
};
const LEGS = {
  idle: ['..PP.Pp...', '..PP.Pp...', '..OO.OOo..'],
  walk1: ['..PPPp....', '.PP..Pp...', '.OO...OO..'],
  walk2: ['...PPp....', '..PpPP....', '..OO.OO...'],
  attack: ['..PP.Pp...', '.PP...Pp..', '.OO...OO..'],
};

// Experiência à mostra no próprio desenho: chifres maiores, cortes e arma enfeitada. Calejado leva um corte e um
// enfeite; veterano, dois de cada. look (0 a 26, ver lookOf) sorteia o formato do chifre, os cortes e os enfeites.
// Encaixe dos chifres no elmo [linha, esquerda, direita] e cortes [rosto, peito], em pontos a partir do canto de BODY
const HORNS = [ // o da direita; o da esquerda é o espelho. Calejado e veterano
  [['..t', '.nt', 'nnm', 'nm.'], ['...t', '...t', '..nt', '.nnm', 'nnnm', 'nnm.']], // erguidos
  [['....t', '...nt', 'nnnnm', 'nnm..'], ['.....t', '....nt', '..nnnm', 'nnnnm.', 'nnm...']], // abertos
  [['.nn.', 'nmnt', 'n..t', '..t.'], ['.nnn.', 'nnmnn', 'nm..n', 'n..tn', '...t.']], // de carneiro
];
const MARKS = {
  axe: { horn: [2, 1, 7], face: [[3, 5], [3, 6], [4, 7]], chest: [7, 9] },
  spear: { horn: [4, 1, 7], face: [[3, 6], [3, 7], [4, 8]], chest: [5, 9] },
  bow: { horn: [2, 0, 8], face: [[4, 5], [4, 6], [5, 7]], chest: [5, 9] },
  shield: { horn: [3, 1, 8], face: [[3, 5], [3, 6], [4, 7]], chest: [2, 9] },
  dane: { horn: [3, 1, 8], face: [[4, 5], [4, 6], [5, 7]], chest: [6, 9] },
  skadi: { horn: [2, 3, 10], face: [[5, 3], [5, 4], [6, 5]], chest: [6, 9] },
};

// rank: no drakkar, quantas vezes ele foi alongado
export function unitSprite(type, owner, frame, flip, rank = 0, look = 0) {
  return memo(`${type},${owner},${frame},${flip ? 1 : 0},${rank},${look}`, () => {
    const [b, ax, ay] = (type === 'ship' ? shipPix : manPix)(type, clanRamp(owner), frame, rank, look);
    if (flip) b.flip();
    return b.sprite(flip ? b.w - 1 - ax : ax, ay);
  });
}

// ---------- holmgang ----------
// O jarl de perto, com escudo. pose: 'ready', 'high' e 'low' (golpe), 'up' e 'down' (escudo), 'won', 'hurt'. armed: ainda tem escudo
export const duelist = (owner, pose, armed, flip) => memo(`duelo,${owner},${pose},${armed},${flip}`, () => {
  const c = clanRamp(owner), b = new Pix(56, 44), ax = 24, F = 39, hit = pose === 'high' || pose === 'low', down = pose === 'hurt';
  const lean = hit ? 2 : pose === 'up' || pose === 'down' ? -1 : down ? -2 : 0, y = F - 16 + (down ? 1 : 0), x = ax - 7 + lean;
  const key = {
    h: STEEL[2], H: STEEL[4], k: STEEL[1], G: GOLD[3], g: GOLD[1], S: SKIN[2], e: INK, B: BEARD.jarl[2], b: BEARD.jarl[1], F: '#a58a6c', f: '#735a4b',
    C: c[2], c: c[1], L: c[3], W: WOOD[1], w: WOOD[0], M: STEEL[2], m: STEEL[1], P: '#5c5468', p: '#423c51', O: WOOD[2], o: WOOD[1],
  };
  for (let j = y + 11; j < F - 1; j++) b.rect(x - (hit ? 1 : 0), j, 11, 1, (i) => c[i < x + 1 ? 3 : i < x + 3 ? 2 : i > x + 9 ? 0 : 1]); // manto
  if (!down) b.art(ax - 5, F - 3, hit ? ['...PPPPPp...', '..PP...Ppp..', '.OOO....OOo.'] : ['..PP..Pp..', '.PP...Ppp.', '.OOo..OOo.'], key);
  if (down) { // cabeça baixa, um joelho no chão, o outro pé à frente e o manto caído para trás
    b.art(x, y + 7, BODY.jarl.slice(7), key);
    b.over((t) => t.art(x + 1, y + 1, BODY.jarl.slice(0, 7), key));
    b.over((t) => t.art(x - 3, F - 7, ['...LC............', '..LCCc...........', '..LCCc...........', '.LCCCc......PPPp.', '.LCCCc.....PPPPp.', 'LCCCcPPPp.....Pp.', 'LCCcOOPPp....OOOo'], key));
  } else b.art(x, y, BODY.jarl, key);
  const sword = (x0, y0, x1, y1) => b.over((t) => { // lâmina larga, guarda e pomo de ouro
    const n = Math.hypot(x1 - x0, y1 - y0), u = (x1 - x0) / n, v = (y1 - y0) / n, steep = Math.abs(v) > Math.abs(u);
    t.line(x0, y0, x1, y1, STEEL[4]);
    t.line(x0 + (steep ? 1 : 0), y0 + (steep ? 0 : 1), x1 - u * 2 + (steep ? 1 : 0), y1 - v * 2 + (steep ? 0 : 1), STEEL[2]);
    t.line(x0 - v * 2, y0 + u * 2, x0 + v * 2, y0 - u * 2, GOLD[3]);
    t.line(x0 - u, y0 - v, x0 - u * 2, y0 - v * 2, WOOD[3]); t.set(x0 - u * 3, y0 - v * 3, GOLD[2]);
    t.rect(Math.round(x0 - u * 2), Math.round(y0 - v * 2), 2, 2, SKIN[2]);
  });
  const guard = (cx, cy) => armed && b.over((t) => {
    shield(t, cx, cy, 5.2, c);
    for (let a = 0; a < 6.2; a += 0.785) t.set(cx + Math.cos(a) * 5, cy + Math.sin(a) * 5, STEEL[3]); // rebites do aro
  });
  if (pose === 'high') { guard(x + 1, y + 10); sword(x + 12, y + 3, x + 26, y + 2); }
  else if (pose === 'low') { guard(x + 1, y + 7); sword(x + 12, y + 11, x + 25, y + 13); }
  else if (pose === 'up') { sword(x, y + 10, x - 9, y + 13); guard(x + 11, y + 2); }
  else if (pose === 'down') { sword(x, y + 7, x - 7, y - 2); guard(x + 11, y + 12); }
  else if (pose === 'won') { guard(x + 1, y + 10); sword(x + 12, y + 3, x + 13, y - 12); }
  else if (down) { // apoiado na espada
    sword(x + 15, y + 9, x + 15, F);
    b.over((t) => t.art(x + 9, y + 7, ['....cS', '.CCCc.', 'CCcc..', 'cc....'], key)); b.set(x + 15, y + 7, SKIN[2]); // o braço liga o ombro à mão
  }
  else if (armed) { sword(x, y + 8, x - 4, y - 6); guard(x + 11, y + 8); }
  else sword(x + 10, y + 9, x + 15, y - 5); // sem escudo, a espada vai à frente do corpo
  b.outline();
  if (hit) b.under(() => { // rastro do golpe: de cima para baixo ou rente ao chão
    const [cx, cy, from, to] = pose === 'high' ? [x + 8, y + 8, -1.9, -0.35] : [x + 8, y + 7, 1.35, 0.4];
    const n = 40; for (let i = 0; i <= n; i++) for (const r of [17, 18, 19]) { const a = from + ((to - from) * i) / n; if (i > (r - 17) * 9) b.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9, r === 18 ? 0xddf2f6f2 : 0x88f2f6f2); }
  });
  b.under(() => b.ell(ax + 0.5, F, hit ? 10 : 8, 2, SHADOW));
  if (flip) b.flip();
  return b.sprite(flip ? b.w - 1 - ax : ax, F);
});

// escudo solto, para contar os que restam; split: quebrado ao meio
export const duelShield = (owner, split) => memo(`escudo,${owner},${split}`, () => {
  const b = new Pix(15, 14), c = clanRamp(owner);
  shield(b, 7, 7, 5.2, split ? [WOOD[1], WOOD[1], WOOD[1], WOOD[2]] : c, split ? [WOOD[0], WOOD[0], WOOD[1], WOOD[2]] : CREAM);
  if (split) { // rachado de cima a baixo
    const half = new Pix(15, 14);
    for (let y = 0; y < 14; y++) for (let x = 0; x < 15; x++) { const v = b.get(x, y), r = x > 7 + [0, 1, 0, -1][y & 3]; if (v) half.set(x + (r ? 1 : -1), y + (r ? 1 : 0), v); }
    b.d = half.d;
  }
  b.outline();
  return b.sprite(7, 7);
});

// O lugar do duelo: um manto preso ao chão, três sulcos em volta, varas de aveleira nos cantos e corda entre elas
export const ARENA = { w: 142, h: 64, left: 27, right: 115, top: 33, base: 57 };
export const arenaSprite = (doom) => memo('arena' + doom, () => {
  const { w, h, left: l, right: r, top: t, base: g } = ARENA, b = new Pix(w, h), cloth = CREAM;
  b.rect(0, 0, w, h, (x, y) => { const n = noise(x / 11, y / 8, 31) * 0.6 + noise(x / 4, y / 3, 32) * 0.4 + bayer(x, y) * 0.22; return LEAF[n < 0.36 ? 1 : n < 0.58 ? 2 : 3]; });
  for (let i = 0; i < 70; i++) { // tufos e flores
    const x = (hash2(i, 1, 33) * w) | 0, y = (hash2(i, 2, 33) * h) | 0;
    b.set(x, y, LEAF[4]); b.set(x + 1, y + 1, LEAF[0]); if (i % 9 === 0) b.set(x, y - 1, i % 2 ? CREAM[4] : GOLD[3]);
  }
  for (const k of [10, 6.5, 3]) { // sulcos cavados à mão, com a terra virada na beira
    const [x0, x1, y0, y1] = [l - k * 1.5, r + k * 1.5, t - k, g + k * 0.6], dig = (x, y) => { const j = noise(x / 3, y / 3, 35) > 0.55 ? 1 : 0; b.set(x + j, y + j, EARTH[0]); b.set(x + j, y + j + 1, EARTH[hash2(x | 0, y | 0, 36) > 0.5 ? 1 : 2]); };
    for (let x = x0; x <= x1; x++) { dig(x, y0); dig(x, y1); }
    for (let y = y0; y <= y1; y++) { dig(x0, y); dig(x1, y); }
  }
  b.rect(l, t, r - l, g - t, (x, y) => { const n = noise(x / 9, y / 4, 34) + bayer(x, y) * 0.3; return cloth[n < 0.3 ? 1 : n < 0.72 ? 2 : 3]; });
  b.rect(l, t, r - l, 1, cloth[4]); b.rect(l, g - 1, r - l, 1, cloth[0]);
  for (let x = l + 2; x < r - 2; x++) for (const y of [t + 2, g - 4]) b.set(x, y, FIRE[x % 4 < 2 ? 0 : 1]), x % 4 === 1 && b.set(x, y + 1, FIRE[0]); // barra tecida
  for (let y = t + 3; y < g - 4; y++) for (const x of [l + 2, r - 3]) b.set(x, y, FIRE[y % 4 < 2 ? 0 : 1]);
  for (const [x, y] of [[l, t], [r - 1, t], [l, g - 1], [r - 1, g - 1]]) b.stamp((s) => s.rect(x - 1, y - 1, 2, 2, WOOD[4])); // estacas que prendem o pano
  if (doom) b.d.forEach((v, i) => { const s = (k) => (v >> k) & 255; b.d[i] = (0xff000000 | (s(16) * 0.5) << 16 | (s(8) * 0.6) << 8 | Math.min(255, s(0) * 0.78 + 8)) >>> 0; });
  return b.sprite(0, 0);
});
// vara de aveleira, com a ponta cortada e uma fita
export const poleSprite = () => memo('aveleira', () => {
  const b = new Pix(9, 26);
  b.rect(4, 3, 1, 21, WOOD[4]); b.rect(5, 3, 1, 21, WOOD[2]); b.rect(4, 2, 2, 1, CREAM[3]);
  for (const [x, y, k] of [[6, 7, 4], [7, 6, 4], [3, 12, 4], [2, 11, 3]]) b.set(x, y, LEAF[k]);
  b.outline();
  b.under(() => b.ell(4.5, 24, 3, 1, SHADOW));
  return b.sprite(4, 24);
});

// cidadão: roupa de linho com faixa na cor do clã; look 0 enxada, 1 cesto, 2 picareta
const FOLK = [
  ['..hHHh....', '.hHHHHh...', '.hSSeSe...', '..SSSSS...', '..sSSS....', '.NnnnnNm..', '.nnnnnnm..', '.CCCCCCc..', '.nnnnnmm..'],
  ['..CCCC....', '.LCCCCc...', '.CSSeSe...', '.CSSSSS...', '..cSSS....', '.NnnnnNm..', '.nnnnnnm..', '.CCCCCCc..', '.nnnnnnmm.'],
];
export function folkSprite(owner, look, frame, flip) {
  return memo(`folk,${owner},${look},${frame},${flip ? 1 : 0}`, () => {
    const b = new Pix(26, 26), ax = 12, F = 22, c = clanRamp(owner), y = F - 12 + (frame === 'walk1' ? -1 : 0);
    b.art(ax - 5, F - 3, LEGS[frame], { P: '#5c5468', p: '#423c51', O: WOOD[2], o: WOOD[1] });
    b.art(ax - 5, y, FOLK[look === 1 ? 1 : 0], { h: WOOD[look ? 1 : 3], H: WOOD[look ? 2 : 4], S: SKIN[2], s: SKIN[1], e: INK, N: CREAM[3], n: CREAM[2], m: CREAM[0], C: c[2], c: c[1], L: c[3] });
    if (look === 1) { b.rect(ax + 1, y + 6, 6, 4, WOOD[3]); b.rect(ax + 1, y + 6, 6, 1, WOOD[4]); b.rect(ax + 2, y + 5, 4, 1, GOLD[3]); }
    else { b.line(ax + 4, y + 9, ax + 4, y + 1, WOOD[4]); b.rect(ax + (look ? 2 : 4), y, look ? 5 : 3, 1, STEEL[3]); }
    b.outline();
    if (flip) b.flip();
    return b.sprite(flip ? b.w - 1 - ax : ax, F);
  });
}

// pinta o calor das labaredas (flames.js) com as cores de fogo do jogo; reaproveita a mesma tela
export function flameSprite(f) {
  if (!f.sprite) {
    f.pix = new Pix(f.w, f.h);
    f.sprite = f.pix.sprite(f.ax, f.ay);
    f.img = new ImageData(new Uint8ClampedArray(f.pix.d.buffer), f.w, f.h);
  }
  const { heat, pix: { d } } = f;
  for (let i = 0; i < heat.length; i++) d[i] = heat[i] < 3 ? 0 : rgba(FIRE[heat[i] < 8 ? 0 : heat[i] < 14 ? 1 : heat[i] < 21 ? 2 : heat[i] < 29 ? 3 : 4]);
  f.sprite.canvas.getContext('2d').putImageData(f.img, 0, 0);
  return f.sprite;
}

// mancha de sangue no chão; as grandes são poças de quem morreu
export function stainSprite(big, look) {
  return memo(`stain${big ? 1 : 0},${look}`, () => {
    const b = new Pix(26, 16), n = big ? 5 : 2;
    const tone = (x, y) => ['#5a1620', '#7a1c24', '#8f2529'][Math.floor(rnd(x + look * 31, y) * 3)];
    for (let i = 0; i < n; i++) {
      const a = rnd(look, i) * 6.28, d = big ? rnd(i, look + 9) * 5 : 2, s = big ? 2 + rnd(look + i, 3) * 2.4 : 1.2;
      b.ell(13 + Math.cos(a) * d, 8 + Math.sin(a) * d * 0.5, s, s * 0.6, tone);
    }
    for (let i = 0; i < n + 2; i++) b.set(13 + (rnd(look, i + 40) - 0.5) * (big ? 24 : 12), 8 + (rnd(i + 40, look) - 0.5) * (big ? 13 : 7), tone);
    return b.sprite(13, 8);
  });
}

function manPix(type, c, frame, rank, look) {
  const has = (n, i) => (rank === 2 ? i !== n % 3 : rank === 1 && i === n % 3);
  const cut = (i) => has(Math.floor(look / 3), i), gilt = (i) => has(Math.floor(look / 9), i);
  const wrap = gilt(0), inlay = gilt(1), ribbon = gilt(2); // cabo com voltas de ouro, lâmina dourada, fitas do clã
  const haft = (x, y) => (wrap && (y + (x >> 1)) % 4 < 2 ? GOLD[3] : WOOD[4]);
  const edge = inlay ? GOLD[3] : STEEL[2];
  let neck; // onde a lâmina encontra o cabo: dali pendem as fitas
  const b = new Pix(38, 32), ax = 18, F = 28, hit = frame === 'attack', aiming = hit || frame === 'draw1' || frame === 'draw2' || frame === 'loose';
  const beard = BEARD[type];
  const key = {
    n: rank ? null : CREAM[3], h: STEEL[2], H: STEEL[4], k: STEEL[1], G: GOLD[3], g: GOLD[1], S: SKIN[2], e: INK, B: beard[2], b: beard[1],
    F: '#a58a6c', f: '#735a4b', C: c[2], c: c[1], L: c[3], W: WOOD[1], w: WOOD[0], M: STEEL[2], m: STEEL[1], Q: WOOD[3], q: WOOD[1],
    P: '#5c5468', p: '#423c51', O: WOOD[2], o: WOOD[1],
  };
  const bob = frame === 'walk1' ? -1 : 0, lean = hit ? 1 : 0;
  const x = ax - 5, y = F - 16 + bob;
  const chief = type === 'jarl';
  if (chief) for (let j = y + 11; j < F - 1; j++) b.rect(x - 2 + lean, j, 11, 1, (i) => c[i < x - 1 + lean ? 3 : i < x + 1 + lean ? 2 : i > x + 7 ? 0 : 1]); // forro do manto, atrás das pernas
  b.art(x, F - 3, LEGS[aiming ? 'attack' : frame], key);
  if (type === 'bow' || type === 'skadi') { // aljava
    b.rect(x - 1 + lean, y + 7, 2, 6, WOOD[3]); b.rect(x - 1 + lean, y + 5, 1, 2, CREAM[4]); b.set(x + lean, y + 6, c[3]);
  }
  const bx0 = x + lean - (type === 'skadi' || chief ? 2 : 0), marks = MARKS[type];
  b.art(bx0, y, BODY[type], key);
  if (rank) {
    if (cut(0)) for (const [i, j] of marks.face) b.set(bx0 + i, y + j, FIRE[0]);
  }
  const bare = b.d.slice(); // sem a arma, para o chifre saber onde a cobre
  const hx = ax + 5 + lean, hy = y + 10;
  if (type === 'axe') {
    if (hit) {
      neck = [hx + 3, hy + 1];
      b.line(hx - 1, hy, hx + 6, hy - 1, haft);
      b.art(hx + 4, hy - 1, ['kHk', 'HHH', 'HHH', '.H.'], { H: STEEL[4], k: edge });
    } else {
      neck = [hx + 1, hy - 5];
      b.line(hx, hy + 3, hx + 1, hy - 9, haft);
      b.art(hx + 1, hy - 10, ['.HH.', 'hHHH', 'hHHH', '.HH.', '..H.'], { H: STEEL[4], h: edge });
    }
    shield(b, x + 1 + lean, y + 11, 3.6, c);
  } else if (type === 'shield') { // machadinha atrás, escudo cobrindo quase o corpo todo
    if (hit) { neck = [hx + 3, hy - 1]; b.line(hx - 1, hy - 1, hx + 5, hy - 2, haft); b.art(hx + 4, hy - 3, ['HH', 'HH', 'hH', '.h'], { H: STEEL[4], h: edge }); }
    else { const out = rank && rank + 2; neck = [x - 2 - out, y + 4]; b.line(x, hy + 3, x - 1 - out, y + 2, haft); b.art(x - 4 - out, y, ['HHh', 'HHh', 'Hh.'], { H: STEEL[4], h: edge }); } // o machado abre espaço para o chifre
    shield(b, x + 6 + lean * 2, y + 11, 5.2, c);
  } else if (type === 'dane') { // cabo longo nas duas mãos, sem escudo
    if (hit) {
      neck = [hx + 5, hy];
      b.line(hx - 6, hy + 2, hx + 9, hy - 2, haft);
      b.art(hx + 7, hy - 3, ['.hHh..', 'hHHHh.', 'HHHHHH', 'HHHHHH', '.HHHH.'], { H: STEEL[4], h: edge });
    } else {
      neck = [hx + 3, y];
      b.line(hx - 4, F - 3, hx + 3, y - 5, haft);
      b.art(hx + 3, y - 7, ['..HH.', 'hHHHH', 'hHHHH', 'hHHHH', '..HHH', '...H.'], { H: STEEL[4], h: edge });
    }
    b.set(hx - 3, hy + 2, SKIN[2]);
  } else if (type === 'spear') {
    if (hit) {
      neck = [ax + 11, hy];
      b.line(ax - 7, hy + 1, ax + 14, hy - 2, haft);
      b.art(ax + 13, hy - 4, ['HH..', 'HHHH', 'hh..'], { H: STEEL[4], h: edge });
    } else {
      neck = [hx + 2, y - 2];
      b.line(hx + 1, F - 1, hx + 1, y - 3, haft);
      b.art(hx, y - 8, ['.H.', '.H.', 'HHh', 'HHh', '.h.', 'LLL'], { H: STEEL[4], h: edge, L: c[3] });
    }
  } else if (chief) { // estandarte na mão de trás, espada na da frente
    const px = x - 3 + lean, top = y - 9, sway = { walk1: 1, walk2: -1 }[frame] ?? 0;
    b.over((t) => {
      t.line(px, F - 1, px, top, WOOD[4]); t.set(px, top - 1, GOLD[4]); t.set(px, top, GOLD[3]);
      for (let i = 1; i < 10; i++) for (let j = 0, dy = i > 3 ? Math.round(Math.sin(i * 0.8 + sway) * 0.7) : 0; j < 9 - Math.round((i * i) / 14); j++) {
        const hem = j === 8 - Math.round((i * i) / 14);
        t.set(px - i, top + 1 + j + dy, hem ? GOLD[3] : c[j === 0 ? 3 : i % 4 === 3 ? 1 : 2]);
      }
      t.art(px - 6, top + 2, ['.N..', 'NNN.', '.NNN', '.N..'], { N: CREAM[4] });
    });
    b.set(px, hy, SKIN[2]); b.set(px, hy - 1, SKIN[2]);
    if (hit) { b.line(hx + 1, hy, hx + 10, hy - 2, STEEL[4]); b.line(hx + 1, hy + 1, hx + 9, hy - 1, STEEL[2]); b.rect(hx + 1, hy - 2, 1, 4, GOLD[3]); }
    else { b.rect(hx + 1, hy - 11, 1, 9, STEEL[4]); b.rect(hx + 2, hy - 10, 1, 8, STEEL[2]); b.rect(hx, hy - 2, 4, 1, GOLD[3]); b.rect(hx + 1, hy + 1, 2, 1, GOLD[2]); }
  } else if (type === 'skadi') { // arco de teixo maior que ele; puxado, as pontas vergam e a corda vai até o queixo
    const [pull, bend, tall] = { draw1: [4, 6, 11], draw2: [9, 8, 10], attack: [14, 10, 9] }[frame] ?? [0, 5, 11];
    const aim = pull > 0 || frame === 'loose', grip = ax + (aim ? 12 : 11) + lean, my = y + 6, tip = grip - bend, nock = tip - Math.max(0, pull - bend + 5);
    if (aim) { // braço da frente esticado, cotovelo de trás para fora
      b.rect(ax + 3, my + 1, grip - ax - 3, 2, c[2]); b.rect(ax + 3, my + 2, grip - ax - 3, 1, c[1]);
      if (pull > 5 || frame === 'loose') { b.rect(ax - 8, my, 7, 3, c[2]); b.rect(ax - 8, my + 2, 7, 1, c[1]); }
    }
    const limb = (j) => Math.round(grip - bend * (j / tall) ** 2);
    for (let j = -tall; j < tall; j++) for (const [o, k] of [[0, 4], [-1, 2]]) b.line(limb(j) + o, my + j, limb(j + 1) + o, my + j + 1, inlay && Math.abs(j + 0.5) > tall - 3 ? GOLD[k] : wrap && Math.abs(j) % 4 === 3 ? GOLD[3] : WOOD[Math.abs(j) < 2 ? 1 : k]);
    neck = [grip + 1, my + 3];
    b.line(tip, my - tall, nock, my, CREAM[3]); b.line(nock, my, tip, my + tall, CREAM[3]);
    if (pull) { // flecha comprida
      b.line(nock, my, grip + 3, my, CREAM[4]); b.rect(nock + 1, my - 1, 3, 1, c[3]); b.rect(nock + 1, my + 1, 3, 1, c[3]);
      b.art(grip + 3, my - 1, ['H..', 'HHH', 'H..'], { H: STEEL[4] });
      b.rect(nock - 1, my, 2, 2, SKIN[2]);
    } else if (aim) b.rect(ax - 2, my, 2, 2, SKIN[2]);
    b.rect(grip - 1, my + (pull ? 1 : 0), 2, 2, SKIN[2]);
  } else {
    const bx = hx + 1, pull = hit ? 4 : 0;
    for (let j = -7; j <= 7; j++) b.set(bx + Math.round(4 * Math.sqrt(1 - (j / 7.4) ** 2)), hy - 1 + j, inlay && Math.abs(j) > 4 ? GOLD[3] : wrap && Math.abs(j) % 3 === 2 ? GOLD[3] : WOOD[Math.abs(j) < 2 ? 2 : 4]);
    neck = [bx + 4, hy + 1];
    b.line(bx, hy - 7, bx - pull, hy - 1, CREAM[3]); b.line(bx - pull, hy - 1, bx, hy + 5, CREAM[3]);
    if (hit) { b.line(bx - 4, hy - 1, bx + 5, hy - 1, CREAM[4]); b.set(bx + 6, hy - 1, STEEL[4]); b.set(bx + 5, hy - 2, STEEL[2]); b.set(bx + 5, hy, STEEL[2]); }
  }
  if (type !== 'skadi') b.set(hx - (type === 'bow' && hit ? 3 : 0), hy, SKIN[2]);
  if (type !== 'skadi') b.set(hx, hy - (type === 'bow' ? 1 : 0), SKIN[2]);
  if (rank) { // o chifre passa na frente da arma, com contorno só sobre ela: no elmo ele nasce sem emenda
    const horn = HORNS[look % 3][rank - 1], [row, left, right] = marks.horn, bone = { n: CREAM[3], m: CREAM[1], t: CREAM[4] };
    const top = y + row - horn.length + 1, n = horn[0].length, h = new Pix(b.w, b.h);
    h.art(bx0 + right, top, horn, bone);
    h.art(bx0 + left - n + 1, top, horn.map((r) => [...r].reverse().join('')), bone);
    if (rank === 2) for (const px of [left, right]) h.set(bx0 + px, y + row, GOLD[3]);
    const own = h.d.slice();
    h.outline();
    h.d.forEach((v, i) => { if (own[i] || (v && b.d[i] !== bare[i])) b.d[i] = v; });
  }
  const gash = (gx, gy, n) => { for (let i = 0; i < n; i++) { b.set(gx - i, gy + i, INK); b.set(gx - i + 1, gy + i, CREAM[4]); } };
  if (cut(1)) gash(bx0 + marks.chest[0], y + marks.chest[1], 3);
  // golpe no escudo; quem não tem escudo leva uma atadura no braço
  if (cut(2)) {
    if (type === 'shield') gash(x + 8 + lean * 2, y + 8, 6);
    else if (type === 'axe') gash(x + 2 + lean, y + 9, 4);
    else { b.rect(bx0 + (type === 'skadi' ? 0 : 1), y + 9, 2, 2, CREAM[4]); b.set(bx0 + (type === 'skadi' ? 1 : 2), y + 10, FIRE[0]); }
  }
  if (ribbon) for (const [i, j, k] of [[0, 0, 4], [0, 1, 3], [1, 1, 3], [0, 2, 2], [1, 2, 3], [1, 3, 2]]) b.set(neck[0] + i, neck[1] + j, c[k]);
  b.outline();
  if (hit && (type === 'axe' || type === 'dane' || chief)) b.under(() => { // rastro do golpe
    for (let a = -1.35; a < 0.1; a += 0.05) for (const r of [10, 11]) b.set(ax + 3 + Math.cos(a) * r, hy + 1 + Math.sin(a) * r, r === 10 ? 0x99f2f6f2 : 0xddf2f6f2);
  });
  b.under(() => b.ell(ax + 0.5, F, 7, 2, SHADOW));
  return [b, ax, F];
}

const PROW = ['...GG....', '..hhhh...', '.hhehhhh.', '.hhhhhhhH', 'dhhd..tt.', 'dhhhHH...', 'dhhd.....', 'dhhd.....'];
export const STRETCH = 5; // pixels a mais em cada ponta do drakkar a cada alongada
function shipPix(type, c, frame, long) {
  const E = STRETCH * long, n = 6 + Math.round((2 * E) / 7); // n: escudos no costado
  const b = new Pix(72 + 2 * E, 64), X = 36 + E, WL = 50;
  const step = { idle: 0, walk1: 1, walk2: -1, attack: 0 }[frame], bob = frame === 'walk2' ? 1 : 0;
  const G = WL - 9 + bob; // borda do casco no meio
  const rail = (x) => { const u = (x - X) / (24 + E); return Math.round(G - 2.5 * u * u - 9 * Math.max(0, Math.abs(u) - 0.72) ** 1.3 * 4); };
  const keel = (x) => { const u = Math.abs(x - X) / (25 + E); return Math.round(WL + 2 + bob - 15 * u ** 3.6); };
  b.line(X, G - 3, X, 9 + bob, WOOD[2]); b.line(X + 1, G - 3, X + 1, 9 + bob, WOOD[1]);
  // tripulação atrás dos escudos
  for (let i = 0; i < n - 1; i++) {
    const x = X - 1 + Math.round((i - (n - 2) / 2) * 7), y = G - 6 - (frame === 'attack' ? 2 : 0);
    b.rect(x, y, 4, 2, STEEL[2]); b.rect(x + 1, y - 1, 2, 1, STEEL[4]); b.rect(x, y + 2, 4, 2, SKIN[2]); b.rect(x, y + 4, 4, 3, BEARD.axe[1]);
    if (frame === 'attack') { b.line(x + 5, y - 2, x + 6, y + 1, WOOD[4]); b.line(x + 6, y + 1, x + 5, y + 4, WOOD[4]); b.rect(x + 4, y + 1, 3, 1, CREAM[4]); }
  }
  // vela quadrada, estufada pelo vento
  const sx = X - 14 - 2 * long, sw = 29 + 4 * long, top = 13 + bob, full = 2 + step;
  for (let i = 0; i < sw; i++) {
    const u = i / (sw - 1) * 2 - 1, bot = top + 19 + Math.round((1 - u * u) * (2.5 + step * 0.8));
    for (let y = top; y <= bot; y++) {
      const v = (y - top) / 22, px = sx + i + Math.round(Math.sin(v * Math.PI) * full);
      const band = Math.floor(i / 5) % 2 === 0;
      let k = 3 - (v > 0.78 ? 1 : 0) - (i > sw - 6 ? 1 : 0) - (y === bot ? 1 : 0) + (v > 0.2 && v < 0.5 && i > 3 && i < 12 ? 1 : 0);
      b.set(px, y, (band ? c : CREAM)[clamp(band ? k - 1 : k, 0, 4)]);
    }
  }
  b.rect(sx - 2, top - 2, sw + 4, 2, WOOD[3]); b.rect(sx - 2, top - 2, sw + 4, 1, WOOD[4]);
  for (let i = 0; i < 9; i++) b.rect(X - 1 - i, 5 + bob + Math.round(Math.sin(i * 0.8 + step) * 0.8), 1, i > 5 ? 2 : 4, c[i % 4 === 3 ? 1 : 3]);
  b.set(X, 4 + bob, GOLD[3]); b.rect(X, 5 + bob, 1, 6, WOOD[3]);
  // casco trincado
  for (let x = X - 25 - E; x <= X + 25 + E; x++) for (let y = rail(x); y <= keel(x); y++) {
    const k = y - rail(x);
    b.set(x, y, WOOD[k === 0 ? 4 : k % 3 === 0 ? 1 : k < 3 ? 3 : y > WL - 1 ? 1 : 2]);
  }
  // proa e popa
  for (let y = 0; y < 12; y++) { const s = Math.round(Math.sin(y / 11 * Math.PI) * 1.6); b.rect(X + E + 23 + s, G - 21 + y, 3, 1, (x) => WOOD[4 - (x - X - E - 23 - s)]); }
  b.art(X + E + 21, G - 28, PROW, { G: GOLD[3], h: WOOD[4], H: CREAM[4], d: WOOD[2], e: FIRE[1], t: FIRE[1] });
  for (let y = 0; y < 14; y++) { const s = Math.round(Math.sin(y / 13 * Math.PI) * 1.6); b.rect(X - E - 25 - s, G - 23 + y, 3, 1, (x) => WOOD[4 - (x - X + E + 25 + s)]); }
  b.art(X - E - 26, G - 27, ['.hhh..', 'hh.hh.', 'hd..h.', '.hd...', '.hhd..'], { h: WOOD[4], d: WOOD[2] });
  for (let i = 0, m = (n - 1) / 2; i < n; i++) shield(b, X + Math.round((i - m) * 7 + 0.5), G + 1 - Math.round(((i - m) / m) ** 2 * 1.5), 2.9, i % 2 ? CREAM : c, i % 2 ? c : CREAM);
  for (let i = 0; i < n; i++) b.line(X + 4 - 3 * n + i * 6, G + 6, X + 1 - 3 * n + i * 6 + step * 4, WL + 6, WOOD[4]);
  b.outline();
  b.under(() => {
    b.ell(X, WL + 3, 27 + E, 4, SHADOW);
    for (let x = X - 27 - E; x < X + 28 + E; x++) if (rnd(x + step * 3, 2) > 0.3) b.set(x, keel(clamp(x, X - 24 - E, X + 24 + E)) + 2 + (rnd(x, step + 5) > 0.5 ? 1 : 0), FOAM);
  });
  return [b, X, WL];
}

// ---------------------------------------------------------------- ícones 16x16
const speaker = (b) => { b.rect(2, 6, 3, 5, STEEL[2]); b.poly([[5, 6], [9, 2], [9, 14], [5, 10]], (x) => STEEL[x < 7 ? 3 : 4]); };
const blade = (b, x0, y0, x1, y1) => { b.line(x0, y0, x1, y1, STEEL[4]); b.line(x0 + 1, y0, x1 + 1, y1, STEEL[2]); };
// machado de meia-lua, com o punho enrolado em couro vermelho
const AXE = ['..........wd.ee.', '..........wdmle.', '.........kkkmle.', '.........kkkmle.', '........wdkkmle.', '.......wd...mle.', '.......wd....ee.', '......wd........', '.....wd.........', '....rR..........', '....rR..........', '...rR...........', '..wd............', '..wd............'];
// o mesmo, menor, para caber no escudo da aliança
const HATCHET = ['.......w.ee.', '.......wkmle', '......kkkmle', '......wd.mle', '.....wd..ee.', '....wd......', '...wd.......', '..rR........', '..rR........', '.wd.........'];
// dois machados cruzados; o de trás é o espelho, um tom mais escuro
const crossed = (b, axe, x, y) => {
  for (const n of [1, 0]) b.over((t) => {
    t.art(x, y, axe, { w: WOOD[4 - n], d: WOOD[2 - n], k: STEEL[1 - n], m: STEEL[2 - n], l: STEEL[3 - n], e: STEEL[4 - n], r: FIRE[1], R: FIRE[0] });
    if (n) t.flip();
  });
};
const ICONS = {
  floe(b) { // placa de gelo rachada sobre a água
    b.rect(1, 11, 14, 3, (x, y) => SEA[y === 11 ? 4 : 3]);
    b.poly([[2, 5], [6, 2], [13, 3], [14, 8], [9, 11], [3, 10]], (x, y) => SNOW[y > 8 ? 1 : x + y < 11 ? 4 : 3]);
    for (const [x, y] of [[9, 3], [8, 4], [8, 5], [7, 6], [8, 7], [9, 8], [9, 9], [6, 7], [5, 8]]) b.set(x, y, SEA[3]);
  },
  chart(b) { // mapa enrolado com uma ilha e a rota
    b.rect(2, 3, 12, 10, (x, y) => CREAM[y === 3 ? 4 : 3]); for (const x of [1, 13]) { b.rect(x, 2, 2, 12, CREAM[2]); b.rect(x, 2, 1, 12, CREAM[4]); }
    b.ell(6.5, 8.5, 2.6, 2.2, LEAF[3]); b.set(5, 8, LEAF[4]); for (const [x, y] of [[9, 7], [10, 6], [11, 5], [12, 5], [11, 9], [12, 10], [12, 8], [11, 10]]) b.set(x, y, FIRE[1]);
  },
  silver(b) {
    b.ell(7.5, 8.5, 6.4, 6.4, STEEL[0]); b.ell(7.5, 7.5, 6.4, 6.4, STEEL[1]); b.ell(7.5, 7.5, 5.4, 5.4, (x, y) => STEEL[x + y < 13 ? 4 : 3]);
    b.rect(7, 4, 1, 8, STEEL[0]); b.line(8, 4, 10, 6, STEEL[0]); b.line(8, 7, 10, 9, STEEL[0]);
  },
  pop(b) { b.art(3, 1, ['...hHh...', '..hHHhk..', '.hHHhhhk.', '.GGGGGGg.', '.bSSeSeS.', '.bBSSSSS.', '.bBBBBBB.', '..bBBBb..', '.CCbBCCc.', 'CCCCbCCCc', 'CCCCCCCCc', 'CCCCCCCcc'], { h: STEEL[2], H: STEEL[4], k: STEEL[1], G: GOLD[3], g: GOLD[1], S: SKIN[2], e: INK, B: BEARD.axe[2], b: BEARD.axe[1], C: SLATE[3], c: SLATE[1] }); },
  town(b) { gableHouse(b, 7, 14, 6, 5, 6, 3, mat(CREAM, 'flat'), roofOf(THATCH, 'thatch')); b.rect(6, 10, 3, 4, WOOD[0]); },
  eco(b) { b.art(2, 2, ['.....W.....', '..W.WyW.W..', '.WyW.o.WyW.', '..o.WyW.o..', '.WyW.o.WyW.', '..o.WyW.o..', '..oo.o.oo..', '...ooooo...', '...RRRRR...', '...yoyoy...', '..yo.o.oy..'], { W: THATCH[4], y: THATCH[3], o: THATCH[1], R: FIRE[1] }); },
  mil(b) { blade(b, 2, 2, 11, 11); blade(b, 12, 2, 3, 11); for (const [x, y, d] of [[10, 12, 1], [4, 12, -1]]) { b.line(x - 2 * d + (d > 0 ? 0 : 0), y + 1, x + 2 * d, y - 3, GOLD[3]); b.line(x + d, y, x + 3 * d, y + 2, WOOD[3]); } },
  def(b) { b.poly([[2, 2], [13, 2], [13, 8], [8, 14], [7, 14], [2, 8]], (x) => (x < 8 ? SLATE[4] : SLATE[2])); b.rect(7, 2, 2, 12, GOLD[3]); b.rect(2, 6, 12, 2, GOLD[2]); },
  axe(b) { b.rect(5, 1, 1, 14, WOOD[4]); b.rect(6, 1, 1, 14, WOOD[2]); b.poly([[7, 4], [11, 1], [13, 1], [14, 6], [13, 11], [11, 11], [10, 8], [7, 7]], (x) => STEEL[x > 11 ? 4 : x > 8 ? 2 : 1]); b.rect(4, 4, 1, 4, STEEL[1]); },
  spear(b) { b.line(2, 14, 10, 6, WOOD[4]); b.line(3, 14, 11, 6, WOOD[2]); b.poly([[14, 1], [14, 5], [11, 8], [8, 5], [11, 2]], (x, y) => STEEL[x + y > 16 ? 2 : 4]); b.line(7, 7, 9, 9, FIRE[1]); },
  bow(b) { for (let a = -1.45; a <= 1.45; a += 0.05) { b.set(5 + Math.cos(a) * 7, 7.5 + Math.sin(a) * 6.6, WOOD[4]); b.set(4 + Math.cos(a) * 7, 7.5 + Math.sin(a) * 6.6, WOOD[2]); } b.line(5, 1, 5, 14, CREAM[3]); b.line(1, 7, 14, 7, CREAM[4]); b.rect(1, 6, 2, 3, FIRE[1]); b.rect(13, 6, 1, 3, STEEL[3]); },
  dane(b) { b.line(2, 15, 8, 1, WOOD[4]); b.line(3, 15, 9, 1, WOOD[2]); b.poly([[8, 4], [12, 0], [15, 1], [15, 11], [12, 11], [7, 7]], (x) => STEEL[x > 13 ? 4 : x > 10 ? 3 : 1]); b.rect(9, 5, 2, 1, GOLD[3]); },
  shield(b) { b.ell(7.5, 7.5, 7, 7, WOOD[1]); b.ell(7.5, 7.5, 6, 6, (x, y) => ((x < 8) === (y < 8) ? CREAM[3] : FIRE[0])); b.ell(7.5, 7.5, 2.4, 2.4, STEEL[1]); b.ell(7, 7, 1.4, 1.4, STEEL[4]); },
  skadi(b) { for (let a = -1.5; a <= 1.5; a += 0.04) for (const [r, k] of [[9, 4], [8, 3], [7, 1]]) b.set(2 + Math.cos(a) * r, 7.5 + Math.sin(a) * 7.6, WOOD[k]); b.line(2, 0, 2, 15, CREAM[3]); b.line(0, 7, 15, 7, CREAM[4]); b.poly([[12, 4], [15, 7], [12, 11]], STEEL[4]); b.rect(9, 5, 2, 5, GOLD[3]); },
  jarl(b) { // elmo com crista, aro e nasal de ouro
    b.art(2, 1, ['.....GG.....', '....HGGk....', '...HHGGhk...', '..HHhGGhhk..', '.HHhhGGhhhk.', '.HHhhGGhhhk.', 'HHhhhGGhhhkk', 'GGGGGGGGGGGG', 'gggggGGggggg', 'Hh...GG...hk', 'Hh...GG...hk', 'Hhh..GG..hhk', '.hh..gg..hk.', '..h......k..'], { h: STEEL[2], H: STEEL[4], k: STEEL[1], G: GOLD[3], g: GOLD[1] });
  },
  ship(b) { b.rect(4, 2, 8, 6, (x) => (((x / 2) | 0) % 2 ? CREAM[3] : FIRE[1])); b.rect(7, 1, 1, 10, WOOD[3]); b.poly([[1, 9], [14, 9], [11, 13], [4, 13]], (x, y) => WOOD[y < 10 ? 4 : 3 - (y % 2)]); b.rect(1, 6, 2, 4, WOOD[4]); b.rect(13, 5, 2, 5, WOOD[4]); },
  attack(b) { blade(b, 13, 1, 5, 9); b.line(12, 1, 5, 8, STEEL[3]); b.line(2, 7, 8, 13, GOLD[3]); b.line(4, 11, 1, 14, WOOD[3]); },
  stop(b) { b.poly([[5, 1], [10, 1], [14, 5], [14, 10], [10, 14], [5, 14], [1, 10], [1, 5]], (x, y) => FIRE[x + y < 12 ? 1 : 0]); b.rect(4, 7, 8, 2, CREAM[4]); },
  unload(b) { b.rect(7, 1, 3, 6, LEAF[4]); b.poly([[4, 6], [12, 6], [8, 11]], LEAF[4]); b.rect(1, 11, 14, 3, (x, y) => BEACH[y === 11 ? 4 : 2]); },
  time(b) { b.rect(3, 1, 10, 2, WOOD[4]); b.rect(3, 13, 10, 2, WOOD[3]); b.poly([[4, 3], [11, 3], [8, 8], [11, 12], [4, 12], [7, 8]], SNOW[2]); b.poly([[6, 5], [10, 5], [8, 8]], THATCH[3]); b.rect(5, 11, 6, 2, THATCH[3]); b.rect(7, 8, 1, 4, THATCH[4]); },
  sound(b) { speaker(b); for (const r of [3, 6]) for (let a = -0.8; a <= 0.8; a += 0.1) b.set(8 + Math.cos(a) * r, 8 + Math.sin(a) * r, GOLD[3]); },
  mute(b) { speaker(b); b.line(11, 5, 14, 11, FIRE[1]); b.line(14, 5, 11, 11, FIRE[1]); },
  iron(b) { pile(b, 7, 14, 7, RUST, 3); b.stamp((t) => { t.line(3, 12, 11, 4, WOOD[4]); t.line(4, 12, 12, 4, WOOD[2]); t.line(6, 1, 11, 2, STEEL[4]); t.line(11, 2, 14, 5, STEEL[4]); t.line(14, 5, 14, 9, STEEL[2]); t.line(6, 2, 10, 3, STEEL[2]); t.line(12, 4, 13, 8, STEEL[2]); }); },
  timber(b) { for (const [x, y] of [[4, 11], [11, 11], [7.5, 5]]) b.stamp((t) => { t.ell(x, y, 3.2, 3.2, WOOD[2]); t.ell(x, y, 2.3, 2.3, THATCH[4]); t.ell(x, y, 1.2, 1.2, THATCH[2]); t.set(x, y, WOOD[1]); }); },
  fertile(b) { b.poly([[1, 11], [15, 11], [15, 15], [1, 15]], (x, y) => EARTH[y % 2 ? 3 : 1]); for (const [x, h] of [[3, 7], [12, 7], [7, 10]]) { b.rect(x, 11 - h, 1, h, LEAF[4]); b.rect(x - 1, 11 - h, 3, 4, GOLD[3]); b.set(x, 10 - h, GOLD[4]); b.set(x + 1, 12 - h, GOLD[1]); b.set(x - 1, 14 - h, GOLD[1]); b.set(x + 1, 9, LEAF[4]); b.set(x - 1, 8, LEAF[4]); } },
  mine(b) { b.stamp((t) => t.ell(7.5, 12, 6.5, 2.5, STONE[1])); for (const [x, h] of [[3, 7], [11, 8], [7, 12]]) gems(b, x, 13, h, ORE); },
  war(b) { crossed(b, AXE, 0, 1); },
  neutral(b) { b.ell(7.5, 7.5, 6.8, 6.8, WOOD[1]); b.ell(7.5, 7.5, 5.6, 5.6, (x, y) => CREAM[x % 4 === 3 ? 1 : x + y < 14 ? 3 : 2]); b.ell(7.5, 7.5, 2.2, 2.2, STEEL[1]); b.rect(7, 6, 2, 2, STEEL[4]); },
  pact(b) { // dois aros de juramento entrelaçados
    const aro = (cx, ramp, a0, a1) => b.stamp((t) => { for (let a = a0; a < a1; a += 0.08) for (const r of [3.4, 4.3]) t.set(cx + Math.cos(a) * r, 7.5 + Math.sin(a) * r * 1.15, ramp[a % 6.28 > 3.1 || r < 4 ? 3 : 2]); });
    aro(5, GOLD, 0, 6.3); aro(10, STEEL, 0, 6.3); aro(5, GOLD, -1.1, 0);
  },
  ally(b) { // os machados da guerra, juntos sobre o escudo dourado
    b.ell(7.5, 7.5, 7.3, 7.3, (x, y) => GOLD[x + y < 14 ? 3 : 1]); b.ell(7.5, 7.5, 6.1, 6.1, '#3f78c4');
    crossed(b, HATCHET, 2, 3);
  },
  honor(b) {
    for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const a = 1.35 - i * 0.42, x = 7.5 + s * Math.cos(a) * 6, y = 7.5 + Math.sin(a) * 6; b.rect(x - 0.5, y - 0.5, 2, 2, GOLD[s < 0 ? 3 : 2]); b.set(x + s, y - 1, GOLD[4]); }
    b.stamp((t) => { t.ell(7.5, 7.5, 3.6, 3.6, (x, y) => GOLD[x + y < 14 ? 4 : 2]); t.rect(7, 5, 2, 5, FIRE[0]); t.set(9, 6, FIRE[0]); t.set(6, 8, FIRE[0]); });
  },
  tribute(b) {
    b.ell(6.5, 10, 5.6, 4.6, (x, y) => WOOD[x + y < 14 ? 4 : x > 9 ? 2 : 3]); b.poly([[4, 2], [10, 2], [8, 6], [5, 6]], WOOD[3]); b.rect(4, 5, 6, 1, FIRE[1]); b.rect(5, 8, 3, 3, STEEL[4]);
    b.stamp((t) => { t.ell(12, 12, 2.4, 2.4, STEEL[3]); t.ell(12, 12, 1.4, 1.4, STEEL[4]); });
  },
  danegeld(b) { // balança de pesar prata; o prato cheio desce
    b.art(1, 1, ['......gG......', '......GG...GGG', '...GGGGGGGGGg.', 'GGGgggGgggg.c.', '.c....Gg...c.c', '.c....Gg...c.c', 'c.c...Gg..GGGG', 'c.c...Gg...gg.', '.lS...Gg......', 'llsS..Gg......', 'GGGGG.Gg......', '.ggg..Gg......', '....GGGGGG....', '....gggggg....'], { G: GOLD[3], g: GOLD[1], c: CREAM[2], l: STEEL[4], s: STEEL[3], S: STEEL[2] });
  },
  truce(b) { // espada na bainha, com a guarda atada por uma tira para ninguém sacar
    b.art(1, 1, ['...........GGG', '...........GGg', '....GG....ltg.', '....gGG..llt..', '......GGllt...', '......rGGt....', '.....rRRGGg...', '....WWRRRGGg..', '...rwWWWRdgg..', '..rRRRwWWW....', '.rRRRRd.wWW...', 'GGRRRd...wWw..', 'GGGRd.....Ww..', 'gGGg......w...'], { G: GOLD[3], g: GOLD[1], l: WOOD[4], t: WOOD[2], r: RUST[3], R: RUST[2], d: RUST[1], W: CREAM[4], w: CREAM[2] });
  },
  holmgang(b) { // duas espadas que se cruzam
    for (const f of [true, false]) { // a de trás é o espelho, um tom mais escura
      const n = f ? 1 : 0;
      b.over((t) => {
        t.line(4, 11, 14, 1, STEEL[4 - n]); t.line(4, 10, 13, 1, STEEL[3 - n]); t.line(5, 11, 14, 2, STEEL[2 - n]);
        t.line(1, 8, 7, 14, GOLD[3 - n]); t.line(2, 8, 7, 13, GOLD[4 - n]); t.line(1, 14, 3, 12, WOOD[3]); t.rect(0, 14, 2, 2, GOLD[2]);
        if (f) t.flip();
      });
    }
  },
  rally(b) { // estandarte fincado num monte, com o pano ao vento
    b.ell(6, 13, 5, 1.8, (x, y) => EARTH[y < 13 ? 4 : 1]); b.rect(5, 2, 1, 11, WOOD[4]); b.rect(6, 2, 1, 11, WOOD[2]); b.rect(5, 1, 2, 1, GOLD[4]);
    b.poly([[7, 2], [14, 2], [12, 5], [14, 9], [7, 9]], (x, y) => FIRE[y < 3 ? 2 : y > 7 ? 0 : 1]); b.rect(8, 4, 3, 3, CREAM[4]);
  },
  home(b) { for (let i = 0; i < 6; i++) b.rect(7 - i, 2 + i, 2 + i * 2, 1, CREAM[1]); b.rect(4, 8, 8, 6, CREAM[3]); b.rect(7, 10, 2, 4, CREAM[0]); },
  fire(b) { b.line(1, 14, 9, 6, WOOD[4]); b.line(2, 14, 10, 6, WOOD[2]); b.poly([[7, 8], [6, 4], [9, 5], [10, 0], [13, 4], [15, 3], [14, 9], [10, 11]], FIRE[1]); b.poly([[9, 8], [9, 6], [11, 3], [13, 6], [12, 9]], FIRE[3]); b.rect(10, 6, 2, 3, FIRE[4]); },
  woodfire(b) { // pinheiro com o fogo subindo por um lado
    b.art(1, 1, ['......o.......', '.....oyo......', '.....gyo..o...', '....lgwyo.o...', '....gGywo.oo..', '...lgGgyyooyo.', '...GGgGowyoyo.', '....lgGoywyyo.', '...lgGgoywwyor', '..lgGgGroywyor', '.lgGgGGgroyyr.', '.GGGgGGGGrrr..', '......tT......', '.....ttTT.....'], { l: PINE[4], g: PINE[3], G: PINE[2], r: FIRE[0], o: FIRE[1], y: FIRE[3], w: FIRE[4], t: WOOD[3], T: WOOD[1] });
  },
  shipfire(b) { // drakkar com o fogo comendo a vela listrada
    b.art(1, 1, ['........o.....', '......o.oo....', '..CCrroyyo.o..', '..CCrrCoywyoo.', '..CCrrCCoywyo.', 'd.CCrrCCoywwyo', 'dd.CrrCCroywyo', 'd..ccrrccroyo.', 'd.....m...oo.d', 'dd....m.....dd', 'dlllllllllllld', '.dkdrdkdrdkdd.', '..DDDDDDDDDD..', 'sssSssssSssSss'], { C: CREAM[4], c: CREAM[2], r: FIRE[0], o: FIRE[1], y: FIRE[3], w: FIRE[4], m: WOOD[3], l: WOOD[4], d: WOOD[3], D: WOOD[1], k: GOLD[3], s: SEA[4], S: SEA[5] });
  },
  panic(b) { // homem correndo de braços erguidos, com as costas em chamas
    b.art(1, 1, ['......hhh...s.', '.....hhkkk..s.', '.o...hksek.ss.', '.oos..kss..c..', 'oyoss..sscCc..', 'oyyoccccCCc...', '.oywoyccCC....', 'oyywyycCC.....', '.oywyobbb.....', '..ooo.cCCC....', '.....ppppPP...', '...ppp...PP...', '.LLp......PL..', '.L........LL..'], { h: STEEL[3], k: STEEL[1], s: SKIN[2], e: INK, c: SLATE[3], C: SLATE[2], b: WOOD[1], p: EARTH[3], P: EARTH[1], L: WOOD[3], o: FIRE[1], y: FIRE[3], w: FIRE[4] });
  },
  sun(b) { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; b.line(7.5 + Math.cos(a) * 5, 7.5 + Math.sin(a) * 5, 7.5 + Math.cos(a) * 6.6, 7.5 + Math.sin(a) * 6.6, GOLD[3]); } b.ell(7.5, 7.5, 3.6, 3.6, (x, y) => GOLD[x + y < 15 ? 4 : 3]); },
  rain(b) { b.ell(5, 6, 4, 3, STEEL[3]); b.ell(9.5, 5, 4.5, 4, (x, y) => STEEL[y < 5 ? 4 : 3]); b.rect(2, 7, 12, 2, STEEL[2]); for (const [x, y] of [[4, 11], [8, 12], [12, 11]]) b.line(x, y, x - 1, y + 2, '#7fc3e8'); },
  wind(b) { for (const [y, n] of [[4, 9], [8, 12], [12, 7]]) b.rect(1, y, n, 1, STEEL[4]); b.line(10, 4, 11, 3, STEEL[4]); b.line(11, 3, 10, 1, STEEL[4]); b.line(13, 8, 14, 7, STEEL[4]); b.line(14, 7, 13, 5, STEEL[4]); b.line(8, 12, 9, 13, STEEL[4]); },
  tower(b) { b.rect(4, 6, 8, 9, (x, y) => STONE[(x + ((y / 3) | 0)) % 4 === 0 ? 1 : x < 8 ? 3 : 2]); b.rect(2, 3, 12, 4, STONE[3]); for (const x of [2, 7, 12]) b.rect(x, 1, 2, 2, STONE[4]); b.rect(3, 6, 10, 1, STONE[0]); b.rect(7, 9, 2, 6, WOOD[0]); },
  hall(b) { gableHouse(b, 7, 14, 7, 5, 6, 3, mat(WOOD, 'flat', 1), roofOf(GOLD, 'flat'), { trim: GOLD }); b.rect(5, 9, 5, 5, WOOD[0]); b.rect(6, 10, 3, 4, FIRE[3]); },
  camp(b) { // tenda listrada com as varas cruzadas
    b.art(1, 1, ['....w....w....', '.....w..w.....', '......ww......', '......cC......', '.....ccCC.....', '.....crCR.....', '....ccrRCC....', '....crkkRC....', '...ccrkkRCC...', '...crkkkkRC...', '..ccrkkkkRCC..', '..crkkkkkkRC..', '.ccrkkkkkkRCC.', 'tttttttttttttt'], { w: WOOD[4], c: CREAM[4], C: CREAM[2], r: FIRE[1], R: FIRE[0], k: WOOD[0], t: EARTH[2] });
  },
  altar(b) { b.poly([[5, 3], [8, 1], [11, 3], [11, 12], [5, 12]], (x) => STONE[x < 8 ? 4 : 2]); b.rect(2, 12, 12, 3, STONE[2]); b.rect(2, 12, 12, 1, STONE[4]); b.art(7, 4, RUNES[2], { '#': FIRE[1] }); },
  odin(b) { for (let x = 1; x < 15; x++) { const h = Math.round(Math.sin(((x - 0.5) / 14) * Math.PI) * 4.6); b.rect(x, 8 - h, 1, h * 2 + 1, CREAM[4]); } b.ell(7.5, 8, 3.4, 3.4, '#4d8fc4'); b.ell(7.5, 8, 1.4, 1.4, INK); b.set(6, 6, '#ffffff'); },
  freyr(b) { b.poly([[3, 13], [3, 6], [8, 2], [13, 2], [13, 7], [9, 12]], (x, y) => LEAF[x + y < 15 ? 4 : 2]); b.line(2, 14, 11, 4, CREAM[3]); },
  tyr(b) { blade(b, 7, 1, 7, 10); b.rect(6, 2, 1, 8, STEEL[3]); b.rect(3, 10, 10, 2, GOLD[3]); b.rect(7, 12, 2, 3, FIRE[1]); for (const x of [3, 12]) { b.rect(x, 4, 1, 4, FIRE[2]); b.set(x, 3, FIRE[3]); } },
  thor(b) { b.rect(2, 2, 12, 6, (x, y) => STEEL[y < 4 ? 4 : x > 11 ? 1 : 2]); b.rect(7, 8, 2, 6, WOOD[4]); b.rect(8, 8, 1, 6, WOOD[2]); b.rect(6, 14, 4, 1, GOLD[3]); },
  corvo(b) { b.art(1, 1, ['........###...', '.......##o##..', '..#....######y', '..##..#######y', '.l###.######..', '.ll#########..', '..ll########..', '...lll#####...', '....######....', '..#####.y.....', '.####...y.....', '.##....yyy....'], { '#': '#3a4263', l: '#7b88b8', o: '#fff6dc', y: GOLD[3] }); },
  lobo(b) { b.art(2, 2, ['#.........#.', '##.......##.', '#l#.....#l#.', '#ll#####ll#.', '#lllllllll#.', '#lyylllyyl#.', '.#lllllll#..', '..#lwwwl#...', '...#wnw#....', '....#w#.....', '.....#......'], { '#': STEEL[1], l: STEEL[3], w: CREAM[4], y: GOLD[4], n: INK }); },
  urso(b) { b.art(2, 2, ['.##......##.', '#ll######ll#', '#llllllllll#', '.#llllllll#.', '.#lollllol#.', '.#llcccclL#.', '.#lcccnccl#.', '..#ccnnnc#..', '..#lcccccl#.', '...######...'], { '#': WOOD[1], l: WOOD[3], L: WOOD[3], c: CREAM[3], o: INK, n: INK }); },
  serpente(b) { b.art(2, 1, ['....#####...', '...#lllll#..', '..#lyllyl#..', '..#llllll#..', '...#lll##...', '...rr#ll#...', '....##ll#...', '..##lll#....', '.#lll##.....', '.#ll#.......', '.#lll#####..', '..#llllllll#', '...#######..'], { '#': '#2f5a35', l: '#7fcf6a', y: GOLD[4], r: FIRE[1] }); },
  formation(b) { for (const [x, y] of [[1, 10], [4, 5], [10, 5], [13, 10], [7, 3]]) { b.rect(x, y, 2, 2, CREAM[4]); b.rect(x, y + 2, 2, 3, clanRamp(0)[3]); } },
  config(b) { // engrenagem
    b.stamp((t) => { for (let i = 0; i < 8; i++) { const a = i * 0.785; t.ell(7.5 + Math.cos(a) * 5.6, 7.5 + Math.sin(a) * 5.6, 1.5, 1.5, STEEL[2]); } t.ell(7.5, 7.5, 5.2, 5.2, (x, y) => STEEL[x + y < 14 ? 4 : 3]); });
    b.ell(7.5, 7.5, 2.2, 2.2, STEEL[0]);
  },
  book(b) { // livro de capa de couro com runa dourada
    b.rect(2, 1, 12, 14, WOOD[1]); b.rect(3, 12, 11, 2, CREAM[3]); b.rect(3, 13, 11, 1, CREAM[1]); b.rect(2, 1, 12, 11, FIRE[0]); b.rect(2, 1, 2, 13, WOOD[2]); b.rect(4, 1, 10, 1, FIRE[1]);
    b.line(7, 3, 7, 10, GOLD[3]); b.line(8, 6, 11, 3, GOLD[3]); b.line(8, 9, 11, 6, GOLD[3]);
  },
  map(b) { // pergaminho com uma ilha e um X
    b.rect(1, 3, 14, 10, CREAM[3]); b.rect(1, 12, 14, 1, CREAM[1]); b.rect(1, 2, 2, 12, CREAM[4]); b.rect(13, 2, 2, 12, CREAM[1]);
    b.ell(6, 7.5, 3.4, 2.8, LEAF[2]); b.line(9, 5, 12, 8, FIRE[1]); b.line(12, 5, 9, 8, FIRE[1]);
  },
  chain(b) { // dois elos de corrente
    for (const [o, c] of [[1, STEEL[4]], [7, STEEL[2]]]) { b.rect(o, o, 8, 2, c); b.rect(o, o + 6, 8, 2, c); b.rect(o, o, 2, 8, c); b.rect(o + 6, o, 2, 8, c); }
  },
  menu(b) { for (const y of [2, 7, 12]) { b.rect(2, y, 12, 2, CREAM[3]); b.rect(2, y + 1, 12, 1, CREAM[1]); } },
  pause(b) { for (const x of [3, 9]) { b.rect(x, 2, 4, 12, CREAM[3]); b.rect(x + 3, 2, 1, 12, CREAM[1]); } },
};
// ícones dos temas da interface
Object.assign(ICONS, {
  salao(b) { // cabeça de dragão entalhada
    b.art(0, 1, ['..www.....', '.wd.ww..www...', '.w..wwwwwwww..', '..d.wwkkwwwwww', '....wwwwwwwwwd', '...wwwdddddddd', '...wwwd.r.....', '...wwwwwrrr...', '...wwwwwwwwd..', '...wwwddddd...', '..wwwd........', '..wwwd........', '.gggggg.......', '.wwwwwd.......'], { w: WOOD[4], d: WOOD[2], k: INK, r: FIRE[1], g: GOLD[3] });
  },
  runas(b) { // pedra com uma runa em ocre
    b.poly([[4, 2], [8, 1], [12, 3], [13, 13], [2, 13], [3, 5]], (x, y) => STONE[x + y < 10 ? 4 : x > 10 ? 1 : 3]);
    b.rect(7, 3, 2, 9, FIRE[0]); b.line(9, 6, 11, 4, FIRE[0]); b.line(9, 9, 11, 7, FIRE[0]);
    b.rect(1, 13, 13, 2, LEAF[1]);
  },
  tapecaria(b) { // bandeira de linho bordada, presa na vara
    b.rect(1, 1, 14, 2, (x, y) => WOOD[y === 1 ? 4 : 2]);
    b.rect(3, 3, 10, 9, CREAM[3]); b.rect(3, 3, 10, 1, FIRE[0]); b.rect(3, 11, 10, 1, FIRE[0]);
    for (const x of [3, 6, 9, 12]) b.rect(x, 12, 1, 2, CREAM[2]);
    b.poly([[8, 5], [10, 7], [8, 9], [6, 7]], SLATE[1]); b.set(8, 7, GOLD[3]);
  },
  legacy(b) { b.rect(1, 2, 14, 12, '#1f2a40'); b.rect(1, 2, 14, 2, '#46587a'); b.rect(1, 12, 14, 2, '#8a5a34'); b.rect(4, 6, 8, 3, GOLD[3]); }, // o painel azul
});
// o estandarte do jarl no minimapa; o pé do mastro marca o lugar
export const jarlFlag = (o) => memo('jarl flag' + o, () => {
  const c = clanRamp(o), b = new Pix(10, 12);
  b.art(1, 1, ['G.......', 'PLLLLLLL', 'PCCCCCC.', 'PCCCCC..', 'PCCCCCC.', 'PGGGGGGG', 'P.......', 'P.......', 'P.......', 'P.......'], { G: GOLD[3], P: CREAM[4], L: c[3], C: c[2] });
  b.outline();
  return b.sprite(1, 10);
});
// a ilha especial no dicionário: o desenho dela em miniatura, com o raso em volta
export const isleSprite = (id) => memo('ilha ' + id, () => {
  const { art, towns } = RARE[id], Z = 4, wide = Math.max(...art.map((r) => r.length)), n = Math.max(wide, art.length) + 6, b = new Pix(n * Z, n * Z);
  const ox = (n - wide) >> 1, oy = (n - art.length) >> 1, at = (x, y) => art[y - oy]?.[x - ox] ?? '.', ground = { '#': LEAF, g: LEAF, t: LEAF, s: BEACH, r: STEEL };
  const wet = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r && at(x + i, y + j) !== '.') return true; return false; };
  b.rect(0, 0, n * Z, n * Z, '#152542');
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = at(x, y), edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => at(x + i, y + j) === '.');
    if (c === '.') { if (wet(x, y, 2)) b.rect(x * Z, y * Z, Z, Z, wet(x, y, 1) ? '#3f8a98' : '#235a78'); }
    else b.rect(x * Z, y * Z, Z, Z, (px, py) => { const v = hash2(px, py, 3); return edge || c === 's' ? BEACH[v < 0.2 ? 2 : 3] : ground[c][v < 0.25 ? 1 : 2]; });
  }
  // mata e pedra saem do tile, como no mapa; a terra livre ganha árvores esparsas
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = at(x, y), X = x * Z, Y = y * Z;
    if (c === 't' || (c === '#' && hash2(x >> 2, y >> 2, 8) < 0.16 && [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => at(x + i, y + j) === '#')))) b.poly([[X + 1, Y - 3], [X + 3, Y + 3], [X - 1, Y + 3]], (px) => LEAF[px > X + 1 ? 0 : 1]);
    if (c === 'r') b.poly([[X + 2, Y - 3], [X + 4, Y + 3], [X, Y + 3]], (px) => STEEL[px > X + 2 ? 2 : 4]);
  }
  for (const [x, y] of towns) { const X = (x + ox) * Z, Y = (y + oy) * Z; b.rect(X - 5, Y, 13, 7, WOOD[2]); b.poly([[X + 1, Y - 7], [X + 8, Y], [X - 6, Y]], (px) => THATCH[px > X + 1 ? 2 : 4]); }
  return b.sprite(0, 0).canvas;
});
export function iconSprite(name) {
  return memo('icon ' + name, () => {
    const b = new Pix(16, 16);
    ICONS[name](b);
    b.outline();
    return b.sprite(8, 8);
  });
}

// tutorial: seta de ouro que aponta o alvo, e o gesto que ele pede
const TURN = { down: (x, y) => [x, y], up: (x, y) => [18 - x, 18 - y], right: (x, y) => [y, x], left: (x, y) => [18 - y, 18 - x] };
export const pointerSprite = (way) => memo('seta ' + way, () => {
  const b = new Pix(19, 19), at = (pts) => pts.map(([x, y]) => TURN[way](x, y));
  const shape = (pts, c) => b.poly(at(pts), c);
  shape([[6, 1], [12, 1], [12, 9], [17, 9], [9, 17], [1, 9], [6, 9]], GOLD[1]);
  shape([[7, 2], [11, 2], [11, 10], [15, 10], [9, 16], [3, 10], [7, 10]], (x, y) => GOLD[x + y < 16 ? 4 : x + y < 21 ? 3 : 2]);
  b.outline();
  return b.sprite(9, 9);
});
// act: select (botão esquerdo) ou order (direito); no toque, o dedo. pressed: o quadro do aperto
export const gestureSprite = (act, touch, pressed) => memo(`gesto ${act}${touch}${pressed}`, () => {
  const b = new Pix(17, 19);
  if (touch) {
    const y = pressed ? 2 : 0;
    if (pressed) for (const [x0, y0, x1, y1] of [[3, 1, 4, 2], [10, 1, 9, 2], [2, 5, 3, 5], [10, 5, 11, 5]]) b.line(x0, y0, x1, y1, GOLD[4]);
    b.art(3, y + 1, ['...oo......', '...oo......', '...ohs.....', '...ohs.....', '...ohsss...', '...ohshshs.', 'oo.ohhhhhhs', 'ohhohhhhhhs', '.ohhhhhhhhs', '..ohhhhhhs.', '...ohhhhhs.', '...ohhhhs..', '...RRRRRR..', '...rrrrrr..'], { o: SKIN[2], h: SKIN[2], s: SKIN[1], R: clanRamp(0)[3], r: clanRamp(0)[2] });
  } else {
    const side = act === 'order' ? 1 : 0;
    const body = (c) => b.poly([[5, 4], [11, 4], [13, 6], [13, 15], [11, 17], [5, 17], [3, 15], [3, 6]], c);
    b.line(8, 3, 8, 2, STEEL[2]); b.line(9, 1, 11, 1, STEEL[2]);
    body((x, y) => CREAM[y > 15 || x > 12 ? 1 : x + y < 17 ? 4 : x + y < 23 ? 3 : 2]);
    body((x, y) => (y < 10 && (side ? x > 8 : x < 8) ? (pressed ? FIRE[y < 6 ? 0 : 1] : GOLD[y < 6 ? 4 : 3]) : null));
    b.rect(8, 4, 1, 6, INK); b.rect(3, 10, 11, 1, INK); b.rect(8, 6, 1, 2, STEEL[4]);
  }
  b.outline();
  return b.sprite(8, 9);
});

// medidor da pilhagem: calha de madeira com cintas de ferro nos terços e a bolsa presa na ponta; fill de 0 a 1
export function lootSprite(fill) {
  const w = 42, n = Math.round(w * Math.min(1, fill));
  return memo('loot' + n, () => {
    const b = new Pix(66, 18), x0 = 17, y0 = 5;
    b.rect(x0 - 2, y0 - 2, w + 5, 11, WOOD[3]); b.rect(x0 - 2, y0 - 2, w + 5, 1, WOOD[4]); b.rect(x0 - 2, y0 + 8, w + 5, 1, WOOD[1]);
    b.rect(x0, y0, w, 7, WOOD[0]); b.rect(x0, y0, w, 1, INK);
    b.rect(x0, y0 + 1, n, 6, (x, y) => STEEL[y === y0 + 6 || ((x - x0) % 4 === 3 && y > y0 + 2) ? 2 : y < y0 + 3 ? 4 : 3]); // moedas em pé, lado a lado
    for (const k of [1, 2, 3]) {
      const x = x0 + (w * k) / 3 - (k < 3 ? 1 : 0);
      b.rect(x, y0 - 2, 2, 11, (i) => STEEL[i === x ? 1 : 0]);
      for (const y of [y0 - 1, y0 + 7]) b.set(x, y, STEEL[n >= (w * k) / 3 ? 4 : 2]); // o cravo acende no terço cheio
    }
    for (const y of [y0 - 2, y0 + 8]) b.set(x0 + w + 2, y, 0);
    b.outline();
    b.stamp((t) => ICONS.tribute(t));
    return b.sprite(37, 9);
  });
}

// barras da cidade: a moldura cresce com ela, de galhos amarrados a pedra lavrada com ouro. kind: life, grow ou train; fill de 0 a 1
const HEART = ['..##...##..', '.####.####.', '###########', '###########', '###########', '.#########.', '..#######..', '...#####...', '....###....', '.....#.....'];
const HELM = ['....l....', '...lms...', '..lmmms..', '.lmmmmms.', '.lmmmmms.', 'ggggggggg', '.mkkmkks.', '.mkkmkks.', '.mm.m.ss.', '....s....'];
const RAILS = [ // cor da moldura por (x, linha): 0 e 1 em cima, 2 e 3 embaixo
  (x, r) => WOOD[[4, 2, 3, 1][r] - (rnd(x / 3, r, 6) > 0.7 ? 1 : 0)],
  (x, r) => (x % 24 === 17 ? WOOD[1] : WOOD[[4, 3, 3, 1][r]]),
  (x, r) => STONE[(x + (r > 1 ? 4 : 0)) % 9 === 0 ? 1 : [4, 3, 3, 1][r] - (r % 3 && rnd((x + (r > 1 ? 4 : 0)) / 9, r) > 0.6 ? 1 : 0)],
  (x, r) => [GOLD[x % 7 === 3 ? 4 : 3], STONE[x % 12 ? 1 : 0], STONE[x % 12 ? 2 : 0], GOLD[1]][r],
];
// o tema da interface pode recolorir a moldura: cada cor vira um tom da rampa dele, pela claridade
let railRamp = null;
export function tintRails(ramp = null) { railRamp = ramp; clearSprites(); }
const railTint = (c, base) => {
  if (!railRamp) return c;
  const n = parseInt(c.slice(1), 16), lit = ((n >> 16) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 2550;
  return railRamp[clamp(Math.floor(lit * 6.5) - base, 0, 4)];
};
const BED = [ // fundo da calha vazia
  (x, y) => WOOD[y === 8 && x % 4 < 2 ? 2 : 1],
  (x, y) => WOOD[y === 8 ? 1 : 0],
  (x, y) => STONE[0],
  (x, y) => SLATE[0],
];
const TIES = [(i, j) => THATCH[(i + j) % 3 ? 4 : 1], (i, j) => STEEL[i === 1 && j === 1 ? 3 : i < 3 ? 1 : 0], null, (i, j) => (j === 1 && i % 3 ? FIRE[i] : GOLD[j ? 2 : 4])];
const CAPS = [
  (b) => { // galhos cruzados, presos com corda
    b.over((t) => { t.line(120, 1, 124, 14, WOOD[4]); t.line(121, 1, 125, 14, WOOD[2]); });
    b.over((t) => { t.line(124, 1, 120, 14, WOOD[3]); t.line(125, 1, 121, 14, WOOD[1]); });
    b.over((t) => t.rect(121, 6, 4, 4, (x, y) => THATCH[(x + y) % 3 ? 4 : 1]));
  },
  (b) => b.over((t) => { t.ell(120.5, 7.5, 6, 6, WOOD[3]); t.ell(120.5, 7.5, 5, 5, (x, y) => ((x < 121) === (y < 8) ? CREAM[3] : FIRE[0])); t.ell(120.5, 7.5, 1.9, 1.9, STEEL[1]); t.rect(120, 7, 1, 1, STEEL[4]); }),
  (b) => b.over((t) => { // torre de vigia
    t.rect(120, 4, 6, 11, (x, y) => STONE[y % 3 === 0 ? 1 : x < 122 ? 4 : x > 124 ? 1 : 3]); t.rect(119, 3, 8, 2, (x) => STONE[x < 123 ? 4 : 2]);
    for (const x of [119, 122, 125]) t.rect(x, 1, 2, 2, STONE[x > 124 ? 2 : 4]);
    t.rect(122, 7, 2, 4, INK); t.rect(122, 8, 2, 2, FIRE[3]);
  }),
  (b) => { b.over((t) => { t.rect(120, 8, 6, 7, (x) => STONE[x < 122 ? 3 : 1]); t.rect(120, 9, 6, 1, GOLD[3]); t.rect(120, 13, 6, 2, GOLD[2]); }); dragon(b, 120, 1, 1, GOLD); },
];
export function cityBarSprite(kind, level, fill) {
  const w = 100, n = fill > 0 ? clamp(Math.round(w * fill), 1, w) : 0;
  return memo(`barra ${kind}${level},${n}`, () => {
    const b = new Pix(128, 16), x0 = 18, y0 = 5, grow = kind === 'grow', train = kind === 'train';
    const ink = train ? GOLD.slice(1) : grow ? [SEA[3], SEA[4], SEA[5], FOAM] : n < w / 3 ? [WOOD[1], ...FIRE] : [LEAF[1], LEAF[3], LEAF[4], mix(LEAF[4], GOLD[4], 0.6)];
    for (let r = 0; r < 4; r++) b.rect(10, [2, 3, 12, 13][r], 113, 1, (x) => railTint(RAILS[level](x, r), 0));
    b.rect(10, 4, 113, 8, (x) => railTint(RAILS[level](x, x === 17 ? 3 : 2), 0)); // o batente, onde o ícone se apoia
    b.rect(x0, y0, w, 7, (x, y) => railTint(BED[level](x, y), 1)); b.rect(x0, y0 - 1, w, 1, INK);
    const rune = (x, y) => level === 3 && RUNES[((x - x0) / 9 | 0) % 4][y - 6]?.[(x - x0) % 9 - 3] === '#';
    b.rect(x0, y0, w, 7, (x, y) => (rune(x, y) ? SLATE[2] : null));
    b.rect(x0, y0, n, 7, (x, y) => {
      const j = y - y0, u = x - x0;
      const tex = level < 3 && (train ? j > 1 && ((u + j) % 10 === 4 || (u - j + 10) % 10 === 8) : grow ? (u + Math.abs(j - 3)) % 8 === 5 : j > 2 && (u + j * 2) % 7 < 2); // divisas que avançam; folhas; lâminas cruzadas. Na fortaleza, as runas bastam
      return ink[rune(x, y) ? 3 : j === 6 ? 0 : j < 2 ? 3 - j : tex ? 2 : 1];
    });
    if (n && n < w) b.rect(x0 + n - 1, y0, 1, 6, ink[3]);
    if (level === 2) for (let x = 22; x < 116; x += 8) b.rect(x, 1, 4, 1, STONE[4]);
    else for (const x of [28, 51, 74, 97]) for (const y of [1, 12]) b.over((t) => t.rect(x, y, 4, 3, (i, j) => TIES[level](i - x, j - y))); // corda, ferro ou ouro com brasa
    CAPS[level](b);
    b.outline();
    b.stamp((t) => {
      if (train) return t.art(2, 3, HELM, { l: STEEL[4], m: STEEL[2], s: STEEL[1], g: GOLD[3], k: INK });
      if (!grow) return t.art(2, 3, HEART, { '#': (x, y) => FIRE[x < 6 && x > 3 && y > 3 && y < 6 ? 4 : x + y < 15 ? 1 : 0] });
      t.art(1, 3, ['....h....', '...hHd...', '..hHHdd..', '.hHHHddd.', 'hHHHHdddd', '.ccccccc.', '.cckkccc.', '.cckkccc.', '.cckkccc.'], { h: THATCH[4], H: THATCH[3], d: THATCH[1], c: CREAM[3], k: WOOD[0] });
    });
    if (grow) b.stamp((t) => { t.poly([[11, 4], [15, 8], [7, 8]], (x) => ink[x < 11 ? 3 : 2]); t.rect(10, 8, 3, 6, (x) => ink[x < 11 ? 3 : 2]); });
    return b.sprite(64, 8);
  });
}

// ---------------------------------------------------------------- logotipo
// cada traço: x0, y0, x1, y1 em uma grade de 36 de altura; runas evitam traços horizontais
const STEM = [0, 0, 0, 36];
const GLYPH = {
  S: [22, [15, 0, 1, 12], [1, 12, 15, 23], [15, 23, 1, 36]],
  K: [23, STEM, [16, 1, 5, 17], [5, 17, 16, 36]],
  E: [20, STEM, [3, 0, 13, 7], [3, 14, 11, 20], [3, 29, 13, 36]],
  R: [23, STEM, [4, 0, 15, 10], [15, 10, 4, 20], [5, 18, 16, 36]],
  G: [23, [14, 0, 0, 11], [0, 10, 0, 26], [0, 25, 13, 36], [16, 20, 16, 36], [9, 17, 16, 23]],
  A: [24, [9, 0, 0, 36], [9, 0, 18, 36], [5, 19, 14, 26]],
  D: [23, STEM, [4, 0, 16, 13], [16, 12, 16, 24], [16, 23, 4, 36]],
};
// Cabeça de dragão das pontas da trança, olhando para a direita, um pixel por letra:
// a/g/d/e/i chifre, c/f/s escamas do escuro ao claro, b contorno
const DRAGON_HEAD = [
  '...bbbbbbbb.........bb......................',
  '..baaaaaaaab.......baab.....................',
  '...baaaaaaaabbb....baaab....................',
  '....bbeeeeaaaaab...beaaabb..................',
  '......bbeeaaaaabb..beeaaaabb................',
  '........bbeeaaaaab..beaaaaaab...............',
  '.........beeedaaab..bedaaaaab...............',
  '.........beeeddgaabbbeggggaaab..............',
  '..........bbeddggaaabegggggaab..............',
  '............bbddggaaaddgggggaab.............',
  '.............bbddggaaaddggggaaab............',
  '..............bbdgggaaaabbggaaaab...........',
  '..............bbddgggaaabbbccaaab...........',
  '...............bbdgggaaibbbccaccb...........',
  '................bddggasssssccccfb...........',
  '................bbdggassssscccffbb..........',
  '................bbdggasssssscccfbb..........',
  '...............bccccbbfssssssfccssb.........',
  '...............bccccbfffsssssffcsscb........',
  '...............bcccccfccbbbbbffffccb........',
  '...............bcccccccbbddbbbffccccbb......',
  '...............bcccccccbdddabbfccccfffbb....',
  '................bbcccccfffffebcccfsfffffbbb.',
  '................bbcccccfffffffffbffffsssffcb',
  '.................bbbccccffffffffbbfffsssffcb',
  '...................bbbccccccccccfbbbffffbbb.',
  '....................bbbbccccccccccbbbffbbb..',
  '......................bbbbbbbbbbccccccbbb...',
  '...............................bbbbbbbbb....',
  '............................................',
];
const DRAGON_KEY = { a: '#dc7c70', d: '#974751', e: '#502233', g: '#ae585e', i: '#e3a496', b: INK, c: GOLD[0], f: GOLD[2], s: GOLD[4] };
function dragonPix() {
  const b = new Pix(DRAGON_HEAD[0].length, DRAGON_HEAD.length);
  b.art(0, 0, DRAGON_HEAD, DRAGON_KEY);
  return b;
}
export function logoSprite() {
  return memo('logo', () => {
    const word = 'SKERGARD', T = 7, gap = 4;
    const total = [...word].reduce((s, ch) => s + GLYPH[ch][0] + gap, -gap);
    const W0 = total + 106, H0 = 84, x0 = 53, y0 = 8;
    const m = new Pix(W0, H0);
    let x = x0;
    for (const ch of word) {
      const [w, ...strokes] = GLYPH[ch];
      for (const [ax, ay, bx, by] of strokes) m.poly([[x + ax, y0 + ay], [x + ax + T - 1, y0 + ay], [x + bx + T - 1, y0 + by], [x + bx, y0 + by]], '#ffffff');
      x += w + gap;
    }
    const b = new Pix(W0, H0), face = new Pix(W0, H0);
    // trança: duas senoides que se alternam por cima
    const cy = y0 + 54, k = Math.PI / 13;
    const strand = (px, s) => {
      const y = cy + s * Math.sin((px - x0) * k) * 5;
      b.rect(px, Math.round(y) - 3, 1, 7, INK);
      for (let j = -2; j <= 2; j++) b.set(px, Math.round(y) + j, (s > 0 ? GOLD : SLATE)[clamp(2 - j, 0, 4)]);
    };
    for (let px = x0 - 24; px < x0 + total + 24; px++) {
      const over = Math.round(((px - x0) * k) / Math.PI) % 2 === 0 ? 1 : -1;
      strand(px, -over); strand(px, over);
    }
    const head = dragonPix();
    b.blit(head, x0 + total + 7, cy - 20); head.flip(); b.blit(head, x0 - 7 - head.w, cy - 20);
    const on = (i, j) => m.get(i, j) !== 0;
    for (let y = 0; y < H0; y++) for (let i = 0; i < W0; i++) {
      if (!on(i, y)) continue;
      for (let e = 1; e < 5; e++) face.set(i + (e > 2 ? 1 : 0), y + e, WOOD[e < 2 ? 2 : e < 4 ? 1 : 0]);
    }
    for (let y = 0; y < H0; y++) for (let i = 0; i < W0; i++) {
      if (!on(i, y)) continue;
      const v = (y - y0) / 36;
      let n = Math.round(3.4 - v * 2 + bayer(i, y) * 0.8);
      if (!on(i - 1, y) || !on(i, y - 1)) n = 4;
      else if (!on(i + 1, y) || !on(i, y + 1)) n = 0;
      else if (!on(i + 2, y) || !on(i, y + 2)) n = Math.max(0, n - 1);
      else if (rnd(i, y, 77) > 0.965) n -= 1;
      face.set(i, y, GOLD[clamp(n, 0, 4)]);
    }
    // neve acumulada no topo das letras
    for (let i = 1; i < W0 - 1; i++) for (let y = 1; y < y0 + 3; y++) if (on(i, y) && !on(i, y - 1)) {
      const drip = Math.round(noise(i / 2.3, 3, 5) * 5);
      for (let j = -2; j < drip; j++) face.set(i, y + j, SNOW[j < 0 ? 4 : j === drip - 1 ? 1 : 3]);
      break;
    }
    face.outline(); face.outline();
    b.blit(face, 0, 0);
    return b.sprite(W0 >> 1, H0 >> 1);
  });
}

// ---------------------------------------------------------------- terreno
const PW = W * TILE, PH = H * TILE;

// máscara por pixel a partir dos tiles: interpola os centros e balança a borda com ruído
function raster(test, amp, seed) {
  const out = new Uint8Array(PW * PH);
  const at = (x, y) => (test(clamp(x, 0, W - 1), clamp(y, 0, H - 1)) ? 1 : 0);
  for (let cy = -1; cy < H; cy++) for (let cx = -1; cx < W; cx++) {
    const a = at(cx, cy), b = at(cx + 1, cy), c = at(cx, cy + 1), d = at(cx + 1, cy + 1);
    const sum = a + b + c + d;
    if (!sum) continue;
    for (let j = 0; j < TILE; j++) {
      const y = cy * TILE + 8 + j;
      if (y < 0 || y >= PH) continue;
      const v = (j + 0.5) / TILE;
      for (let i = 0; i < TILE; i++) {
        const x = cx * TILE + 8 + i;
        if (x < 0 || x >= PW) continue;
        if (sum < 4) {
          const u = (i + 0.5) / TILE;
          const f = (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
          if (f + (noise(x / 8, y / 8, seed) - 0.5) * amp + (noise(x / 3, y / 3, seed + 1) - 0.5) * amp * 0.45 <= 0.5) continue;
        }
        out[y * PW + x] = 1;
      }
    }
  }
  return out;
}

// distância (em terços de pixel) até a outra margem: marca a beira e propaga em duas varreduras 3-4
function shoreDistance(land) {
  const d = new Uint8Array(PW * PH).fill(255);
  for (let p = PW; p < d.length; p++) {
    if (land[p] !== land[p - 1]) d[p] = d[p - 1] = 3;
    if (land[p] !== land[p - PW]) d[p] = d[p - PW] = 3;
  }
  for (const s of [1, -1]) {
    const up = -s * PW;
    let last = 255;
    for (let p = s > 0 ? PW + 1 : d.length - PW - 2, n = d.length - 2 * PW - 2; n > 0; n--, p += s) {
      let v = d[p];
      const side = last + 3, row = d[p + up] + 3, l = d[p + up - 1], r = d[p + up + 1], diag = (l < r ? l : r) + 4;
      if (side < v) v = side;
      if (row < v) v = row;
      if (diag < v) v = diag;
      d[p] = last = v;
    }
  }
  return d;
}

const shores = new WeakMap();
function shoreOf(map) {
  let s = shores.get(map);
  if (!s) {
    const land = raster((x, y) => map.tiles[idx(x, y)] >= SAND, 0.3, map.seed + 50);
    shores.set(map, (s = { land, dist: shoreDistance(land) }));
    s.foam = foamAtlas(map, s);
  }
  return s;
}

// ---------------------------------------------------------------- montanhas
// Cada grupo de tiles de pedra vira um relevo contínuo (altura por pixel do chão), projetado depois na tela.
const ROW = 14; // linha do chão dentro do tile, a mesma das árvores
const ranges = new WeakMap();
function rangesOf(map) {
  let s = ranges.get(map);
  if (!s) {
    const crag = raster((x, y) => map.tiles[idx(x, y)] === ROCK, 0.3, map.seed + 80);
    ranges.set(map, (s = { crag, dist: shoreDistance(crag), high: new Float32Array(PW * PH), tiny: new Uint8Array(PW * PH) }));
    for (const tiles of massifs(map)) raise(s, tiles, map.seed);
  }
  return s;
}

function massifs(map) {
  const seen = new Uint8Array(W * H), groups = [];
  for (let i = 0; i < seen.length; i++) {
    if (map.tiles[i] !== ROCK || seen[i]) continue;
    const list = [i];
    seen[i] = 1;
    for (const t of list) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = (t % W) + dx, y = ((t / W) | 0) + dy, n = idx(x, y);
      if (inside(x, y) && !seen[n] && map.tiles[n] === ROCK) { seen[n] = 1; list.push(n); }
    }
    groups.push(list);
  }
  return groups;
}

// distância até um segmento medida num polígono girado: dá faces planas e arestas vivas
const facets = (n, turn) => Array.from({ length: n }, (_, i) => [Math.cos(turn + (i * 2 * Math.PI) / n), Math.sin(turn + (i * 2 * Math.PI) / n)]);
function reach(sides, dx, dy) {
  let m = 0;
  for (const [a, b] of sides) { const v = a * dx + b * dy; if (v > m) m = v; }
  return m;
}

function raise({ crag, dist, high, tiny }, tiles, seed) {
  const big = tiles.length > 3;
  const spots = tiles.flatMap((t) => [[3, 3], [11, 4], [4, 11], [12, 12], [8, 8]].map(([i, j]) => {
    const x = (t % W) * TILE + i, y = ((t / W) | 0) * TILE + j, p = y * PW + x;
    return { x, y, d: crag[p] ? dist[p] / 3 : 0, r: hash2(x, y, seed + 81) };
  })).sort((a, b) => b.d + b.r * 7 - a.d - a.r * 7);
  const peaks = [], rocks = [];
  for (const s of spots) {
    if (big && s.d > 7 && peaks.every((p) => Math.hypot(p.x - s.x, p.y - s.y) > 9 + s.d * 0.55)) {
      // o pico só passa alguns pixels da borda norte, para não esconder tropas logo atrás
      let back = 0;
      while (crag[(s.y - back) * PW + s.x]) back++;
      s.h = Math.min(56, s.d * (1.55 + s.r * 0.55) + 3, back + 7 + s.r * 6);
      s.wide = s.d * 1.35 + 3;
      // aresta apontada mais ou menos para o sul: separa a face clara da escura
      s.sides = facets(6, Math.PI / 2 + Math.PI / 6 + (s.r - 0.5) * 0.7);
      let near = null;
      for (const p of peaks) {
        const gap = Math.hypot(p.x - s.x, p.y - s.y), mid = ((s.y + p.y) >> 1) * PW + ((s.x + p.x) >> 1);
        if (gap < 64 && crag[mid] && gap < (near?.gap ?? 99)) near = { p, gap };
      }
      s.to = near?.p;
      s.gap = near?.gap;
      peaks.push(s);
    } else if (s.d > 2 && s.r > (big ? (s.d < 9 ? 0.45 : 2) : 0.25)) {
      const R = Math.min(s.d + 1, big ? 7 : 8) * (0.75 + s.r * 0.3);
      rocks.push({ ...s, R, h: R * (big ? 1.35 : 1.8), sides: facets(5, s.r * 6) });
    }
  }
  for (const t of tiles) for (let j = -6; j < TILE + 6; j++) for (let i = -6; i < TILE + 6; i++) {
    const x = (t % W) * TILE + i, y = ((t / W) | 0) * TILE + j, p = y * PW + x;
    if (x < 1 || y < 1 || x >= PW - 1 || y >= PH - 1 || !crag[p] || high[p]) continue;
    const d = dist[p] / 3, inner = Math.min(1, d / 9);
    const wx = x + (noise(x / 8, y / 8, seed + 82) - 0.5) * 9 * inner + (noise(x / 3, y / 3, seed + 83) - 0.5) * 3 * inner;
    const wy = y + (noise(x / 8, y / 8, seed + 84) - 0.5) * 9 * inner;
    let h = 0.5 + Math.min(d * 0.7, 3 + noise(x / 9, y / 9, seed + 85) * 7);
    for (const q of peaks) {
      let v = 0;
      const dx = Math.abs(wx - q.x), dy = Math.abs(wy - q.y);
      // perfil côncavo: sopé suave, topo agudo
      if (q.h > h && dx < q.wide * 1.16 && dy < q.wide * 1.16) v = q.h * Math.max(0, 1 - reach(q.sides, wx - q.x, wy - q.y) / q.wide) ** 1.35;
      if (v > h) h = v;
      if (!q.to || Math.max(q.h, q.to.h) <= h || dx > q.gap + 38 || dy > q.gap + 38) continue;
      const ex = q.to.x - q.x, ey = q.to.y - q.y, u = clamp(((wx - q.x) * ex + (wy - q.y) * ey) / (ex * ex + ey * ey), 0, 1);
      v = (q.h + (q.to.h - q.h) * u) * (1 - 0.3 * Math.sin(u * Math.PI)) - 1.7 * reach(q.sides, wx - q.x - ex * u, wy - q.y - ey * u);
      if (v > h) h = v;
    }
    h += (Math.abs(noise(x / 6, y / 9, seed + 86) - 0.5) * 2 - 0.4) * 4 * Math.min(1, d / 14);
    for (const q of rocks) h = Math.max(h, Math.min(q.h, (q.R - reach(q.sides, x - q.x, y - q.y)) * (big ? 2.2 : 3.4)));
    high[p] = clamp(h, 0.3, d * (big ? 2.1 : 3.2) + 1);
    tiny[p] = big ? 0 : 1;
  }
}

export function buildMountains(map) {
  const { crag, dist, high, tiny } = rangesOf(map), { seed, tiles } = map;
  const px = new Uint32Array(PW * PH), part = new Int32Array(PW * PH).fill(-1);
  const stone = STONE.map(rgba), snow = SNOW.map(rgba), leaf = LEAF.map(rgba), scree = SCREE.map(rgba), edge = rgba('#2b3040'), deep = rgba('#4a5264');
  const boxes = new Map();
  for (let x = 1; x < PW - 1; x++) {
    let top = PH, front = -99; // linha mais alta já pintada nesta coluna; o que fica abaixo dela está escondido
    for (let y = PH - 2; y > 0; y--) {
      const p = y * PW + x;
      if (!crag[p]) { front = -99; continue; }
      const h = high[p], sy = Math.max(0, Math.round(y - h));
      if (sy >= top) continue;
      const from = Math.min(top - 1, y), d = dist[p] / 3;
      const hx = (high[p + 1] - high[p - 1]) / 2, hy = (high[p + PW] - high[p - PW]) / 2;
      // a borda balança alguns pixels para fora do tile: a faixa pertence à linha de pedra mais próxima
      let row = y >> 4;
      for (const o of [0, -6, 6]) if (tiles[idx(x >> 4, (y + o) >> 4)] === ROCK) { row = (y + o) >> 4; break; }
      const key = row * 64 + (x >> 6);
      let box = boxes.get(key);
      if (!box) boxes.set(key, (box = { key, row, x0: x, x1: x, y0: sy, y1: from }));
      box.x1 = x; box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, sy); box.y1 = Math.max(box.y1, from);
      for (let v = from; v >= sy; v--) {
        const n = rnd(x >> 1, v >> 1, seed + 87), dt = bayer(x, v);
        const lum = 2.15 + hx * 1.25 - Math.max(0, -hx) * 0.2 - hy * 0.12 + (n - 0.5) * 0.7 + dt * 0.45;
        let c;
        const chill = (cold ? 22 : 0) + h + (noise(x / 5, v / 7, seed + 88) - 0.5) * 13 + (hx > 0 ? 2 : -3);
        if (chill > 32) c = snow[clamp(Math.round(lum + 1.1), 0, 4)];
        else if (d < 11 && !(tiny[p] && h > 4) && noise(x / 5, v / 4, seed + 89) + dt * 0.25 > 0.42 + d * 0.035) c = leaf[clamp(Math.round(lum), 0, 3)];
        else if (h < (tiny[p] ? 3 : 9)) c = scree[clamp(Math.round(lum), 0, 4)];
        else c = stone[clamp(Math.round(lum), 0, 4)];
        px[v * PW + x] = c;
        part[v * PW + x] = key;
      }
      // contorno onde um morro da frente recorta o que está atrás
      if (front - y > (tiny[p] ? 2 : 5) && top < PH && h > 6) px[Math.min(top, PH - 1) * PW + x] = deep;
      top = sy;
      front = y;
    }
  }
  // silhueta escura só contra o céu do relevo; a base fica solta para se misturar ao chão
  for (let y = 1; y < PH - 1; y++) for (let x = 1; x < PW - 1; x++) {
    const p = y * PW + x;
    if (part[p] < 0 || (dist[p] < 12 && crag[p] && high[p] < 5)) continue;
    if (part[p - PW] < 0) px[p] = edge;
  }
  return [...boxes.values()].map(({ key, row, x0, x1, y0, y1 }) => {
    const b = new Pix(x1 - x0 + 1, y1 - y0 + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (part[y * PW + x] === key) b.d[(y - y0) * b.w + x - x0] = px[y * PW + x];
    const y = row * TILE + ROW;
    return { s: b.sprite(0, y - y0), x: x0, y };
  });
}

// chão gasto em volta das cidades e trilha até o cais
function dirtMask(map) {
  const dirt = new Uint8Array(PW * PH);
  const stamp = (cx, cy, rx, ry) => {
    for (let y = Math.max(0, Math.ceil(cy - ry)); y <= Math.min(PH - 1, cy + ry); y++) for (let x = Math.max(0, Math.ceil(cx - rx)); x <= Math.min(PW - 1, cx + rx); x++) {
      const v = 200 * (1 - Math.hypot((x - cx) / rx, (y - cy) / ry));
      if (v > dirt[y * PW + x]) dirt[y * PW + x] = v;
    }
  };
  for (const t of map.towns) {
    stamp(t.x * TILE + 8, t.y * TILE + 12, 62, 54);
    if (!t.dock) continue;
    const field = flowField(map, t.region, [[t.dock.lx, t.dock.ly]]);
    let pts = [], p = [t.x, t.y + 2];
    while (p) { pts.push([p[0] * TILE + 8, p[1] * TILE + 8]); p = nextStep(map, t.region, field, ...p); }
    for (let k = 0; k < 3; k++) pts = pts.map((q, i) => (i && i < pts.length - 1 ? [0, 1].map((a) => (pts[i - 1][a] + 2 * q[a] + pts[i + 1][a]) / 4) : q));
    for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 4; k++) {
      stamp(pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * k) / 4, pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * k) / 4, 15, 13);
    }
  }
  return dirt;
}

// ruído largo não precisa de um cálculo por pixel; o dithering esconde os degraus
function coarse(sx, sy, seed) {
  const w = PW >> 2, out = new Float32Array(w * (PH >> 2));
  for (let i = 0; i < out.length; i++) {
    // eixos inclinados: escondem a grade do ruído
    const x = (i % w) * 4, y = ((i / w) | 0) * 4;
    out[i] = noise((x + y * 0.45) / sx, (y - x * 0.45) / sy, seed);
  }
  return out;
}

const shade = (c) => (0xff000000 | (((c >> 16) & 255) * 0.8 << 16) | (((c >> 8) & 255) * 0.72 << 8) | ((c & 255) * 0.66)) >>> 0;
const TUFTS = [['l.l', 'dld', '.d.'], ['.l.l', 'ldl.', '.dd.'], ['l..', 'dl.', '.d.']];
const FLOWERS = [CREAM[4], GOLD[3], '#b7a2cf', '#e08a72'];

export function buildTerrain(map) {
  const { land, dist } = shoreOf(map);
  const tile = (x, y) => map.tiles[idx(x, y)];
  const green = raster((x, y) => tile(x, y) >= GRASS, 0.5, map.seed + 60);
  const wood = raster((x, y) => tile(x, y) === FOREST, 0.7, map.seed + 70);
  const { crag, dist: far, high } = rangesOf(map);
  const dirt = dirtMask(map);
  const px = new Uint32Array(PW * PH);
  const ramp = (a) => Uint32Array.from(a, rgba);
  const sea = ramp([...SEA].reverse()), sand = ramp(BEACH), grass = ramp([LEAF[1], LEAF[2], mix(LEAF[2], LEAF[3], 0.55), LEAF[3]]);
  const floor = ramp(['#2b4639', '#35543f', '#3f6045']), scree = ramp(SCREE), gravel = ramp([mix(SCREE[1], LEAF[1], 0.5), mix(EARTH[3], LEAF[2], 0.55)]), earth = ramp(EARTH);
  const lip = ramp(['#a88a63', '#7c6350', '#4c4a50']), foam = rgba(FOAM), turf = rgba(LEAF[0]), turfLight = rgba(LEAF[4]);
  const depth = [6, 15, 29, 47, 68];
  const swell = coarse(26, 20, 92), abyss = coarse(70, 34, 93), meadow = coarse(34, 27, 95);

  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const p = y * PW + x, q = (y >> 2) * (PW >> 2) + (x >> 2), dt = BAYER[(y & 3) * 4 + (x & 3)];
    const d = dist[p] / 3;
    if (!land[p]) {
      let k = 1;
      while (k <= 3 && (y < k || !land[p - k * PW])) k++;
      if (k <= 3) { px[p] = lip[k - 1]; continue; }
      if (d < 2.2 && noise(x / 5, y / 5, 91) > 0.38) { px[p] = foam; continue; }
      const v = d >= 84 ? 84 : d + (swell[q] - 0.5) * 18 * Math.min(1, d / 14) + dt * 4;
      let i = 0;
      while (i < 5 && v > depth[i]) i++;
      if (i === 5 && abyss[q] * 0.75 + swell[q] * 0.25 + dt * 0.1 > 0.56) i = 4;
      px[p] = sea[i];
      continue;
    }
    if (!green[p]) {
      const above = y > 1 && (green[p - PW] || green[p - 2 * PW]);
      const n = noise(x / 11, y / 8, 94) + dt * 0.25;
      px[p] = sand[above ? 1 : d < 2.6 ? 1 : d < 5 + n * 3 ? 2 : n > 0.62 ? 4 : 3];
      if (dirt[p] / 200 + dt * 0.3 > 0.5) px[p] = sand[2];
      continue;
    }
    if (y + 1 < PH && !green[p + PW]) { px[p] = turf; continue; }
    const n = meadow[q] * 0.62 + noise(x / 9, y / 7, 96) * 0.38;
    const worn = dirt[p] && dirt[p] / 200 + (noise(x / 7, y / 6, 97) - 0.5) * 0.42;
    // cascalho que escorre da serra e vai sumindo na grama
    const spill = crag[p] ? 1 : far[p] < 75 ? 1 - far[p] / 66 + (noise(x / 6, y / 5, 103) - 0.5) * 1.1 + dt * 0.35 : 0;
    if (spill > 0.62) px[p] = scree[clamp(Math.floor(n * 4 + dt * 0.9), 0, 3)];
    else if (spill > 0.46) px[p] = gravel[n + dt * 0.5 > 0.5 ? 1 : 0];
    else if (worn > 0.24) px[p] = earth[worn < 0.3 ? 1 : clamp(Math.floor(1.3 + n * 2.6 + dt * 0.7), 2, 3)];
    else if (wood[p]) px[p] = floor[clamp(Math.floor(n * 3 + dt * 0.8), 0, 2)];
    else if (worn > 0.17 && dt > 0) px[p] = earth[2];
    else px[p] = y && !green[p - PW] ? turfLight : grass[clamp(Math.floor((n - 0.22) * 6.6 + dt * 0.7), 0, 3)];
  }

  // sombra das serras, caindo para sudeste
  for (let y = 8; y < PH; y++) for (let x = 24; x < PW; x++) {
    const p = y * PW + x;
    if (far[p] > 66 || crag[p] || !land[p]) continue;
    for (let k = 3; k <= 21; k += 3) if (high[p - k - (k >> 2) * PW] > k * 1.5) { px[p] = shade(px[p]); break; }
  }

  // detalhes soltos: tufos, flores, seixos, conchas
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < PW && y < PH) px[y * PW + x] = c; };
  const stone = ramp(STONE), blade = ramp([LEAF[0], LEAF[4], PINE[2], LEAF[2]]), blooms = ramp(FLOWERS);
  for (let gy = 1; gy < PH / 9 - 1; gy++) for (let gx = 1; gx < PW / 9 - 1; gx++) {
    const r = hash2(gx, gy, 98), x = gx * 9 + ((hash2(gx, gy, 99) * 7) | 0), y = gy * 9 + ((hash2(gx, gy, 100) * 7) | 0), p = y * PW + x;
    if (!land[p] || dist[p] < 15) continue;
    if (!green[p]) {
      if (r > 0.9) { put(x, y, stone[3]); put(x + 1, y, stone[2]); put(x, y + 1, sand[1]); put(x + 1, y + 1, sand[1]); }
      else if (r > 0.84) { put(x, y, foam); put(x + 1, y, sand[1]); }
      continue;
    }
    if (dirt[p] > 50 || crag[p] || far[p] < 40) {
      if (r > (far[p] < 40 ? 0.5 : 0.78)) { put(x, y, stone[4]); put(x + 1, y, stone[2]); put(x, y + 1, stone[1]); put(x + 1, y + 1, stone[0]); }
    } else if (r < 0.34) {
      const dark = wood[p];
      TUFTS[(r * 50 | 0) % 3].forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') put(x + i, y + j, blade[ch === 'l' ? (dark ? 3 : 1) : (dark ? 2 : 0)]); }));
    } else if (r > 0.95 || (r > 0.8 && noise(x / 40, y / 40, 101) > 0.68)) {
      const c = blooms[(hash2(gx, gy, 102) * 4) | 0];
      put(x, y, c); put(x, y + 1, blade[0]); put(x + 3, y + 1, c); put(x + 3, y + 2, blade[0]);
      if (r > 0.9) { put(x + 1, y - 2, c); put(x + 1, y - 1, blade[0]); }
    }
  }
  const canvas = newCanvas(PW, PH);
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), PW, PH), 0, 0);
  return canvas;
}

// Chão molhado: escurece a terra e abre poças. ground diz onde o pingo cai: 0 água, 1 terra, 2 poça
export function buildWet(map) {
  const { land, dist } = shoreOf(map), { crag } = rangesOf(map);
  const ground = Uint8Array.from(land), rgb = new Uint8ClampedArray(PW * PH * 4);
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const p = y * PW + x;
    if (!land[p]) continue;
    const n = crag[p] || dist[p] < 18 ? 0 : noise(x / 24, y / 13, 130) * 0.65 + noise(x / 9, y / 6, 131) * 0.35;
    if (n > 0.76) ground[p] = 2;
    // beirada de lama, depois o espelho d'água, com brilho na borda de cima
    const c = n > 0.76 ? (y && ground[p - PW] !== 2 ? [168, 196, 206, 200] : [84, 118, 138, 190]) : n > 0.735 ? [30, 26, 30, 115] : [16, 24, 44, 64];
    rgb.set(c, p * 4);
  }
  const canvas = newCanvas(PW, PH);
  canvas.getContext('2d').putImageData(new ImageData(rgb, PW, PH), 0, 0);
  return { canvas, ground };
}

// ---------------------------------------------------------------- água animada
const FRAMES = 8, COLS = 128;

// ondas que chegam à praia, pré-desenhadas só nos tiles de costa
function foamAtlas(map, { land, dist }) {
  const slot = new Int32Array(W * H).fill(-1);
  let count = 0;
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    let near = false;
    for (let j = 0; j < TILE && !near; j += 3) for (let i = 0; i < TILE; i += 3) {
      const p = (ty * TILE + j) * PW + tx * TILE + i;
      if (!land[p] && dist[p] < 42) { near = true; break; }
    }
    if (near) slot[idx(tx, ty)] = count++;
  }
  const rows = Math.ceil(count / COLS), w = COLS * TILE, h = rows * FRAMES * TILE;
  const px = new Uint32Array(w * h), body = rgba(FOAM) & 0xffffff;
  for (let t = 0; t < slot.length; t++) {
    if (slot[t] < 0) continue;
    for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) {
      const x = (t % W) * TILE + i, y = ((t / W) | 0) * TILE + j, p = y * PW + x, d = dist[p] / 3;
      if (land[p] || d > 13) continue;
      const gate = noise(x / 6, y / 6, 110), phase = noise(x / 38, y / 38, 111) * 2.5;
      for (let f = 0; f < FRAMES; f++) {
        const s = (f / FRAMES + phase) % 1, front = 12 - s * 10;
        const a = Math.abs(d - front) < 0.8 && gate > 0.4 ? 0.25 + s * 0.6 : s > 0.75 && d < 3 && gate > 0.3 ? 0.5 : 0;
        if (!a) continue;
        const row = f * rows + ((slot[t] / COLS) | 0);
        px[(row * TILE + j) * w + (slot[t] % COLS) * TILE + i] = ((Math.round(a * 255) << 24) | body) >>> 0;
      }
    }
  }
  const canvas = newCanvas(w, Math.max(h, 1));
  if (h) canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), w, h), 0, 0);
  return { slot, canvas, rows };
}

export function drawWater(ctx, map, view, time) {
  const { land, dist, foam } = shoreOf(map);
  const x0 = Math.max(0, Math.floor(view.x / TILE)), x1 = Math.min(W - 1, Math.floor((view.x + view.w) / TILE));
  const y0 = Math.max(0, Math.floor(view.y / TILE)), y1 = Math.min(H - 1, Math.floor((view.y + view.h) / TILE));
  const f = Math.floor(time * 3.2) % FRAMES;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const s = foam.slot[idx(x, y)];
    if (s < 0) continue;
    let n = 1;
    while (x + n <= x1 && foam.slot[idx(x + n, y)] === s + n && (s + n) % COLS) n++;
    ctx.drawImage(foam.canvas, (s % COLS) * TILE, (f * foam.rows + ((s / COLS) | 0)) * TILE, n * TILE, TILE, x * TILE, y * TILE, n * TILE, TILE);
    x += n - 1;
  }
  const CW = 26, CH = 14;
  for (const deep of [true, false]) {
    ctx.fillStyle = deep ? '#2b5c7a' : '#8cc4bb';
    for (let cy = Math.floor(view.y / CH); cy * CH < view.y + view.h; cy++) for (let cx = Math.floor(view.x / CW); cx * CW < view.x + view.w; cx++) {
      const r = hash2(cx, cy, 120), s = Math.sin(time * 1.1 + r * 40);
      if (s < 0.1) continue;
      const x = cx * CW + ((r * 97) % 1) * 18 | 0, y = cy * CH + ((r * 53) % 1) * 10 | 0;
      if (x < 0 || y < 0 || x + 8 >= PW || y >= PH) continue;
      const p = y * PW + x;
      if (land[p] || land[p + 7] || dist[p] < 30 || dist[p + 7] < 30 || (dist[p] > 95) !== deep) continue;
      const len = s > 0.6 ? 4 : 2;
      ctx.fillRect(x + 4 - len, y, len, 1);
      ctx.fillRect(x + 4, y + 1, len, 1);
    }
  }
}

// Neve sobre a terra, por cima de buildTerrain: rareia nos caminhos, na praia e no pé das serras, e deixa a grama à vista em falhas
export function buildSnow(map) {
  const { land, dist } = shoreOf(map), { crag, high, dist: far } = rangesOf(map), dirt = dirtMask(map), { seed } = map;
  const px = new Uint32Array(PW * PH), ramp = SNOW.map(rgba), sunk = rgba(mix(SNOW[1], SNOW[2], 0.5));
  for (let y = 1; y < PH; y++) for (let x = 0; x < PW; x++) {
    const p = y * PW + x;
    if (!land[p] || dist[p] < 7) continue;
    const dt = bayer(x, y), n = noise(x / 23, y / 14, seed + 120) * 0.6 + noise(x / 7, y / 5, seed + 121) * 0.4;
    const thin = Math.max(dirt[p] / 330, crag[p] ? 0.3 : 0, (1 - dist[p] / 26) * 0.5);
    if (n + dt * 0.12 < 0.2 + thin) continue;
    px[p] = ramp[n > 0.6 + dt * 0.1 ? 4 : n > 0.36 + dt * 0.12 ? 3 : 2];
    if (!px[p - PW]) px[p] = ramp[4]; // beirada de cima pega a luz
    // sombra das serras, como no chão sem neve
    if (!crag[p] && far[p] <= 66 && x >= 24 && y >= 8) for (let k = 3; k <= 21; k += 3) if (high[p - k - (k >> 2) * PW] > k * 1.5) { px[p] = ramp[1]; break; }
  }
  for (let p = PW * (PH - 1) - 1; p > PW; p--) if (px[p] && land[p + PW] && !px[p + PW]) px[p] = sunk; // espessura da camada, embaixo
  const canvas = newCanvas(PW, PH);
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), PW, PH), 0, 0);
  return canvas;
}

// O gelo que se fecha em volta do casco de um drakkar preso
export const collarSprite = (long = 0) => memo('gelo no casco' + long, () => {
  const w = 24 + STRETCH * long, b = new Pix(w * 2 + 8, 20), X = w + 4;
  b.rect(0, 0, b.w, 20, (x, y) => {
    const e = Math.hypot((x - X) / w, (y - 9) / 8) + (noise(x / 4, y / 3, 140) - 0.5) * 0.35;
    const inner = Math.hypot((x - X) / (w - 5), (y - 3) / 8);
    return e > 1 || inner < 1 ? null : SNOW[inner < 1.13 ? 1 : e > 0.9 ? 2 : noise(x / 5, y / 3, 141) > 0.5 ? 4 : 3];
  });
  return b.sprite(X, 5);
});

// Mar congelado. tiles é o gelo de w.ice. draw desenha, da praia para o meio do canal, a fração k do gelo; crack, de 0 a 1,
// abre as rachaduras de quando ele vai derreter; holes são as placas quebradas, que se fecham da borda para o meio
export function buildIce(map, tiles) {
  const { land, dist } = shoreOf(map), set = new Set(tiles), { seed } = map;
  const mask = raster((x, y) => set.has(idx(x, y)) || map.tiles[idx(x, y)] >= SAND, 0.5, seed + 110);
  const ramp = [mix(SEA[4], SNOW[1], 0.6), SNOW[1], mix(SNOW[1], SNOW[2], 0.6), SNOW[2], SNOW[3], SNOW[4]];
  // uma volta de tiles a mais: a borda do gelo balança e passa do tile
  const near = new Set(tiles.flatMap((t) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => t + dy * W + dx))));
  const frozen = (p) => mask[p] && !land[p];
  const px = [], cracks = [];
  let far = 1;
  for (const t of tiles) far = Math.max(far, dist[(((t / W) | 0) * TILE + 8) * PW + (t % W) * TILE + 8]);
  for (const t of near) for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) {
    const x = (t % W) * TILE + i, y = ((t / W) | 0) * TILE + j, p = y * PW + x;
    if (x < 2 || y < 2 || x >= PW - 2 || y >= PH - 2 || !frozen(p)) continue;
    // placas: a emenda é onde o ruído largo cruza o meio; a luz vem de cima, à esquerda
    const seam = noise(x / 19, y / 13, seed + 111) - 0.5, slab = noise(x / 27 + 40, y / 18, seed + 112), dt = bayer(x, y);
    const line = Math.abs(seam) < 0.018;
    let c = clamp(Math.floor(1.9 + slab * 3.1 + (noise(x / 7, y / 4, seed + 113) - 0.5) * 1.6 + dt * 0.9), 2, 5);
    if (line) c = 1; else if (Math.abs(noise(x / 19, (y - 1) / 13, seed + 111) - 0.5) < 0.018) c = 5;
    if (!frozen(p - PW) && !land[p - PW]) c = 5;
    if (!frozen(p + PW) && !land[p + PW]) c = 0; else if (!frozen(p + 2 * PW) && !land[p + 2 * PW]) c = 1;
    px.push({ x, y, c: ramp[c], at: clamp(dist[p] / far, 0, 1) * 0.85 + noise(x / 6, y / 6, seed + 114) * 0.15 });
    if (Math.abs(noise(x / 9, y / 9, seed + 115) - 0.5) < 0.022 || line) cracks.push({ x, y, c: SEA[3], at: noise(x / 30, y / 30, seed + 116) });
  }
  const layer = (list) => {
    list.sort((a, b) => a.at - b.at);
    const canvas = newCanvas(PW, PH), ctx = canvas.getContext('2d');
    let n = 0;
    return { canvas, to: (k) => { for (; n < list.length && list[n].at <= k; n++) { ctx.fillStyle = list[n].c; ctx.fillRect(list[n].x, list[n].y, 1, 1); } } };
  };
  const sheet = layer(px), rifts = layer(cracks), pen = sheet.canvas.getContext('2d');
  const byTile = Map.groupBy(px, (q) => idx(q.x >> 4, q.y >> 4));
  let shown = '', open = [];
  const paint = (q, c) => { pen.fillStyle = c; pen.fillRect(q.x, q.y, 1, 1); };
  // refaz os buracos: devolve o gelo dos antigos e recorta os de agora
  function pierce(holes) {
    for (const h of open) for (const q of h.list) paint(q, q.c);
    const gone = new Set(holes.flatMap((h) => h.tiles)), firm = (x, y) => set.has(idx(x, y)) && !gone.has(idx(x, y));
    open = holes.map((h) => {
      // a sobra do gelo que passava para a água livre some junto
      const list = [...new Set(h.tiles.flatMap((t) => [t, ...[-1, 1, -W, W].map((d) => t + d).filter((n) => !set.has(n))]))].flatMap((t) => byTile.get(t) ?? []).flatMap((q) => {
        const x = q.x >> 4, y = q.y >> 4, i = q.x & 15, j = q.y & 15;
        const d = Math.min(firm(x - 1, y) ? i : 99, firm(x + 1, y) ? 15 - i : 99, firm(x, y - 1) ? j : 99, firm(x, y + 1) ? 15 - j : 99) - noise(q.x / 3, q.y / 3, seed + 117) * 5;
        return d < 0 ? [] : [{ ...q, d: Math.min(d, 14), wall: firm(x, y - 1) ? j - noise(q.x / 3, q.y / 3, seed + 117) * 5 : 99 }];
      });
      for (const q of list) if (q.wall < 3) paint(q, q.wall < 1.5 ? ramp[0] : SEA[3]); else pen.clearRect(q.x, q.y, 1, 1);
      return { ...h, list, left: list.toSorted((a, b) => b.d - a.d) };
    });
  }
  return { draw(ctx, k, crack, holes, now, sway) {
    sheet.to(k);
    const key = holes.map((h) => h.tiles[0] + ' ' + h.until).join();
    if (key !== shown) { shown = key; pierce(holes); }
    for (const h of open) { const edge = (1 - (h.until - now) / 4) * 15; while (h.left.length && h.left.at(-1).d < edge) { const q = h.left.pop(); paint(q, q.c); } }
    ctx.drawImage(sheet.canvas, 0, 0);
    // cacos boiando
    for (const h of open) if (h.until - now > 2) h.tiles.forEach((t, i) => {
      const x = (t % W) * TILE + 4 + ((hash2(t, i, 118) * 7) | 0), y = ((t / W) | 0) * TILE + 6 + ((hash2(t, i, 119) * 6) | 0) + Math.round(Math.sin(sway * 2 + t));
      ctx.fillStyle = ramp[1]; ctx.fillRect(x, y + 1, 5, 2); ctx.fillStyle = ramp[5]; ctx.fillRect(x, y, 5, 1); ctx.fillStyle = ramp[4]; ctx.fillRect(x + 1, y + 1, 3, 1);
    });
    if (crack > 0) { rifts.to(crack); ctx.drawImage(rifts.canvas, 0, 0); } } };
}

// ferramentas de desenho, para os temas da interface
export { Pix, rgba, clamp, bayer, rnd, GLYPH };
