import { Pix, rgba, rnd, noise, clamp, bayer, depth, letters, WORD_W } from './paint.js';

// l: linho (5 tons, 2 e 3 atrás do texto); lã: [escuro, meio, claro]; p: madeira do bastidor
const M = [
  { ink: '#2a1a18', thread: '#eadeb9', l: ['#a08a5e', '#c6b281', '#dccca0', '#e4d6ae', '#f3e9cb'], r: ['#6b1c1b', '#9c2d25', '#c25441'], b: ['#1c2a47', '#2f4870', '#56749a'], o: ['#8f5f1a', '#c98f2e', '#e8bd62'], k: ['#22140f', '#3b2620', '#5d4133'], w: ['#cdbb8c', '#efe4c4', '#fbf5e2'], p: ['#3a2218', '#5e3a22', '#8a5b34', '#b58350', '#dcb077'], ground: 'w' },
  { ink: '#0c0506', thread: '#53201e', l: ['#240b0e', '#33100f', '#451617', '#4b1a1a', '#5c2320'], r: ['#6e1414', '#b3261e', '#e04a30'], b: ['#0a0506', '#160a0b', '#2c1716'], o: ['#8d5a22', '#d9983a', '#f7cf70'], k: ['#050203', '#100708', '#271314'], w: ['#8f7a62', '#d6c2a0', '#f2e6ca'], p: ['#0f0a0a', '#1f1615', '#342624', '#4c3a35', '#6d574d'], ground: 'k' },
];
const EMBER = ['#8a1e10', '#e8651f', '#ffb13d'];

// ponto: lã sobre linho, o fio corre em diagonal; tint é a letra da rampa
const la = (m, tint, n = 1) => (x, y) => m[tint][clamp(n + ((x + y * 2) % 5 === 0 ? 1 : (x + y * 2) % 5 === 3 ? -(rnd(x, y, 4) > 0.45) : 0), 0, 2)];
const linen = (m) => (x, y) => {
  const thread = noise(x / 13, y, 7) > 0.82 || noise(x, y / 13, 8) > 0.84; // fio mais grosso, irregular
  return thread && rnd(x, y, 9) > 0.35 ? m.thread : m.l[(x + y) & 1 ? 3 : 2];
};
const edge = (b, m, x, y, rows, swap = {}, dir = 1, flat = 0) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = r[dir > 0 ? i : r.length - 1 - i]; if (c !== '.') b.set(x + i, y + j, flat ? m[swap[c] ?? c][1] : la(m, swap[c] ?? c)); } });

// ---------------------------------------------------------------- figuras (r vermelho, b índigo, o ocre, k escuro, w linho claro)
const F = { // 11 e 12 de altura
  ship: ['.kk........................kk..', 'k..k..........o...........k..k.', '...k.....rrrwwrrrwwrrr....k....', '...k.....rrrwwrrrwwrrr....k....', '...k.....rrrwwrrrwwrrr....k....', '..kk.....rrrwwrrrwwrrr....kk...', '..k......rrrwwrrrwwrrr.....k...', '..kk..........o...........kk...', '...kkbb.oo.rr.bb.oo.rr.bbkk....', '....kkkkkkkkkkkkkkkkkkkkkk.....', '.....rrrrrrrrrrrrrrrrrrrr......', '......kkkkkkkkkkkkkkkkkk.......'],
  horse: ['............k.k..', '...........krrr..', '..........krrrrr.', '.........krrrrrrr', 'k.rrrrrrrrrrr..rr', 'krrrrrrrrrrrr....', 'k.rrrrooorrrr....', 'k.rrrrooorrr.....', '..rrrrrrrrrr.....', '..rr.rr..rr.rr...', '..r...r..r...r...', '.kk..kk.kk..kk...'],
  warrior: ['...oo.....', '..oooo...w', '..owwo...k', '...ww....k', '..bbbbb..k', '.bbbbbbwwk', '.rrrbbb..k', 'rroorrb..k', 'rrooorr..k', '.rrrrb...k', '...k.k...k', '..kk.kk..k'],
  tree: ['......b......', '..b...b...b..', '...b..b..b...', 'o...b.b.b...o', '.b...bbb...b.', '..bb..b..bb..', '....bbbbb....', '.bb...b...bb.', '...bb.b.bb...', '.....bbb.....', '......b......', '....bbbbb....'],
  raven: ['.....kk..', '....kkkko', 'k..kkkk..', 'kkkkkkk..', '.kkkkk...', '...k.k...'],
  sun: ['....o....', '.o.ooo.o.', '..orrro..', '.orrrrro.', 'oorrrrroo', '.orrrrro.', '..orrro..', '.o.ooo.o.', '....o....'],
  wolf: ['................kk...', '...............kkkkk.', '..............kkrkkkk', 'kk..kkkkkkkkkkkkkwwk.', '.kkkkkkkkkkkkkkkrrr..', '..kkkkkkkkkkkkkkwwkk.', '..kkkkkkkkkkkk.kkkk..', '..kkkk...kkkkk.......', '.kk..kk..kk..kk......', 'kk....kk.k....kk.....', 'kkk...kkkkk...kkk....'],
};
// procissão que preenche exatamente a largura
function frieze(b, m, rag, x, y, w, tall, group, order) {
  const items = []; let sum = 0;
  for (let i = 0; ; i++) {
    const n = order[i % order.length], lg = group[n][0].length;
    if (sum + lg + (items.length + 1) * 4 > w) break;
    items.push(n); sum += lg;
  }
  const gapW = (w - sum) / items.length;
  let cx = x + gapW / 2;
  items.forEach((n, i) => {
    const rows = group[n], eaten = rag && n === 'sun' && items[i - 1] === 'wolf', px = Math.round(cx) - (eaten ? Math.round(gapW) + (tall > 8 ? 5 : 3) : 0); // no Ragnarök o lobo alcança o sol
    if (n === 'wolf') b.spares = [px - 2, y - 2, rows[0].length + 14, tall + 4];
    edge(b, m, px, y + tall - rows.length - (n === 'raven' || n === 'sun' ? Math.max(0, (tall - rows.length) >> 1) : 0), rows, rag ? (n === 'sun' ? { o: 'o', r: 'k' } : { k: 'w', b: 'r', r: 'r', w: 'w' }) : {}, 1, rag);
    if (gapW > 7 && i < items.length - 1 && !(rag && items[i + 1] === 'sun')) { const mx = Math.round(cx + rows[0].length + gapW / 2) - 1, my = y + (tall >> 1); for (const [i2, j2] of [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]) b.set(mx + i2, my + j2, la(m, 'o')); }
    cx += rows[0].length + gapW;
  });
}

