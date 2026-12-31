import { Pix, rgba, rnd, noise, clamp, bayer, weave, emboss, crack, depth, letters, WORD_W, RUNES, RUNES_S } from './paint.js';

// g: granito (6 tons), f: face do texto (4), dye: ocre das runas (escuro, meio, claro)
const M = [
  { ink: '#1a1c22', g: ['#3a3f46', '#575e64', '#777f82', '#989f9d', '#b7bbb2', '#d6d6c8'], f: ['#44474a', '#4b4e50', '#4f5355', '#575b5c'], dye: ['#7a2316', '#a8331d', '#c9502e'], moss: ['#4c5a35', '#6d7a41', '#959a55'] },
  { ink: '#080b11', g: ['#151c26', '#273340', '#3d4e5d', '#5d7282', '#86a0af', '#b9d0da'], f: ['#10161b', '#141b20', '#182026', '#23303a'], dye: ['#7d0d14', '#e0202a', '#ff6a4d'], moss: null },
];
const ICE = ['#4d7086', '#85adc0', '#b9d8e2', '#e8f6f8'];
// a saga do Ragnarök, um capítulo por lado da pedra, na ordem em que a serpente dá a volta (começa na cauda, embaixo)
const SAGA = [
  'fimbuluitr kumR', // Fimbulvetr kømr: vem o grande inverno
  'ulfR klaubiR sul : stiurnuR huirfa', // úlfr gleypir sól, stjǫrnur hverfa: o lobo engole o sol, as estrelas somem
  'miþkarþsurmR ris uR sia : þur tribR urm auk filR sialfR : iarþ rifnaR', // Miðgarðsormr rís ór sjá, Þórr drepr orm ok fellr sjálfr, jǫrð rifnar
  'surtR briniR haim : himin klufnaR', // Surtr brennir heim, himinn klofnar: Surtr queima o mundo, o céu se fende
  'iarþ kumR ub krun', // jǫrð kømr upp grœn: a terra volta, verde
];
// painéis da partida; a segunda frase é real, da pedra de Skarpåker (Sö 154): "a terra vai se fender, e o alto céu"
const STRIP = ['surtR briniR haim : iarþ sal rifna uk ubhimin'];

// grão do granito: cristais claros e escuros; n é o tom de base
const grit = (ramp, n, s = 1) => (x, y) => ramp[clamp(n + (rnd(x, y, s) > 0.93 ? 1 : 0) - (rnd(x, y, s + 1) > 0.9 ? 1 : 0) + (noise(x / 9, y / 7, s + 2) + bayer(x, y) * 0.3 > 0.74 ? 1 : 0) - (noise(x / 8, y / 8, s + 3) + bayer(x, y) * 0.3 > 0.76 ? 1 : 0), 0, ramp.length - 1)];

const HEAD = [ // de perfil, olho em amêndoa e lábio enrolado (estilo Urnes); o corpo entra pela esquerda, linhas 4 a 10
  '.......kkkkkkkkkkk...........',
  '....kkkhhhhhhhhhhhkkk........',
  '..kkhhhhhhhhhhhhhhhhhkkk.....',
  'kkhhhhlllkkkkkkllllhhhhhkk...',
  'hhhllllkkeeeeeekklllllhhhhkk.',
  'lllllkkeeekkkeeeekklllllllllk',
  'llllllkkeekkkeeekkllllllllkk.',
  'lllllllkkeeeeekklllmmmmmkkk..',
  'mlllllllkkkkkkllmmmkkkkk.....',
  'mmmllllllllllmmmkkkmlllmkk...',
  'mmmmmmllllmmmmkk..kkmmlllmk..',
  'kkkkmmmmmmmkkk......kkkmllk..',
  '...kkkmmmkk............kkk...',
  '......kkk....................',
];
const HEAD_S = ['..kkkkkk.....', 'kkllllllkk...', 'lllkkkklllkk.', 'llkeekekllllk', 'lllkkkkmmmkk.', 'mmllmmmkkk...', 'mmmmmmkllkk..', 'kkkkkk.kkk...'];

