// Ferramentas de desenho dos temas da interface: 1 pixel de desenho = 2 px de tela, sempre
import { Pix, clamp, rnd, GLYPH } from '../sprites.js';
export { Pix, clamp, rnd, rgba, bayer } from '../sprites.js';
export { noise } from '../map.js';

// do desenho para o CSS
export function uri(p) {
  const { canvas } = p.sprite(0, 0), c = document.createElement('canvas');
  c.width = p.w * 2; c.height = p.h * 2;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(canvas, 0, 0, c.width, c.height);
  return `url(${c.toDataURL()})`;
}

// ---------------------------------------------------------------- fitas que se trançam
// decide por cima / por baixo sozinho: cada fita alterna a cada cruzamento, como num nó de verdade
export function weave(ribbons) {
  const grid = new Map(), cells = (x, y) => `${Math.floor(x / 4)},${Math.floor(y / 4)}`;
  const cross = ribbons.map(() => []);
  ribbons.forEach((f, a) => {
    for (let i = 0; i + 1 < f.pts.length; i++) {
      const [x0, y0] = f.pts[i], [x1, y1] = f.pts[i + 1], near = new Set();
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const o of grid.get(cells(x0 + dx * 4, y0 + dy * 4)) ?? []) near.add(o);
      for (const [b, j] of near) {
        if (a === b && i - j < 4) continue;
        const [u0, v0] = ribbons[b].pts[j], [u1, v1] = ribbons[b].pts[j + 1];
        const d = (x1 - x0) * (v1 - v0) - (y1 - y0) * (u1 - u0);
        if (!d) continue;
        const s = ((u0 - x0) * (v1 - v0) - (v0 - y0) * (u1 - u0)) / d, t = ((u0 - x0) * (y1 - y0) - (v0 - y0) * (x1 - x0)) / d;
        if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
        const c = {};
        cross[a].push([i, c]); cross[b].push([j, c]);
      }
      const k = cells(x0, y0);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push([a, i]);
    }
  });
  ribbons.forEach((f, a) => {
    const cs = cross[a].sort((p, q) => p[0] - q[0]), zs = [];
    const ready = cs.findIndex(([, c]) => c.first !== undefined);
    let up = ready < 0 || cs[ready][1].first === !!(ready % 2);
    for (const [i, c] of cs) {
      if (c.first === undefined) c.first = up; else up = !c.first; // a segunda passada é o contrário da primeira
      zs.push([i, up ? 1 : 0]); up = !up;
    }
    f.z = f.pts.map(() => 1);
    let n = 0;
    for (let i = 0; i < f.pts.length; i++) {
      while (n + 1 < zs.length && Math.abs(zs[n + 1][0] - i) < Math.abs(zs[n][0] - i)) n++;
      if (zs.length) f.z[i] = zs[n][1];
    }
  });
  return ribbons;
}
// desenha as fitas em relevo: tint(light, d, i) recebe a luz da borda (-1 a 1), a distância do centro (0 a 1) e a posição na fita
export function emboss(b, ribbons, ink) {
  const runs = [];
  for (const f of ribbons) for (let i = 0; i < f.pts.length;) {
    let j = i;
    while (j < f.pts.length && f.z[j] === f.z[i]) j++;
    runs.push({ f, a: Math.max(0, i - 1), b: Math.min(f.pts.length, j + 1), z: f.z[i] });
    i = j;
  }
  runs.sort((p, q) => p.z - q.z);
  for (const { f, a, b: e } of runs) {
    const best = new Map(), radius = (i) => (typeof f.r === 'function' ? f.r(i / f.pts.length) : f.r);
    for (let i = a; i < e; i++) {
      const [x, y] = f.pts[i], R = radius(i) + 1.05;
      for (let py = Math.ceil(y - R); py <= y + R; py++) for (let px = Math.ceil(x - R); px <= x + R; px++) {
        const d = Math.hypot(px - x, py - y);
        if (d > R) continue;
        const k = py * b.w + px, o = best.get(k);
        if (px >= 0 && px < b.w && (!o || d - R < o[0])) best.set(k, [d - R, i, px - x, py - y, d]);
      }
    }
    for (const phase of [0, 1]) for (const [k, [, i, ox, oy, d]] of best) {
      const r = radius(i), outer = d > r + 0.05;
      if (outer !== !phase) continue;
      const x = k % b.w, y = (k / b.w) | 0;
      if (outer) { if ((i > a || i === 0) && (i < e - 1 || i === f.pts.length - 1)) b.set(x, y, ink); } else b.set(x, y, f.tint(r ? -(ox * 0.55 + oy * 0.85) / Math.max(r, 0.8) : 0, d / (r || 1), i, x, y));
    }
  }
}
// curva suave por pontos de passagem
export function curve(ps, step = 0.4) {
  const out = [], at = (i) => ps[clamp(i, 0, ps.length - 1)];
  for (let i = 0; i + 1 < ps.length; i++) {
    const [p, q, r, s] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.ceil(Math.hypot(r[0] - q[0], r[1] - q[1]) / step) || 1;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1].map((c) => 0.5 * (2 * q[c] + (r[c] - p[c]) * t + (2 * p[c] - 5 * q[c] + 4 * r[c] - s[c]) * t * t + (3 * q[c] - p[c] - 3 * r[c] + s[c]) * t ** 3)));
    }
  }
  out.push(ps.at(-1));
  return out;
}
// rachaduras: distância à fronteira entre células irregulares; sx e sy esticam as células
export function crack(x, y, sx, sy, seed) {
  const u = x / sx, v = y / sy, cx = Math.floor(u), cy = Math.floor(v);
  let a = 9, b = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const d = Math.hypot(cx + i + 0.15 + 0.7 * rnd(cx + i, cy + j, seed) - u, cy + j + 0.15 + 0.7 * rnd(cx + i, cy + j, seed + 1) - v);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return (b - a) * Math.min(sx, sy);
}