// ---------------------------------------------------------------- tecido
const list = (b, m, x, y, w, h, tint) => b.rect(x, y, w, h, la(m, tint));
// losangos de Oseberg sobre lã; largura ímpar fica centrada
function diamonds(b, m, x, y, w, h, pit, tint, drip) {
  const pe = h > w, L = pe ? h : w, T = pe ? w : h, c = (T - 1) / 2, p0 = T + 1, n = Math.max(1, Math.round(L / p0)), p = L / n;
  if (T <= 7) { // estreito: passo inteiro, senão cada losango sai diferente
    const spare = (L % p0) >> 1;
    for (let s = 0; s < L; s++) for (let t = 0; t < T; t++) {
      const d = Math.abs(((s - spare + p0) % p0) - p0 / 2) + Math.abs(t - c), v = d === 0 ? drip : d === c ? tint : null;
      b.set(pe ? x + t : x + s, pe ? y + s : y + t, v ? m[v][2] : m[pit][d > c ? 0 : 1]);
    }
    return;
  }
  for (let s = 0; s < L; s++) for (let t = 0; t < T; t++) {
    const u = Math.abs((((s + 0.5) % p) - p / 2)), d = u + Math.abs(t - c);
    const v = d < 1.1 ? drip : d > c - 1.2 && d <= c - 0.1 ? tint : null;
    b.set(pe ? x + t : x + s, pe ? y + s : y + t, v ? m[v][v === tint ? 2 : 2] : m[pit][d > c ? 0 : 1]);
  }
}
function zigzag(b, m, x, y, w, h, pit, tint) {
  const pe = h > w, T = pe ? w : h, P = (T - 1) * 2 || 2;
  b.rect(x, y, w, h, (i, j) => { const s = pe ? j - y : i - x, t = pe ? i - x : j - y, k = s % P; return t === (k < T ? k : P - k) ? m[tint][2] : m[pit][(i + j) % 3 ? 1 : 0]; });
}
function star(b, m, x, y, w, h, pit, tint, mid) { // canto: estrela de oito pontas tecida
  b.rect(x, y, w, h, la(m, pit));
  const cx = x + (w - 1) / 2, cy = y + (h - 1) / 2, r = Math.min(w, h) / 2 - 1;
  b.rect(x, y, w, h, (i, j) => { const a = Math.abs(i - cx), c = Math.abs(j - cy), mx = Math.max(a, c), mn = Math.min(a, c); return mx < 1.1 && mn < 1.1 ? la(m, mid, 2)(i, j) : (mn * 2.2 < mx || Math.abs(a - c) < 0.9) && a + c <= r * 1.5 && mx <= r ? la(m, tint)(i, j) : null; });
}
function rod(b, m, x, y, w, h, step = 17, tint = 'r', tips = 1) { // vara de madeira com alças de tecido
  b.rect(x, y, w, h, (i, j) => m.p[clamp((j - y === 0 ? 3 : j - y === 1 ? 4 : j - y === h - 1 ? 1 : 2) - (noise(i / 9, j, 12) > 0.7 ? 1 : 0), 0, 4)]);
  b.rect(x, y - 1, w, 1, m.ink); b.rect(x, y + h, w, 1, m.ink);
  if (tips) for (const [cx, s] of [[x - 1, -1], [x + w, 1]]) { // bolotas torneadas
    const cy = y + (h - 1) / 2;
    b.ell(cx + s * 2, cy, h / 2 + 2.4, h / 2 + 1.8, m.ink);
    b.ell(cx + s * 2, cy, h / 2 + 1.3, h / 2 + 0.8, (i, j) => m.p[i + j < cx + s * 2 + cy - 2 ? 4 : i + j > cx + s * 2 + cy + 2 ? 1 : 3]);
    b.rect(cx - (s < 0 ? 0 : 0), y - 1, 1, h + 2, m.p[0]);
  }
  const n = Math.max(2, Math.round((w - 12) / step));
  for (let k = 0; k <= n; k++) {
    const ax = Math.round(x + 4 + ((w - 13) * k) / n);
    b.rect(ax - 1, y - 2, 7, h + 3, m.ink);
    b.rect(ax, y - 1, 5, h + 2, (i, j) => (i === ax ? m[tint][2] : i === ax + 4 ? m[tint][0] : la(m, tint)(i, j)));
  }
}
function fringe(b, m, x, y, w, tall, rag) { // fios torcidos, presos à barra; onde o pano sumiu não há fio
  for (let i = 0; i < w; i++) {
    const g = Math.floor(i / 4), k = i % 4;
    if (k === 3 || (rag && (!b.get(x + g * 4 + 1, y - 2) || noise(g / 2.3, 5, 14) > 0.72))) continue;
    const L = Math.max(2, Math.round(tall - rnd(g, 1, 15) * tall * 0.35 - (k === 1 ? 0 : 1) - (rag ? noise(g / 3, 2, 16) * tall * 0.6 : 0)));
    for (let j = 0; j < L; j++) b.set(x + i, y + j, j === 1 ? m[g % 3 === 1 ? 'b' : 'r'][k < 2 ? 2 : 1] : m.w[(k + (j >> 1)) % 3 === 2 ? 0 : k === 0 ? 2 : 1]);
    if (rag && rnd(g, 3, 17) > 0.6) b.set(x + i, y + L - 1, EMBER[k % 3]);
  }
}
// ponto corrido solto: tracinhos de 2 em 3
const basting = (b, m, x, y, w, h, tint, n = 1) => {
  for (let i = 0; i < w; i++) if (i % 4 < 2) { b.set(x + i, y, m[tint][n]); b.set(x + i, y + h - 1, m[tint][n]); }
  for (let j = 0; j < h; j++) if (j % 4 < 2) { b.set(x, y + j, m[tint][n]); b.set(x + w - 1, y + j, m[tint][n]); }
};
// Fenrir passou: bordas rasgadas, furos chamuscados na moldura, fuligem entrando no pano. pano: retângulo do tecido
function tear(b, m, cloth, core, { pit = 6, holes = 1, rare } = {}) {
  const [px, py, pw, ph] = cloth, [mx, my, mw, mh] = core, cut = new Uint8Array(b.w * b.h);
  const scorch = (x, y) => { // quanto falta para o pano existir aqui: < 0 furou
    const e = x - px, d = px + pw - 1 - x, a = py + ph - 1 - y, tooth = (v, s, q) => { const n = noise(v / 11, s, 21); if (rare) { const k = noise(v / 17, s + 6, 21); return k > 0.7 ? (k - 0.7) * 26 + rnd(v, s, 22) : -9; } return n > 0.56 ? (n - 0.56) * q * 2.4 + rnd(v, s, 22) * 1.1 : rnd(v, s, 22) * 0.8; };
    let r = Math.min(e - tooth(y, 1, pit), d - tooth(y, 2, pit), a - tooth(x, 3, pit));
    if (holes) { const gx = Math.floor(x / 37), gy = Math.floor(y / 37); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (rnd(gx + i, gy + j, 23) > 0.62) r = Math.min(r, Math.hypot(x - (gx + i + rnd(gx + i, gy + j, 24)) * 37, (y - (gy + j + rnd(gx + i, gy + j, 25)) * 37) * 1.15) - (0.4 + rnd(gx + i, gy + j, 26) * 2.6) - noise(x / 3.1, y / 3.1, 27) * 5); }
    return r;
  };
  for (let y = py; y < py + ph; y++) for (let x = px; x < px + pw; x++) {
    const inside = x >= mx && y >= my && x < mx + mw && y < my + mh, i = y * b.w + x;
    if (!b.d[i]) continue;
    if (inside) { const k = Math.min(x - mx, y - my, mx + mw - 1 - x, my + mh - 1 - y), n = noise(x / 14, y / 14, 28) - k * 0.055 + bayer(x, y) * 0.35; if (n > 0.52) b.set(x, y, m.l[n > 0.68 ? 0 : 1]); continue; }
    const p = b.spares, q = p && x >= p[0] && x < p[0] + p[2] && y >= p[1] && y < p[1] + p[3] ? 9 : scorch(x, y);
    if (q < 0) { b.d[i] = 0; cut[i] = 1; } else if (q < 1.1) b.set(x, y, noise(x / 8, y / 8, 29) > 0.55 ? EMBER[rnd(x, y, 30) > 0.6 ? 2 : 1] : rnd(x, y, 29) > 0.5 ? EMBER[0] : m.k[0]); else if (q < 2.4) b.set(x, y, m.k[0]); else if (q < 4 && bayer(x, y) > -0.05) b.set(x, y, m.k[1]);
  }
}