// corpo da serpente: faixa lisa entre dois sulcos, com as runas de um sulco ao outro, como nas pedras de Uppland
function serpent(b, m, rag, pts, half, { runes, sides, tail = 0 }) {
  const col = new Map(), tall = half * 2 + 1, cleanAt = [], band = new Set();
  if (runes) {
    const font = half === 3 ? RUNES : RUNES_S, wide = (t) => [...t].reduce((n, ch) => n + (ch === ' ' ? 2 : font[ch][0].length + 2), -2);
    sides.forEach(([a, z], i) => {
      let text = runes[i];
      while (text && wide(text) > z - a - 2) text = text.slice(0, Math.max(0, text.lastIndexOf(' : '))); // em painel estreito sai a última frase inteira, nunca meia palavra
      const spare = z - a - wide(text);
      if (text) cleanAt.push([a + (spare >> 1) - 2, z - (spare >> 1) + 2]);
      let s = a + (spare >> 1); // centrado: cada lado tem frases inteiras
      for (const ch of text) {
        if (ch === ' ') { s += 2; continue; }
        const g = font[ch];
        for (let u = 0; u < g[0].length; u++) for (let j = 0; j < tall; j++) if (g[j][u] === '#') col.set(`${s + u},${j - half}`, 1);
        s += g[0].length + 2;
      }
    });
  }
  const best = new Map(), R = half + 1.45;
  pts.forEach(([x, y, dx, dy], i) => {
    for (let py = Math.ceil(y - R); py <= y + R; py++) for (let px = Math.ceil(x - R); px <= x + R; px++) {
      const d = Math.hypot(px - x, py - y), k = py * b.w + px;
      if (d <= R && (!best.has(k) || d < best.get(k)[0])) best.set(k, [d, i, (px - x) * dy - (py - y) * dx, dx, dy]);
    }
  });
  const bright = grit(m.g, rag ? 1 : 4, 21); // no gelo o corpo escurece para as runas acesas saltarem
  for (const [k, [d, i, side, dx, dy]] of best) {
    const x = k % b.w, y = (k / b.w) | 0, s = pts[i][4], thin = tail ? Math.min(1, (s + 2) / tail) : 1, r = half * thin;
    const t = Math.round(-side); // negativo: lado de fora
    if (d > r + 1.45) continue;
    if (cleanAt.some(([a, z]) => s >= a && s <= z)) band.add(k);
    if (d > r + 0.45) { b.set(x, y, rag ? m.ink : m.g[0]); continue; }
    if (col.has(`${s},${t}`)) { b.set(x, y, m.dye[1]); continue; }
    // relevo: a borda virada para a luz clareia, a outra escurece
    const nx = -dy * Math.sign(t) * -1, ny = dx * Math.sign(t) * -1, light = Math.abs(t) >= r - 0.5 ? -(nx * -0.5 + ny * -0.85) : 0;
    b.set(x, y, light > 0.4 ? m.g[rag ? 3 : 5] : light < -0.4 ? m.g[rag ? 0 : 3] : bright(x, y));
  }
  // luz na tinta: o canto de baixo do sulco pega claridade
  for (const [k, [, i, side]] of best) { const s = pts[i][4], t = Math.round(-side); if (col.has(`${s},${t}`)) { const x = k % b.w, y = (k / b.w) | 0; if (rag ? (t === 0 || rnd(x, y, 5) > 0.72) : rnd(x, y, 5) > 0.8) b.set(x, y, m.dye[rag ? 2 : rnd(x, y, 6) > 0.5 ? 2 : 0]); } }
  return band; // pixels do texto, que neve, geada e trinca não cobrem
}
// contorno retangular de cantos redondos, em pontos [x, y, dx, dy, s]; começa e termina embaixo
function loopPath(xe, yt, xd, yb, R, r, start, stop) {
  const p = [], sides = [];
  let s = 0;
  const straight = (x0, y0, x1, y1) => {
    const n = Math.abs(x1 - x0) + Math.abs(y1 - y0), dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0), a = s;
    for (let i = 0; i < n; i++) p.push([x0 + dx * i, y0 + dy * i, dx, dy, s++]);
    sides.push([a, s]);
  };
  const arc = (cx, cy, q, a0) => {
    const n = Math.ceil(q * Math.PI);
    for (let i = 0; i < n; i++) { const a = a0 + (i / n) * (Math.PI / 2); p.push([cx + q * Math.cos(a), cy + q * Math.sin(a), -Math.sin(a), Math.cos(a), Math.round(s + i / 2)]); }
    s += Math.round(n / 2);
  };
  straight(start, yb, xe + r, yb); arc(xe + r, yb - r, r, Math.PI / 2);
  straight(xe, yb - r, xe, yt + R); arc(xe + R, yt + R, R, Math.PI);
  straight(xe + R, yt, xd - R, yt); arc(xd - R, yt + R, R, -Math.PI / 2);
  straight(xd, yt + R, xd, yb - r); arc(xd - r, yb - r, r, 0);
  straight(xd - r, yb, stop, yb);
  return { p, sides };
}
// laje de borda irregular: talhada, lascada, com luz em cima e à esquerda
function slab(b, m, x0, y0, W, H, { R, r, hump = 0, rough = 2.4, s = 1, tone = 2 }) {
  const rx = R * 1.1;
  for (let y = y0 - hump - 1; y < y0 + H; y++) for (let x = x0; x < x0 + W; x++) {
    const i = x - x0 + 0.5, j = y - y0 + 0.5, top = -hump * Math.sin((Math.PI * i) / W) ** 0.7 * (0.75 + 0.5 * noise(x / 31, 1, s)) + noise(x / 6, 1, s + 1) * rough * 0.7;
    if (j < top || j > H - noise(x / 7, 9, s + 2) * rough * 0.8 || i < noise(y / 7, 3, s + 3) * rough * 0.8 || i > W - noise(y / 6, 5, s + 4) * rough * 0.8) continue;
    const outer = (cx, cy, qx, qy) => ((i - cx) / qx) ** 2 + ((j - cy) / qy) ** 2 > 1 + (noise(x / 3, y / 3, s + 5) - 0.5) * 0.25;
    if (j < R && ((i < rx && outer(rx, R, rx, R)) || (i > W - rx && outer(W - rx, R, rx, R)))) continue;
    if (j > H - r && ((i < r && outer(r, H - r, r, r)) || (i > W - r && outer(W - r, H - r, r, r)))) continue;
    b.set(x, y, grit(m.g, tone, s + 6)(x, y));
  }
  const on = (x, y) => b.get(x, y) !== 0, src = b.d.slice();
  const ha = (x, y) => x >= 0 && y >= 0 && x < b.w && y < b.h && src[y * b.w + x];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (on(x, y)) {
    if (!ha(x - 1, y) || !ha(x + 1, y) || !ha(x, y - 1) || !ha(x, y + 1)) b.set(x, y, m.ink);
    else if (!ha(x, y - 2) || !ha(x - 2, y)) b.set(x, y, m.g[tone + (rnd(x, y, s) > 0.2 ? 2 : 1)]);
    else if (!ha(x, y - 3)) b.set(x, y, m.g[tone + 1]);
    else if (!ha(x, y + 2) || !ha(x + 2, y)) b.set(x, y, m.g[tone - 2]);
    else if (!ha(x, y + 3)) b.set(x, y, m.g[tone - 1]);
  }
}
// rosto do texto: rebaixado e polido, grão quase apagado e riscos soltos de cinzel
function face(b, m, x, y, w, h) {
  b.rect(x, y, w, h, (i, j) => {
    const g = rnd(i, j, 31), z = noise(i / 23, j / 9, 32) + bayer(i, j) * 0.5, c = (i * 2 + j * 3) % 97 < 2 && noise(i / 9, j / 9, 33) > 0.66;
    return m.f[c ? 3 : g > 0.965 ? 3 : g < 0.05 ? 0 : z > 0.72 ? 2 : 1];
  });
  b.rect(x, y, w, 1, m.ink); b.rect(x, y, 1, h, m.ink); b.rect(x + 1, y + 1, w - 1, 1, m.f[0]); b.rect(x + 1, y + 1, 1, h - 1, m.f[0]);
  b.rect(x, y + h - 1, w, 1, m.g[4]); b.rect(x + w - 1, y, 1, h, m.g[3]);
}
function moss(b, m, core, s, amount = 0.7) {
  const [mx, my, mw, mh] = core;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const v = b.get(x, y);
    if (!v || v === rgba(m.ink) || (x >= mx && y >= my && x < mx + mw && y < my + mh) || m.dye.some((c) => v === rgba(c)) || v === rgba(m.g[4])) continue; // o musgo poupa a faixa das runas
    const n = noise(x / 11, y / 11, s) * 0.7 + noise(x / 3, y / 3, s + 1) * 0.3;
    if (n > amount) b.set(x, y, m.moss[n > amount + 0.07 ? (rnd(x, y, s) > 0.7 ? 2 : 1) : 0]);
  }
}
// Fimbulwinter: geada entrando pelas bordas, neve em cima, pingentes embaixo, trincas que sangram
function freeze(b, core, { snow = 3, drip = 9, clear = new Set() } = {}) {
  const [mx, my, mw, mh] = core, m = M[1], f = depth(b, 6), dye = m.dye.map(rgba);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const i = y * b.w + x;
    if (!b.d[i] || clear.has(i) || dye.includes(b.d[i])) continue;
    const inside = x >= mx && y >= my && x < mx + mw && y < my + mh;
    const c = crack(x, y, 58, 41, 71), t = noise(x / 27, y / 27, 72);
    if (c < 0.6 && t > 0.4) { b.set(x, y, !inside && t > 0.5 ? m.dye[t > 0.6 ? 1 : 0] : m.ink); continue; }
    if (!inside && c < 1.6 && t > 0.4) { b.set(x, y, m.g[4]); continue; }
    const rim = inside ? Math.min(x - mx, y - my, mx + mw - 1 - x, my + mh - 1 - y) : f[i];
    const g = noise(x / 8, y / 8, 73) + noise(x / 2.5, y / 2.5, 74) * 0.35 - rim * (inside ? 0.17 : 0.09) + bayer(x, y) * 0.25;
    if (inside) { if (g > 0.8 && rim > 0) b.set(x, y, m.f[3]); } else if (g > 0.78) b.set(x, y, ICE[g > 0.98 ? 2 : g > 0.86 ? 1 : 0]);
  }
  const on = (x, y) => b.get(x, y) !== 0, src = new Pix(b.w, b.h); src.d.set(b.d);
  for (let x = 0; x < b.w; x++) {
    let y = 0; while (y < b.h && !src.get(x, y)) y++; // neve assentada no alto
    if (y < my && src.get(x, y + 2)) {
      const a = Math.round(noise(x / 9, 1, 75) * (snow + 2) - 0.6);
      for (let j = -Math.min(a, 2); j < a; j++) if (!clear.has((y + j) * b.w + x)) b.set(x, y + j, ICE[j < a - 1 ? 3 : 2]);
      if (a > 0) { if (!clear.has((y + a) * b.w + x)) b.set(x, y + a, ICE[1]); b.set(x, y - Math.min(a, 2) - 1, m.ink); }
    }
    y = b.h - 1; while (y > 0 && !src.get(x, y)) y--; // pingentes
    const n = Math.floor(x / 5), cx = n * 5 + 2 + Math.floor(rnd(n, 1, 76) * 2), strong = noise(n / 3.1, 2, 77), h = strong > 0.42 ? Math.round((0.35 + 0.65 * rnd(n, 3, 78)) * drip * strong * 1.5) : 0, d = Math.abs(x - cx);
    if (y > my + mh - 3 && h > 2 && d < 2) for (let j = 0; j < (d ? h * 0.45 : h); j++) b.set(x, y + j, ICE[x < cx ? 3 : x > cx ? 0 : j > h - 3 ? 2 : j < 2 ? 1 : 2]);
  }
  return on;
}