// letras do logotipo do jogo, na escala pedida; devolve a máscara
export function letters(w, h, x, y, e, T = 7, gap = 4) {
  const m = new Pix(w, h);
  for (const ch of 'SKERGARD') {
    const [wide, ...tr] = GLYPH[ch];
    for (const [ax, ay, bx, by] of tr) m.poly([[x + ax * e, y + ay * e], [x + (ax + T) * e - 1, y + ay * e], [x + (bx + T) * e - 1, y + by * e], [x + bx * e, y + by * e]], '#ffffff');
    x += (wide + gap) * e;
  }
  return m;
}
export const WORD_W = 209; // largura da palavra na escala 1

// ---------------------------------------------------------------- Futhark jovem (ramos longos), 7 de altura
export const RUNES = {
  f: ['#..#', '#.#.', '##.#', '#.#.', '##..', '#...', '#...'], u: ['##.', '#.#', '#.#', '#.#', '#.#', '#.#', '#.#'],
  þ: ['#..', '##.', '#.#', '#.#', '##.', '#..', '#..'], r: ['##.', '#.#', '#.#', '##.', '##.', '#.#', '#.#'],
  k: ['#.#', '#.#', '##.', '#..', '#..', '#..', '#..'], h: ['..#..', '#.#.#', '.###.', '..#..', '.###.', '#.#.#', '..#..'],
  n: ['.#.', '.#.', '##.', '.#.', '.##', '.#.', '.#.'], i: ['#', '#', '#', '#', '#', '#', '#'],
  a: ['.#.', '.#.', '.##', '.#.', '##.', '.#.', '.#.'], s: ['#..', '#..', '#.#', '###', '#.#', '..#', '..#'],
  t: ['..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..', '..#..'], b: ['##.', '#.#', '##.', '#..', '##.', '#.#', '##.'],
  m: ['#.#.#', '#.#.#', '.###.', '..#..', '..#..', '..#..', '..#..'], l: ['#..', '##.', '#.#', '#..', '#..', '#..', '#..'],
  R: ['..#..', '..#..', '..#..', '..#..', '.###.', '#.#.#', '#.#.#'], ':': ['.', '#', '.', '.', '.', '#', '.'],
};
// distância de cada pixel pintado até o vazio (1 = encostado nele), até max; a borda da tela conta como vazio
export function depth(p, max = 6) {
  const d = new Uint8Array(p.w * p.h).fill(max), at = (x, y) => (x < 0 || y < 0 || x >= p.w || y >= p.h || !p.d[y * p.w + x] ? 0 : 1);
  const sides4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let n = 1; n < max; n++) for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const i = y * p.w + x;
    if (!p.d[i]) { d[i] = 0; continue; }
    if (d[i] < max) continue;
    if (sides4.some(([a, b]) => (n === 1 ? !at(x + a, y + b) : x + a >= 0 && y + b >= 0 && x + a < p.w && y + b < p.h && d[i + a + b * p.w] === n - 1))) d[i] = n;
  }
  return d;
}
// língua de fogo com a base em (x, y)
export function tongue(b, x, y, h, r, shades) {
  const t = new Pix(b.w, b.h);
  for (let j = 0; j < h; j++) {
    const k = j / h, wide = r * Math.sin(Math.PI * Math.min(1, 0.32 + k * 0.72)) ** 0.8, cx = x + Math.sin(j * 0.55 + x) * (0.3 + k * 1.3);
    for (let i = -Math.ceil(wide); i <= wide; i++) if (Math.abs(i) <= wide) t.set(cx + i, y - j, shades[clamp(Math.floor((1 - Math.abs(i) / (wide + 0.6)) * 3.2 * (1 - k * 0.62) + 0.7), 0, shades.length - 1)]);
  }
  b.blit(t, 0, 0);
}
// as mesmas runas em 5 de altura, para faixas estreitas
export const RUNES_S = {
  f: ['#.#', '#.#', '##.', '##.', '#..'], u: ['##.', '#.#', '#.#', '#.#', '#.#'], þ: ['#..', '##.', '#.#', '##.', '#..'],
  r: ['##.', '#.#', '##.', '#.#', '#.#'], k: ['#.#', '#.#', '##.', '#..', '#..'], h: ['#.#.#', '.###.', '..#..', '.###.', '#.#.#'],
  n: ['.#.', '##.', '.#.', '.##', '.#.'], i: ['#', '#', '#', '#', '#'], a: ['.#.', '.##', '.#.', '##.', '.#.'],
  s: ['#..', '#.#', '###', '#.#', '..#'], t: ['.#.', '###', '.#.', '.#.', '.#.'], b: ['##.', '#.#', '##.', '#.#', '##.'],
  m: ['#.#', '#.#', '###', '.#.', '.#.'], l: ['#..', '##.', '#.#', '#..', '#..'], R: ['.#.', '.#.', '###', '#.#', '#.#'], ':': ['.', '#', '.', '#', '.'],
};