function frame(w, h, rag, { t, g, outer, size }) {
  const m = M[rag], b = new Pix(w + outer[1] + outer[3], h + outer[0] + outer[2]), L = linen(m);
  const x0 = outer[3] - g[3], y0 = outer[0] - g[0], W = w + g[1] + g[3], H = h + g[0] + g[2], core = [x0 + t[3], y0 + t[0], W - t[1] - t[3], H - t[0] - t[2]], [mx, my, mw, mh] = core;
  if (size === 'large' || size === 'medium') {
    const G = size === 'large', py = y0 + (G ? 2 : 3), cloth = [x0, py, W, H - (py - y0)];
    b.rect(...cloth, m.ink); b.rect(x0 + 1, py, W - 2, cloth[3] - 1, L);
    // laterais de losangos entre listras, faixa de cima em zigue-zague, procissão embaixo
    for (const lx of [x0 + 1, x0 + W - t[1] + 1]) {
      const lw = (lx < x0 + 9 ? t[3] : t[1]) - 2;
      list(b, m, lx, my - 1, lw, mh + 2, 'o'); diamonds(b, m, lx + 1, my, lw - 2, mh, 'r', 'o', 'w');
    }
    const ty = py + (G ? 2 : 3), th = my - ty - 1;
    if (G) { list(b, m, x0 + 1, ty, W - 2, th, 'r'); zigzag(b, m, x0 + 1, ty + 1, W - 2, th - 2, 'b', 'o'); } else zigzag(b, m, x0 + 1, ty - 1, W - 2, th + 1, 'b', 'o');
    const fy = my + mh + 1, fh = y0 + H - fy - 2;
    if (G) {
      b.rect(x0 + 1, fy, W - 2, fh, rag ? la(m, 'k', 1) : L);
      list(b, m, x0 + 1, fy - 1, W - 2, 1, 'b'); list(b, m, x0 + 1, fy, W - 2, 1, 'o'); list(b, m, x0 + 1, y0 + H - 2, W - 2, 1, 'r');
      frieze(b, m, rag, x0 + 16, fy + 1, W - 32, fh - 1, F, ['ship', 'warrior', 'warrior', 'tree', 'horse', 'wolf', 'sun', 'horse', 'warrior', 'ship', 'raven', 'tree', 'warrior', 'horse']);
      for (const cx of [x0 + 1, x0 + W - t[1] + 1]) star(b, m, cx, fy - 1, t[1] - 2, fh + 1, 'b', 'o', 'r');
    } else { // na partida, só geometria: losangos de 5 de altura leem bem; figuras miúdas viram ruído
      const by = y0 + H - 6;
      for (let j = my + mh; j < by; j++) b.rect(x0 + 1, j, W - 2, 1, m[j === by - 1 ? 'o' : 'r'][1]);
      diamonds(b, m, x0 + 1, by, W - 2, 5, 'b', 'o', 'w');
    }
    // costura entre a moldura bordada e o linho
    b.rect(mx, my, mw, 1, m.k[1]); b.rect(mx, my, 1, mh, m.k[1]); b.rect(mx + mw - 1, my, 1, mh, m.k[1]);
    if (rag) tear(b, m, cloth, core, G ? { pit: 11 } : { rare: 1, holes: 0 });
    if (outer[2] - g[2] > 2) { const c = new Pix(b.w, b.h); c.d.set(b.d); fringe(c, m, x0 + 1, y0 + H - 1, W - 2, outer[2] - g[2], rag); c.outline(m.ink); b.under(() => b.blit(c, 0, 0)); }
    if (G) rod(b, m, x0 - 3, y0 - 2, W + 6, 4, 27, 'r'); else rod(b, m, x0 + 1, y0 + 1, W - 2, 3, 26, 'r', 0);
  } else { // bastidor: ripas finas amarradas nos cantos, o linho esticado por um alinhavo
    b.rect(x0, y0, W, H, m.ink); b.rect(x0 + 1, y0 + 1, W - 2, H - 2, L);
    const e = 3;
    b.rect(x0 + 1, y0 + 1, W - 2, e - 1, (i, j) => m.p[j === y0 + 1 ? 4 : noise(i / 9, 1, 12) > 0.6 ? 2 : 3]); b.rect(x0 + 1, y0 + H - e, W - 2, e - 1, (i, j) => m.p[j === y0 + H - 2 ? 1 : noise(i / 9, 2, 12) > 0.6 ? 2 : 3]);
    b.rect(x0 + 1, y0 + 1, e - 1, H - 2, (i, j) => m.p[i === x0 + 1 ? 4 : noise(3, j / 9, 12) > 0.6 ? 2 : 3]); b.rect(x0 + W - e, y0 + 1, e - 1, H - 2, (i, j) => m.p[i === x0 + W - 2 ? 1 : noise(4, j / 9, 12) > 0.6 ? 2 : 3]);
    b.rect(x0 + e, y0 + e, W - e * 2, 1, m.k[1]); b.rect(x0 + e, y0 + e, 1, H - e * 2, m.k[1]); b.rect(x0 + e, y0 + H - e - 1, W - e * 2, 1, m.k[2]); b.rect(x0 + W - e - 1, y0 + e, 1, H - e * 2, m.k[2]);
    if (size !== 'thin') basting(b, m, x0 + e + 1, y0 + e + 1, W - e * 2 - 2, H - e * 2 - 2, 'r');
    if (rag) tear(b, m, [x0, y0, W, H], [x0 + e, y0 + e, W - e * 2, H - e * 2], { pit: 3, holes: 0 });
    for (const [cx, cy] of [[x0, y0], [x0 + W - 5, y0], [x0, y0 + H - 5], [x0 + W - 5, y0 + H - 5]]) { b.rect(cx, cy, 5, 5, m.ink); b.rect(cx + 1, cy + 1, 3, 3, (i, j) => ((i + j - cx - cy) % 2 ? m.r[1] : m.w[1])); }
  }
  return b;
}
const CARD = { t: [11, 14, 15, 14], g: [3, 3, 3, 3], outer: [9, 12, 11, 12], size: 'large' };
const PANEL = { t: [8, 7, 6, 7], g: [3, 1, 1, 1], outer: [6, 1, 2, 1], size: 'medium' };
const SHEET = { t: [8, 9, 8, 9], g: [3, 3, 3, 3], outer: [6, 3, 9, 3], size: 'medium' };
const PLATE = { t: [4, 5, 5, 5], g: [2, 2, 2, 2], outer: [2, 2, 2, 2] };
const MAP = { t: [4, 4, 4, 4], g: [2, 1, 1, 2], outer: [2, 1, 1, 2], size: 'thin' };