function frame(w, h, rag, { t, g, outer, size, R, r, hump = 0, drip }) {
  const m = M[rag], b = new Pix(w + outer[1] + outer[3], h + outer[0] + outer[2]);
  const x0 = outer[3] - g[3], y0 = outer[0] - g[0], W = w + g[1] + g[3], H = h + g[0] + g[2], core = [x0 + t[3], y0 + t[0], W - t[1] - t[3], H - t[0] - t[2]];
  slab(b, m, x0, y0, W, H, { R, r, hump });
  // o miolo acompanha os cantos redondos da pedra
  const before = new Pix(b.w, b.h); before.d.set(b.d);
  face(b, m, ...core);
  let clear;
  if (size === 'large') {
    const xe = x0 + 8, xd = x0 + W - 9, yt = y0 + 6, yb = y0 + H - 8, mid = x0 + (W >> 1);
    const { p, sides } = loopPath(xe, yt, xd, yb, 13, 8, mid - 32, mid + 48);
    // cantos: a pedra cobre o que ficaria para fora da curva da faixa
    for (const [cx, cy, sx, sy, q] of [[xe + 13, yt + 13, -1, -1, 9], [xd - 13, yt + 13, 1, -1, 9], [xe + 8, yb - 8, -1, 1, 4], [xd - 8, yb - 8, 1, 1, 4]]) for (let j = 0; j < 13; j++) for (let i = 0; i < 13; i++) if (Math.hypot(i, j) > q) { const x = cx + sx * i, y = cy + sy * j, v = before.get(x, y); if (v) b.set(x, y, v); }
    clear = serpent(b, m, rag, p, 3, { runes: SAGA, sides: sides.map(([a, z], i) => (i === 0 ? [a + 24, z] : i === 4 ? [a, z - 2] : [a, z])), tail: 26 });
    // nó de união no meio e a cabeça que fecha a volta
    const loop = (f) => { const pts = []; for (let u = -31; u <= 21; u += 0.25) pts.push([mid + u, yb + f * 4.3 * Math.sin((u + 31) * Math.PI / 13)]); return pts; };
    const tint = (n) => (light) => (n ? m.dye[light > 0.4 ? 2 : light < -0.3 ? 0 : 1] : m.g[(light > 0.4 ? 5 : light < -0.3 ? 2 : 4) - rag]);
    emboss(b, weave([{ pts: loop(1), r: 1.1, tint: tint(0) }, { pts: loop(-1), r: 1.1, tint: tint(1) }]), m.g[0]);
    const head = new Pix(29, 14); head.art(0, 0, HEAD, { k: m.ink, h: m.g[rag ? 4 : 5], l: m.g[rag ? 2 : 4], m: m.g[rag ? 1 : 3], e: m.dye[rag ? 2 : 1] }); head.flip(); b.blit(head, mid + 22, yb - 7);
  } else if (size === 'medium') {
    const yt = y0 + 4, xa = x0 + 10, xb = x0 + W - 6, p = [];
    for (let x = xa; x <= xb; x++) p.push([x, yt, 1, 0, x - xa]);
    clear = serpent(b, m, rag, p, 2, { runes: STRIP, sides: [[6, xb - xa - 18]] });
    const c = new Pix(13, 8); c.art(0, 0, HEAD_S, { k: m.ink, l: m.g[rag ? 3 : 4], m: m.g[rag ? 1 : 3], e: m.dye[rag ? 2 : 1] });
    b.blit(c, x0 + W - 15, yt - 4); c.flip(); b.blit(c, x0 + 2, yt - 4);
    for (const [x, q] of [[x0 + (t[3] >> 1), 1], [x0 + W - (t[1] >> 1) - 1, 1]]) for (let y = y0 + 12; y < y0 + H - 8; y++) b.set(x, y, m.dye[(y >> 2) % 5 ? 1 : 0]) ;
  }
  if (rag) freeze(b, core, { drip, clear, snow: size === 'large' ? 3 : 1.2 }); else moss(b, m, core, 41 + (W % 7), size ? 0.7 : 0.72);
  return b;
}
const CARD = { t: [11, 14, 15, 14], g: [3, 3, 3, 3], outer: [14, 6, 14, 6], size: 'large', R: 17, r: 11, hump: 7, drip: 13 };
const BOX = { ...CARD, hump: 3 };
const PANEL = { t: [8, 7, 6, 7], g: [3, 1, 1, 1], outer: [6, 1, 2, 1], size: 'medium', R: 4, r: 4, drip: 3 };
const SHEET = { t: [8, 9, 7, 9], g: [3, 3, 2, 3], outer: [6, 4, 10, 3], size: 'medium', R: 5, r: 5, drip: 9 };
const PLATE = { t: [4, 5, 5, 5], g: [2, 2, 2, 2], outer: [4, 2, 7, 2], R: 4, r: 4, drip: 6 };
const MAP = { t: [5, 4, 6, 5], g: [2, 1, 1, 2], outer: [4, 1, 2, 2], R: 4, r: 4, drip: 3 };