// ---------------------------------------------------------------- pequenas, 9 fatias (canto de 5)
// retalho de lã com alinhavo: [contorno, luz, pano, fio, sombra], ponto
function patch(c, stitch, { w = 38, h = 24, full } = {}) { // 28 no meio: múltiplo do ponto, a costura não quebra
  const b = new Pix(w, h);
  b.rect(0, 0, w, h, c[0]);
  b.rect(1, 1, w - 2, h - 2, (x, y) => (y === 1 || x === 1 ? c[1] : y === h - 2 || x === w - 2 ? c[4] : (x + y) & 1 ? c[2] : c[3]));
  if (stitch) for (let i = 3; i < w - 3; i++) for (const y of [3, h - 4]) if (full || (i + 3) % 4 < 2) b.set(i, y, stitch);
  if (stitch) for (let j = 3; j < h - 3; j++) for (const x of [3, w - 4]) if (full || (j + 3) % 4 < 2) b.set(x, j, stitch);
  if (full === 2) for (let i = 1; i < w - 1; i++) for (let j = 1; j < h - 1; j++) if (i < 3 || j < 3 || i > w - 4 || j > h - 4) b.set(i, j, c[(i + j) % 4 < 2 ? 1 : 4]); // cordão torcido em volta
  for (const x of [0, w - 1]) for (const y of [0, h - 1]) b.d[y * w + x] = 0;
  return b;
}
function box(m, rag, ticked) {
  const b = new Pix(10, 10);
  b.rect(0, 0, 10, 10, m.ink); b.rect(1, 1, 8, 8, m.l[4]); b.rect(1, 1, 8, 1, m.r[1]); b.rect(1, 8, 8, 1, m.r[1]); b.rect(1, 1, 1, 8, m.r[1]); b.rect(8, 1, 1, 8, m.r[1]);
  if (ticked) { const o = rag ? m.o : m.b; for (let i = 0; i < 6; i++) { b.set(2 + i, 2 + i, o[1]); b.set(7 - i, 2 + i, o[rag ? 2 : 0]); } b.rect(4, 4, 2, 2, o[rag ? 2 : 0]); }
  return b;
}
const skins = (rag) => {
  const m = M[rag], k = m.ink;
  const N = rag
    ? { n: [k, '#4a2a28', '#221113', '#1c0e10', '#0c0506'], h: [k, '#8f3a2e', '#3d1817', '#351414', '#1c0a0b'], on: [k, '#fff6df', '#e6d3b0', '#dcc7a2', '#9c8566'], off: [k, '#431b1b', '#3b1617', '#371415', '#2a0f10'], big: [k, '#ffe7a2', '#eeb04a', '#e6a640', '#a5651f'], bigH: [k, '#fff6d8', '#fbcf6e', '#f5c55f', '#c98230'] }
    : { n: ['#4a3024', '#f0e2bb', '#cdb582', '#c7ae7a', '#8d7347'], h: ['#4a3024', '#fffbe8', '#f4e8c6', '#eee0ba', '#b99c66'], on: ['#3a0f10', '#c25441', '#f3dc9c', '#efd692', '#6b1c1b'], off: ['#a8925f', '#e0d1a4', '#d9c999', '#d4c391', '#b9a470'], big: ['#3a0f10', '#d8674f', '#a5302a', '#9c2c26', '#641718'], bigH: ['#3a0f10', '#f09a78', '#bf4334', '#b53d30', '#7d201e'] };
  return {
    bt: patch(N.n, rag ? m.r[1] : '#8a6a44'), 'bt-h': patch(N.h, rag ? m.o[1] : m.r[1]), 'bt-on': rag ? patch(N.on, m.r[1]) : patch(N.on, '#9c2d25', { full: 2 }), 'bt-off': patch(N.off), 'bt-liso': patch(N.n),
    big: patch(N.big, rag ? '#7a3a12' : m.o[2], { full: 1 }), 'big-h': patch(N.bigH, rag ? '#7a3a12' : '#fbe7a8', { full: 1 }),
    mod: patch(rag ? N.n : ['#4a3024', '#fbf5e2', '#efe3c0', '#ebdeb8', '#b39c69'], rag ? m.r[0] : '#b39c69'), 'mod-h': patch(N.h, rag ? m.o[1] : m.r[1]),
    'mod-on': patch(rag ? [k, '#f7cf70', '#45150f', '#3c120e', '#b3261e'] : N.on, rag ? '#d9983a' : '#9c2d25', { full: 2 }),
    pl: patch(rag ? [k, m.r[1], m.l[2], m.l[3], m.r[0]] : [k, m.p[3], m.l[3], m.l[2], m.p[2]], m.r[1]), key: patch(rag ? [k, k, '#0a0405', '#0a0405', '#6e1414'] : ['#2a1a18', '#5d4133', '#3b2620', '#35211b', '#22140f'], null, { w: 16, h: 14 }),
    chk: box(m, rag, 0), 'chk-on': box(m, rag, 1),
  };
};

// ---------------------------------------------------------------- logotipo: a tapeçaria inteira pendurada, com a saga embaixo do nome
const G = { // 20 de altura
  rider: ['...........oo.............', '..........oooo..........w.', '..........owwo..........k.', '...........ww...........k.', '..........bbbb.......r..k.', '.........bbbbbb.....rrr.k.', '.........bbbbwwww..rrkrrk.', '.........bbbb...k.rrrrrrrr', '........kbbbbkkkkrrrrrk.rr', 'k..rrrrrrkbbkrrrrrrrrr..k.', 'kkrrrrrrroobborrrrrrrr..k.', 'k.rrrrrrrrobborrrrrrr...k.', 'k.rrrrrrrrrbbrrrrrrrr.....', 'k.rrrrrrrr.bb.rrrrrrr.....', '..rrrrrrr..kk..rrrrrr.....', '..rrr.rr.......rr..rrr....', '..rr..rr.......rr...rr....', '..r....rr......r.....rr...', '..r.....r......r......r...', '.kk....kk.....kk.....kk...'],
  warrior: ['....ooo......', '...ooooo...w.', '...ooooo..www', '...owwwo...k.', '...kwwwk...k.', '....kkk....k.', '...bbbbb...k.', '..bbbbbbb..k.', '.bbbbbbbbwwk.', '.rrrrbbbbwwk.', 'rroorrbbb..k.', 'rroooorbb..k.', 'roookoorb..k.', 'rroooorbb..k.', 'rroorrbb...k.', '.rrrrbbb...k.', '...bbbbb...k.', '...kk.kk...k.', '...kk.kk...k.', '..kkk.kkk..k.'],
  wolf: ['.......................k..k........', '......................kkkkkk.......', '.....................kkkkkkkkkk....', '....................kkkkrrkkkkkkk..', 'kk.................kkkkkrrkkkkkkkkk', 'kkk......kkkkkkkkkkkkkkkkkkkkwkkwkk', '.kkk..kkkkkkkkkkkkkkkkkkkkkrrrr....', '..kkkkkkkkkkkkkkkkkkkkkkkkkrrrrrr..', '...kkkkkkkkkkkkkkkkkkkkkkkkkwkkw...', '....kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.', '....kkkkkkkkkkkkkkkkkkkkk.kkkkkkk..', '....kkkkkkkkkkkkkkkkkkkk...........', '...kkkkkkk....kkkkkkkkkk...........', '..kkkkkk........kkkkkkkkk..........', '.kkkkkk..........kkk..kkkk.........', '.kkk.kkk.........kk.....kkk........', 'kkk...kkk........kk......kkk.......', 'kk.....kk.........kk......kk.......', 'kkk....kkk........kkk.....kkk......', '.kkk....kkk........kkk.....kkk.....'],
};
function bigShip(b, m, rag, x, y) { // 46 x 22
  const tint = rag ? 'w' : 'k', base = y + 21;
  b.rect(x + 22, y, 2, 14, la(m, tint)); // mastro
  b.rect(x + 11, y + 1, 24, 10, (i, j) => la(m, ((i - x - 11) / 4 | 0) % 2 ? 'w' : 'r')(i, j)); b.rect(x + 10, y, 26, 1, la(m, tint));
  for (let i = 0; i < 46; i++) {
    const u = Math.abs(i - 22.5) / 22.5, top = Math.round(base - 6 - 13 * u ** 3.4), pit = Math.round(base - 11 * u ** 2.6);
    for (let j = top; j <= Math.max(pit - 1, top + 1); j++) b.set(x + i, j, la(m, j === top || j >= pit - 1 ? tint : (j - top) % 3 === 0 ? 'o' : rag ? 'b' : 'r'));
  }
  for (const [cx, d] of [[x, 1], [x + 45, -1]]) edge(b, m, d > 0 ? cx - 1 : cx - 3, y - 2, ['.ccc.', 'cc.cc', 'c..cc', '..cc.', '.cc..'].map((r) => r.replaceAll('c', tint)), {}, d);
  for (let i = 0; i < 7; i++) { const sx = x + 9 + i * 4; b.rect(sx, base - 8, 3, 3, la(m, 'rob'[i % 3])); b.set(sx + 1, base - 7, m.w[2]); }
}
function bigTree(b, m, rag, x, y) { // 23 x 21, a árvore de Överhogdal
  const c = rag ? 'r' : 'b', cx = x + 11;
  b.rect(cx, y + 1, 1, 20, la(m, c)); b.rect(cx - 3, y + 20, 7, 1, la(m, c)); b.rect(cx - 1, y + 17, 3, 3, la(m, c));
  for (const [j, r] of [[4, 4], [8, 7], [12, 10], [16, 11]]) for (const s of [-1, 1]) for (let i = 1; i <= r; i++) {
    const py = y + j - Math.round((i / r) ** 2 * 4) + (i < 3 ? 1 : 0);
    b.set(cx + s * i, py, la(m, c)); if (i === r) { b.set(cx + s * i, py - 1, m.o[2]); b.set(cx + s * i, py - 2, m.o[1]); } else if (i % 3 === 0) b.set(cx + s * i, py - 1, la(m, c));
  }
  b.set(cx, y, m.o[2]);
}
function bigSun(b, m, rag, x, y) { // 19 x 19; no Ragnarök, sol negro com a coroa em brasa
  const c = 9;
  for (let j = 0; j < 19; j++) for (let i = 0; i < 19; i++) {
    const d = Math.hypot(i - c, j - c), a = Math.atan2(j - c, i - c), radius = Math.cos(a * 8);
    if (d < 5) b.set(x + i, y + j, rag ? m.k[0] : m.r[d < 2 ? 2 : 1]); else if (d < 6.5) b.set(x + i, y + j, m.o[2]); else if (d < 9.6 && radius > 0.35) b.set(x + i, y + j, rag ? m.r[2] : m.o[1]);
  }
}
function drawLogo(rag) {
  const w = 472, h = 126, m = M[rag], b = new Pix(w, h), e = 1.45, x = 44, W = w - 88, y = 12, H = 98;
  b.rect(x, y, W, H, m.ink); b.rect(x + 1, y, W - 2, H - 1, linen(m));
  zigzag(b, m, x + 1, y + 2, W - 2, 4, 'b', 'o'); list(b, m, x + 1, y + 6, W - 2, 1, 'r');
  const fy = y + H - 28;
  if (rag) b.rect(x + 1, fy, W - 2, 26, la(m, 'k'));
  list(b, m, x + 1, fy - 2, W - 2, 1, 'r'); list(b, m, x + 1, fy - 1, W - 2, 1, 'o'); list(b, m, x + 1, y + H - 3, W - 2, 1, 'o'); list(b, m, x + 1, y + H - 2, W - 2, 1, 'r');
  for (const lx of [x + 1, x + W - 10]) { diamonds(b, m, lx + 1, y + 7, 7, fy - y - 9, 'r', 'o', 'w'); list(b, m, lx, y + 7, 1, fy - y - 9, 'o'); list(b, m, lx + 8, y + 7, 1, fy - y - 9, 'o'); }
  const t = rag ? { k: 'w', b: 'r' } : {}, by = fy + 23;
  bigShip(b, m, rag, x + 12, by - 21);
  edge(b, m, x + 70, by - 19, G.warrior, t); edge(b, m, x + 90, by - 19, G.warrior, t);
  bigTree(b, m, rag, x + 113, by - 20);
  edge(b, m, x + 147, by - 19, G.rider, t);
  const wolf = rag ? 191 : 186; b.spares = [x + 180, fy, 70, 26];
  if (rag) bigSun(b, m, rag, x + 219, by - 21);
  edge(b, m, x + wolf, by - 19, G.wolf, t);
  if (!rag) bigSun(b, m, rag, x + 230, by - 20);
  edge(b, m, x + 262, by - 19, G.rider, t, 1);
  edge(b, m, x + 300, by - 19, G.warrior, t);
  bigShip(b, m, rag, x + 324, by - 21);
  // letras em ponto cheio, contornadas por um cordão
  const x0 = Math.round((w - WORD_W * e) / 2), y0 = y + 11, mask = letters(w, h, x0, y0, e), d = depth(mask, 6), on = (i, j) => mask.get(i, j) !== 0, face = new Pix(w, h), tone = rag ? m.w : m.r;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (on(i, j)) {
    const n = d[j * w + i], light = !on(i - 1, j) || !on(i, j - 1), s = (i + j * 2) % 4;
    face.set(i, j, n === 1 ? tone[light ? 2 : 0] : s === 0 ? tone[2] : s === 2 && rnd(i, j, 41) > 0.35 ? tone[0] : tone[1]);
  }
  face.outline(m.ink);
  if (!rag) { const c = new Pix(w, h); c.d.set(face.d); c.outline(m.o[1]); for (let i = 0; i < c.d.length; i++) if (c.d[i] === rgba(m.o[1]) && !face.d[i] && (i % w + (i / w | 0)) % 4 === 0) c.d[i] = rgba(m.o[0]); face.under(() => face.blit(c, 0, 0)); } else face.outline(m.ink);
  if (rag) tear(b, m, [x, y, W, H], [x + 14, y + 8, W - 28, H - 40], { pit: 15 });
  b.blit(face, 0, 0);
  const c = new Pix(w, h); c.d.set(b.d); fringe(c, m, x + 1, y + H - 1, W - 2, 13, rag); c.outline(m.ink); b.under(() => b.blit(c, 0, 0));
  rod(b, m, x - 8, y - 5, W + 16, 5, 30, 'r');
  return b;
}

// o que o tema veste; rails: cores da moldura das barras de vida, em 5 tons
export default {
  skins, frame, logo: drawLogo,
  rails: (rag) => (rag ? M[1].p : null),
  frames: { card: CARD, config: CARD, dict: CARD, panel: PANEL, sheet: SHEET, stats: PLATE, clans: PLATE, tools: PLATE, map: MAP, nav: MAP },
};