// ---------------------------------------------------------------- logotipo: letras cavadas e pintadas numa pedra deitada
function drawLogo(rag) {
  const w = 472, h = 126, m = M[rag], b = new Pix(w, h), e = 1.5, x0 = Math.round((w - WORD_W * e) / 2), y0 = 20;
  const lx = 46, lw = w - 92, ly = 14, lh = 90;
  slab(b, m, lx, ly, lw, lh, { R: 20, r: 12, hump: 7, rough: 3, s: 9, tone: rag ? 2 : 3 });
  // a trança do jogo, em relevo de pedra e tinta, com uma cabeça em cada ponta
  const cy = ly + lh - 12, make = (f) => { const pts = []; for (let x = 104; x <= w - 104; x += 0.3) pts.push([x, cy + f * 4.6 * Math.sin(((x - 104) * Math.PI) / 13.2)]); return pts; };
  emboss(b, weave([[1, 0], [-1, 1]].map(([f, n]) => ({ pts: make(f), r: 1.6, tint: (light) => (n ? m.dye[light > 0.45 ? 2 : light < -0.35 ? 0 : 1] : m.g[(light > 0.45 ? 5 : light < -0.35 ? 2 : 4) - (rag ? 1 : 0)]) }))), m.ink);
  // uma serpente de pedra com olho vermelho, a outra vermelha com olho branco
  const heads = () => {
    const c = new Pix(29, 14), d = new Pix(29, 14);
    c.art(0, 0, HEAD, { k: m.ink, h: m.g[rag ? 4 : 5], l: m.g[rag ? 3 : 4], m: m.g[rag ? 1 : 3], e: m.dye[rag ? 2 : 1] });
    d.art(0, 0, HEAD, { k: m.ink, h: m.dye[2], l: m.dye[1], m: m.dye[0], e: rag ? '#f4fbfb' : '#eceada' });
    b.blit(d, w - 105, cy - 7); c.flip(); b.blit(c, 76, cy - 7);
  };
  heads();
  const mask = letters(w, h, x0, y0, e), d = depth(mask, 7), on = (x, y) => mask.get(x, y) !== 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (on(x, y)) {
      const n = d[y * w + x], shade = !on(x, y - 1) || !on(x - 1, y), light = !on(x, y + 1) || !on(x + 1, y), worn = noise(x / 4, y / 3, 91) * 0.6 + rnd(x, y, 92) * 0.4;
      if (rag) b.set(x, y, n === 1 ? m.ink : n === 2 ? m.dye[0] : n < 5 ? (bayer(x, y) + n - 3.5 > 0 ? m.dye[2] : m.dye[1]) : bayer(x, y) + n - 5.6 > 0 ? '#ffd9b8' : '#ff9a6b');
      else b.set(x, y, shade ? m.ink : !on(x, y - 2) || !on(x - 2, y) ? '#4e130d' : light ? m.dye[2] : worn > 0.7 ? m.dye[2] : worn < 0.2 ? m.dye[0] : m.dye[1]);
    } else if (b.get(x, y)) {
      if (on(x, y - 1) || on(x - 1, y)) b.set(x, y, rag ? m.dye[0] : '#eceada');
      else if (rag && (on(x, y - 2) || on(x - 2, y) || on(x + 1, y) || on(x, y + 1)) && bayer(x, y) > -0.1) b.set(x, y, m.dye[0]);
      else if (!rag && (on(x + 1, y) || on(x, y + 1))) b.set(x, y, m.g[2]);
    }
  }
  if (rag) freeze(b, [lx + 14, ly + 6, lw - 28, lh - 12], { snow: 4, drip: 15 }); else { moss(b, m, [lx + 16, ly + 5, lw - 32, lh - 14], 57, 0.66); heads(); } // o musgo não cobre as cabeças
  return b;
}

// ---------------------------------------------------------------- blocos pequenos, 9 fatias (canto de 5)
// c: [contorno, luz, claro, meio, grão, sombra]
function block(c, { w = 40, h = 24, frieze, corner, whole } = {}) {
  const b = new Pix(w, h);
  b.rect(1, 1, w - 2, h - 2, (x, y) => (y === 1 || x === 1 ? c[1] : y === h - 2 || x === w - 2 ? c[5] : y === 2 || x === 2 ? c[2] : rnd(x, y, 3) > 0.94 && x > 4 && x < w - 5 && y > 4 && y < h - 5 ? c[4] : c[3]));
  if (frieze) { b.rect(3, 3, w - 6, 1, frieze); b.rect(3, h - 4, w - 6, 1, frieze); b.rect(3, 3, 1, h - 6, frieze); b.rect(w - 4, 3, 1, h - 6, frieze); }
  // lascas: cada canto quebra de um jeito
  if (!whole) for (const [x, y] of [[1, 1], [2, 1], [1, 2], [w - 2, 1], [w - 2, h - 2], [w - 3, h - 2], [w - 2, h - 3], [1, h - 2]]) b.d[y * w + x] = 0;
  if (corner) for (const x of [3, w - 5]) for (const y of [3, h - 5]) b.rect(x, y, 2, 2, corner);
  b.outline(c[0]);
  return b;
}
function box(m, rag, ticked) {
  const b = new Pix(10, 10);
  b.rect(0, 0, 10, 10, m.ink); b.rect(1, 1, 8, 8, m.g[3]); b.rect(1, 1, 8, 1, m.g[5]); b.rect(1, 1, 1, 8, m.g[5]); b.rect(2, 2, 6, 6, rag ? m.f[0] : '#26282b'); b.rect(2, 2, 6, 1, m.ink); b.rect(2, 2, 1, 6, m.ink);
  if (ticked) { b.line(3, 3, 6, 6, m.dye[2]); b.line(6, 3, 3, 6, m.dye[2]); b.line(3, 4, 5, 6, m.dye[1]); b.line(7, 3, 4, 6, m.dye[2]); }
  return b;
}
const skins = (rag) => {
  const m = M[rag], k = m.ink;
  const N = rag
    ? { n: [k, '#86a0af', '#3d4e5d', '#26323d', '#2f3d49', '#111922'], h: [k, '#e8f6f8', '#6f8d9e', '#3a4b59', '#465a69', '#1a2530'], off: [k, '#2b3843', '#1d262e', '#181f26', '#1c242c', '#0d1217'], big: ['#1a0306', '#ff8a6d', '#e63a34', '#bb1720', '#c8222a', '#5e0a10'], bigH: ['#1a0306', '#ffd9b8', '#ff6a4d', '#cf242a', '#dd3336', '#7d0d14'] }
    : { n: [k, '#989f9d', '#5e6567', '#3c4043', '#45494b', '#25282c'], h: [k, '#d6d6c8', '#8a908d', '#55595a', '#606463', '#2e3235'], off: [k, '#5e6365', '#4a4e51', '#434749', '#474b4d', '#33363a'], big: [k, '#f0997a', '#cf5a38', '#a8331d', '#b03a22', '#5a170f'], bigH: [k, '#ffd2ae', '#e2734b', '#b8401f', '#c24b28', '#6b1c10'] };
  // o marcado é um só, na partida e no menu: pedra tingida com friso de ocre-vermelho e pontos claros nos cantos
  const marked = block(rag ? [k, '#ff8a6d', '#e0202a', '#3a1820', '#44202a', '#7d0d14'] : [k, '#f2b083', '#cf6a38', '#5c3427', '#66402f', '#9c4a22'], { frieze: rag ? '#e0202a' : '#cf6a38', corner: rag ? '#ff9a6b' : '#f3d9a8' });
  return {
    bt: block(N.n), 'bt-h': block(N.h), 'bt-on': marked, 'bt-off': block(N.off),
    big: block(N.big, { frieze: rag ? '#ff9a6b' : '#f0c9a0' }), 'big-h': block(N.bigH, { frieze: '#fff0d0' }),
    mod: block(N.n), 'mod-h': block(N.h),
    'mod-on': marked,
    pl: block([k, m.g[4], m.g[3], m.f[1], m.f[2], m.g[1]]), key: block([k, k, k, rag ? '#0d1217' : '#26282b', rag ? '#0d1217' : '#26282b', m.g[rag ? 2 : 1]], { w: 16, h: 14, whole: 1 }),
    chk: box(m, rag, 0), 'chk-on': box(m, rag, 1),
  };
};

// o que o tema veste; rails: cores da moldura das barras de vida, em 5 tons
export default {
  skins, frame, logo: drawLogo,
  rails: (rag) => (rag ? M[1].g.slice(0, 5) : [M[0].g[0], M[0].g[1], M[0].g[2], M[0].g[3], M[0].g[5]]),
  frames: { card: CARD, config: BOX, dict: BOX, panel: PANEL, sheet: SHEET, stats: PLATE, clans: PLATE, tools: PLATE, map: MAP, nav: { ...PLATE, t: MAP.t } },
};
