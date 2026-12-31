import { Pix, rgba, rnd, noise, clamp, bayer, weave, emboss, curve, crack, depth, tongue, letters, WORD_W } from './paint.js';

// a mesma madeira nos dois modos: só a rampa troca, e o fogo entra por cima
const M = [
  { ink: '#1b0f12', v: ['#3a2119', '#5c3622', '#855430', '#ae7a44', '#d3a463', '#efd195'], f: ['#2f1d17', '#38231b', '#40281e', '#493023'], pit: '#26140f', iron: ['#2b2a33', '#4b4d59', '#757b86', '#a9b2b7'] },
  { ink: '#0b0708', v: ['#120c0d', '#1f1616', '#312525', '#473837', '#62504c', '#88736a'], f: ['#160e0e', '#1b1211', '#201615', '#261b19'], pit: '#3d0f0a', iron: ['#5a1710', '#b03a18', '#ee7a26', '#ffd36b'] },
];
const EMBER = ['#5a140e', '#a82c14', '#e8651f', '#ffb13d', '#ffe9a3'];

// veio: índice na rampa clara (0 a 5) ao longo do comprimento u, na largura v
const grain = (u, v, s) => 3 + (noise(u / 17, v / 1.4, s) > 0.68 ? 1 : 0) - (noise(u / 13, v / 1.1, s + 3) > 0.7 ? 1 : 0) - (rnd(u / 5, v, s + 5) > 0.965 ? 1 : 0);

// viga com luz de cima e da esquerda; deitada ou em pé
function beam(b, m, x, y, w, h, s, pe = h > w) {
  b.rect(x, y, w, h, (i, j) => {
    const u = pe ? j : i, v = pe ? i - x : j - y, L = (pe ? w : h) - 1;
    const edge = v === 0 ? 2 : v === 1 ? 1 : v === L ? -2 : v === L - 1 ? -1 : 0;
    return m.v[clamp(grain(u, v, s) + edge - (pe ? 0 : 0), 0, 5)];
  });
  const e = (i, j, w, h) => b.rect(i, j, w, h, m.ink);
  e(x - 1, y - 1, w + 2, 1); e(x - 1, y + h, w + 2, 1); e(x - 1, y - 1, 1, h + 2); e(x + w, y - 1, 1, h + 2);
}
// rebaixo escavado, com sombra da borda de cima e luz na de baixo
function recess(b, m, x, y, w, h) {
  b.rect(x, y, w, h, m.pit);
  (b.groove ??= []).push([x, y, w, h]);
  b.rect(x - 1, y - 1, w + 2, 1, m.v[0]); b.rect(x - 1, y - 1, 1, h + 2, m.v[0]);
  b.rect(x - 1, y + h, w + 2, 1, m.v[5]); b.rect(x + w, y - 1, 1, h + 2, m.v[4]);
}
function nail(b, m, x, y) {
  b.rect(x - 1, y - 1, 4, 4, m.v[0]);
  b.rect(x, y, 2, 2, m.iron[2]); b.set(x, y, m.iron[3]); b.set(x + 1, y + 1, m.iron[1]);
}
const carve = (m, bright) => (light, d) => m.v[clamp((bright ? 4 : 3) + (light > 0.45 ? 1 : light < -0.35 ? -2 : 0), 0, 5)];

// Urnes: a fera larga ondula, a serpente fina passa por cima e por baixo dela. v escolhe o desenho
function urnes(b, m, x, y, w, h, P = 22, v = 0) {
  const pe = h > w, L = pe ? h : w, T = (pe ? w : h) / 2, n = Math.max(1, Math.round(L / P)), p = L / n, k = (2 * Math.PI) / p;
  const xy = (s, t) => (pe ? [x + T - 0.5 + t, y + s] : [x + s, y + T - 0.5 + t]);
  const make = (r, bright, f) => { const pts = []; for (let u = -2; u <= L + 2; u += 0.3) pts.push(xy(...f(u))); return { pts, r, tint: carve(m, bright) }; };
  const g = T > 4 ? 1.6 : 1.1, C = T - g - 0.6, D = T - 1.6, fs = [];
  if (v === 0) fs.push(make(g, 1, (u) => [u, C * Math.sin(k * u)]), make(0.6, 0, (u) => [u, -D * Math.sin(k * u)]));
  if (v === 1) fs.push(make(g, 1, (u) => [u, C * Math.sin(k * u)]), make(0.6, 0, (u) => [u, -D * Math.sin(k * u)]), make(0.6, 0, (u) => [u, D * Math.cos(k * u)]));
  if (v === 4) for (const f of [0, 1]) fs.push(make(0.7, !f, (u) => [u, (T - 1.4) * Math.sin(k * u + f * Math.PI)]));
  if (v === 2) for (const f of [0, 1, 2]) fs.push(make(1.05, f !== 1, (u) => [u, (T - 1.7) * Math.sin(k * u + (f * 2 * Math.PI) / 3)]));
  if (v === 3) fs.push(make(1.05, 1, (u) => [u + p * 0.19 * Math.sin(2 * k * u), C * 1.05 * Math.sin(k * u)]), make(1.05, 0, (u) => [u + p * 0.19 * Math.sin(2 * k * u), -C * 1.05 * Math.sin(k * u)]));
  const c = new Pix(b.w, b.h);
  emboss(c, weave(fs), m.ink);
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const v = c.get(i, j); if (v) b.set(i, j, v); }
}
// cabeça de dragão das empenas, olhando para a direita; o pescoço nasce em (0..9, h). tall: altura do pescoço
function dragonHead(m, rag, tall = 27) {
  const b = new Pix(38, tall), z = (pts, r, tint) => { const c = curve(pts); return { pts: c, r, tint, z: c.map(() => 1) }; };
  const t = carve(m, 1), dark = carve(m, 0);
  const neckTint = (light, d, i) => { const c = t(light, d); return i % 11 < 2 && light < 0.5 ? m.v[1] : c; };
  emboss(b, [z([[13, 7], [7, 3], [3, 5], [4, 9], [7, 8]], (k) => 1.5 - k * 0.7, dark)], m.ink); // crina enrolada
  emboss(b, [z([[15, 14], [22, 16], [27, 20], [31, 19]], (k) => 2.3 - k * 1.2, dark)], m.ink); // queixo
  emboss(b, [z([[18, 13], [25, 15], [30, 14], [34, 16]], 0.5, () => (rag ? EMBER[3] : '#b0402c'))], m.ink); // língua
  emboss(b, [z([[5, tall + 3], [5, tall - 6], [6, 17], [11, 11], [16, 10]], (k) => 4.6 - k * 0.6, neckTint)], m.ink);
  emboss(b, [z([[13, 9], [20, 8], [27, 10], [31, 9], [32, 6], [29, 5]], (k) => (k < 0.3 ? 4.2 - k * 3 : 3.3 - (k - 0.3) * 3.4), t)], m.ink); // focinho com a ponta enrolada
  emboss(b, [z([[13, 5], [16, 2], [22, 1]], (k) => 1.6 - k, dark)], m.ink); // orelha
  b.rect(16, 7, 5, 2, m.ink); b.rect(17, 6, 4, 4, m.ink); b.rect(17, 7, 3, 2, rag ? EMBER[3] : '#fff3d0'); b.set(19, 8, rag ? EMBER[4] : m.ink); b.set(19, 7, rag ? EMBER[4] : m.ink);
  for (const [x, y] of [[23, 13], [27, 14]]) { b.set(x, y, '#efe6cd'); b.set(x, y + 1, '#efe6cd'); } // presas
  return b;
}
// versão pequena, para as pontas da viga de #panel e #sheet
const HEAD_S = [
  '....kkk.............',
  '...khhhk..kkkk......',
  '..khkkhhkkhhmk......',
  '..khk.khhhmkk.......',
  '...k.khhHHHkkkkkk...',
  '....khhHkwwkHHhhhkk.',
  '...khhhHkkkkhhhhhhhk',
  '...khhhhhhhhhhhhkhhk',
  '..khhmhhhhmmmmmmmkk.',
  '..khmmhhkkkkkkkkk...',
  '..khhmhkrrwkrwk.....',
  '..khmmhhkkkkkkkk....',
  '..khhmmhhhhhhhmk....',
  '..khmmdkmmmmmmk.....',
  '..khhmdkkkkkkk......',
];
function dragonSmall(m, rag) {
  const b = new Pix(20, 15);
  b.art(0, 0, HEAD_S, { k: m.ink, H: m.v[5], h: m.v[4], m: m.v[3], d: m.v[1], w: rag ? EMBER[3] : '#fff3d0', r: rag ? EMBER[2] : '#b0402c' });
  return b;
}
const mirror = (p) => { p.flip(); return p; };

// fundo de pranchas deitadas, baixo contraste para o texto
function planks(b, m, x, y, w, h, tall = 21) {
  b.rect(x, y, w, h, (i, j) => {
    const v = j - y, n = (v / tall) | 0, q = v % tall, seam = Math.floor(w * (0.25 + 0.5 * rnd(n, 7, 2)));
    if (q === tall - 1 || (i - x === seam && h > tall)) return m.f[0];
    if (q === 0) return m.f[3];
    const g = noise((i + n * 57) / 26, v / 1.5, 11);
    return m.f[g > 0.7 ? 1 : g < 0.2 ? 3 : 2];
  });
}
// fogo por cima do desenho pronto: borda comida, rachas com brasa. core: retângulo do texto, onde quase não arde
function burn(b, core, d = 0) { // d: quanto o calor custa a pegar; nas molduras finas a brasa fica em poucos focos
  const [mx, my, mw, mh] = core;
  const eaten = depth(b, 5);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const i = y * b.w + x;
    if (eaten[i] && eaten[i] <= noise(x / 5, y / 5, 31) * 5.4 - 2.6) b.d[i] = 0;
  }
  const f = depth(b, 3);
  b.groove ??= [];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const i = y * b.w + x;
    if (!b.d[i]) continue;
    const inside = x >= mx && y >= my && x < mx + mw && y < my + mh, heat = noise(x / 19, y / 19, 41) * 0.75 + noise(x / 7, y / 7, 42) * 0.25;
    if (inside) {
      const rim = Math.min(x - mx, y - my, mx + mw - 1 - x, my + mh - 1 - y), c = crack(x, y, 44, 17, 51);
      if (c < 0.55 && noise(x / 31, y / 23, 52) > 0.42) b.set(x, y, rim < 5 && heat > 0.5 ? EMBER[rim < 2 ? 1 : 0] : '#100a0a');
      continue;
    }
    if (f[i] === 1) { if (heat > 0.55 + d) b.set(x, y, EMBER[heat > 0.68 ? 2 : 1]); continue; }
    if (b.groove.some(([cx, cy, cw, ch]) => x >= cx && y >= cy && x < cx + cw && y < cy + ch)) { // entre as fitas entalhadas arde a brasa
      if (b.d[i] === rgba(M[1].pit)) b.set(x, y, EMBER[clamp(Math.floor((heat - 0.3) * 8 + bayer(x, y) * 0.7), 0, 3)]);
      continue;
    }
    const c = crack(x, y, 9, 6, 61);
    if (c < 0.6 && heat > 0.42 + d) b.set(x, y, EMBER[clamp(Math.floor((heat - 0.42 - d) * 11) + 1, 1, 3)]);
    else if (c < 1.5 && heat > 0.56 + d) b.set(x, y, EMBER[heat > 0.66 ? 1 : 0]);
    else if (c < 0.6 && (!d || heat > 0.5)) b.set(x, y, '#0b0708');
  }
}
// o fogo sobe junto aos dois dragões e morre para o meio, onde só restam focos soltos
const flames = (b, x0, x1, y) => {
  for (let x = x0, i = 0; x < x1; x += 3 + Math.floor(rnd(i, 4, 72) * 3), i++) {
    const e = x - x0, d = x1 - x, near = Math.max(Math.exp(-((e / 34) ** 2)), 0.88 * Math.exp(-((d / 45) ** 2))), hot = Math.max(0, noise(x / 11, 6, 71) - 0.66) * 2.3;
    const h = Math.round((near * 21 + hot * 11) * (0.5 + 0.55 * rnd(x, 2, 72)));
    if (h > 3) tongue(b, x + rnd(x, 1, 73) * 2, y, h, Math.min(4.2, 1.2 + h / 5), EMBER.slice(1));
  }
};

// t: grossura da moldura; g: quanto ela cresce para fora; outer: tela em volta. Tudo [cima, direita, baixo, esquerda]
function frame(w, h, rag, { t, g, outer, size }) {
  const m = M[rag], b = new Pix(w + outer[1] + outer[3], h + outer[0] + outer[2]);
  const x0 = outer[3] - g[3], y0 = outer[0] - g[0], W = w + g[1] + g[3], H = h + g[0] + g[2];
  const xi = x0 + t[3], yi = y0 + t[0], wi = W - t[1] - t[3], hi = H - t[0] - t[2];
  planks(b, m, xi, yi, wi, hi);
  if (size === 'large') {
    beam(b, m, x0 + 2, y0 + 1, W - 4, t[0] - 2, 3); beam(b, m, x0 + 2, y0 + H - t[2] + 1, W - 4, t[2] - 2, 4);
    const lx = x0 + t[3] + 2, lw = W - t[1] - t[3] - 4;
    recess(b, m, lx, y0 + 2, lw, t[0] - 4); urnes(b, m, lx, y0 + 2, lw, t[0] - 4, 17, 2);
    recess(b, m, lx, y0 + H - t[2] + 3, lw, t[2] - 6); urnes(b, m, lx, y0 + H - t[2] + 3, lw, t[2] - 6, 34, 0);
    for (const [px, pw, s] of [[x0, t[3], 5], [x0 + W - t[1], t[1], 6]]) {
      beam(b, m, px + 1, y0 + 1, pw - 2, H - 2, s);
      const cy = y0 + t[0] + 1, ch = H - t[0] - t[2] - 2;
      recess(b, m, px + 3, cy, pw - 6, ch); urnes(b, m, px + 3, cy, pw - 6, ch, 31, 0);
      for (const [cy2, ct] of [[y0, t[0]], [y0 + H - t[2], t[2]]]) { // cantoneira de ferro com cravos
        const q = [px + 2, cy2 + 2, pw - 4, ct - 4];
        b.rect(q[0] - 1, q[1] - 1, q[2] + 2, q[3] + 2, m.ink);
        b.rect(...q, (i, j) => m.iron[i === q[0] || j === q[1] ? 2 : i === q[0] + q[2] - 1 || j === q[1] + q[3] - 1 ? 0 : 1]);
        for (const i of [q[0] + 1, q[0] + q[2] - 3]) for (const j of [q[1] + 1, q[1] + q[3] - 3]) { b.rect(i, j, 2, 2, m.iron[0]); b.set(i, j, m.iron[3]); }
      }
    }
  } else if (size === 'medium') {
    for (const [px, pw, s] of [[x0, t[3], 5], [x0 + W - t[1], t[1], 6]]) beam(b, m, px + 1, y0 + 3, pw - 2, H - 4, s);
    beam(b, m, x0 + 1, y0 + H - t[2] + 1, W - 2, t[2] - 2, 4);
    beam(b, m, x0 + 1, y0 + 1, W - 2, t[0] - 2 + 1, 3);
    recess(b, m, x0 + 21, y0 + 2, W - 42, t[0] - 3); urnes(b, m, x0 + 21, y0 + 2, W - 42, t[0] - 3, 14, 4);
    for (const px of [x0 + (t[3] >> 1) - 1, x0 + W - (t[1] >> 1) - 1]) for (let py = y0 + t[0] + 7; py < y0 + H - 4; py += Math.max(14, Math.round((H - t[0] - 14) / 3))) nail(b, m, px, py);
  } else {
    beam(b, m, x0 + 1, y0 + 1, W - 2, t[0] - 1, 3); beam(b, m, x0 + 1, y0 + H - t[2], W - 2, t[2] - 1, 4);
    for (const [px, pw, s] of [[x0, t[3], 5], [x0 + W - t[1], t[1], 6]]) {
      beam(b, m, px + 1, y0 + 1, pw - 1 - (px > x0 ? 0 : 0), H - 2, s);
      const cx = px + (pw >> 1) - (px > x0 ? 0 : 1);
      nail(b, m, cx, y0 + 3); nail(b, m, cx, y0 + H - 5);
    }
  }
  // sombra da moldura sobre as pranchas
  b.rect(xi, yi, wi, 1, m.ink); b.rect(xi, yi, 1, hi, m.ink); b.rect(xi + 1, yi + 1, wi - 1, 1, m.f[0]); b.rect(xi + 1, yi + 1, 1, hi - 1, m.f[0]);
  if (rag) burn(b, [xi, yi, wi, hi], size === 'large' ? 0 : 0.17);
  if (size === 'medium') {
    const e = mirror(dragonSmall(m, rag)), d = dragonSmall(m, rag);
    // a cabeça é a ponta da viga: some o que sobraria dela em volta do focinho
    for (const x of [x0, x0 + W - 20]) for (let j = y0; j < y0 + t[0]; j++) for (let i = x; i < x + 20; i++) b.d[j * b.w + i] = 0;
    b.rect(x0 + 1, y0 + t[0], t[3] - 1, 1, m.ink); b.rect(x0 + W - t[1], y0 + t[0], t[1] - 1, 1, m.ink);
    b.blit(e, x0 + 2, y0 - 7); b.blit(d, x0 + W - 22, y0 - 7); // recuadas: cabem inteiras na beira da tela
  }
  if (size === 'large') {
    if (rag) { const c = new Pix(b.w, b.h); flames(c, x0 + 17, x0 + W - 17, y0 + 2); b.under(() => b.blit(c, 0, 0)); }
    b.blit(mirror(dragonHead(m, rag)), x0 + 13 - 38, y0 - 24); b.blit(dragonHead(m, rag), x0 + W - 13, y0 - 24);
  }
  return b;
}
const CARD = { t: [11, 14, 15, 14], g: [3, 3, 3, 3], outer: [34, 32, 4, 32], size: 'large' };
const BOX = { ...CARD, t: [9, 13, 13, 13] };
const PANEL = { t: [8, 7, 6, 7], g: [3, 1, 1, 1], outer: [11, 3, 2, 3], size: 'medium' };
const SHEET = { t: [8, 9, 7, 9], g: [3, 3, 2, 3], outer: [11, 5, 3, 5], size: 'medium' };
const PLATE = { t: [4, 5, 5, 5], g: [2, 2, 2, 2], outer: [2, 2, 2, 2] };
const MAP = { t: [5, 4, 6, 5], g: [2, 1, 1, 2], outer: [2, 1, 1, 2] };

// tábua pequena para 9 fatias (canto de 5): botões, cartões, plaquinhas. c: [contorno, luz, claro, meio, veio, sombra]
function plank(c, { w = 40, h = 24, stud, inside } = {}) {
  const b = new Pix(w, h);
  b.rect(0, 0, w, h, c[0]);
  b.rect(1, 1, w - 2, h - 2, (x, y) => (y === 1 ? c[1] : y === h - 2 ? c[5] : x === 1 ? c[2] : x === w - 2 ? c[5] : x > 4 && x < w - 5 && y > 4 && y < h - 5 && noise(((x - 5) % 30) / 7 + (x > w / 2 ? -((x - w / 2) * 2) / 7 : 0), y / 1.3, 9) > 0.66 ? c[4] : c[3]));
  if (inside) { b.rect(3, 3, w - 6, 1, inside); b.rect(3, h - 4, w - 6, 1, inside); b.rect(3, 3, 1, h - 6, inside); b.rect(w - 4, 3, 1, h - 6, inside); }
  if (stud) for (const x of [2, w - 4]) for (const y of [2, h - 4]) { b.rect(x, y, 2, 2, stud[0]); b.set(x, y, stud[1]); }
  for (const x of [0, w - 1]) for (const y of [0, h - 1]) b.d[y * w + x] = 0;
  return b;
}
function box(m, rag, ticked) {
  const b = new Pix(10, 10);
  b.rect(0, 0, 10, 10, m.ink); b.rect(1, 1, 8, 8, m.v[rag ? 4 : 3]); b.rect(1, 1, 8, 1, m.v[5]); b.rect(1, 1, 1, 8, m.v[5]); b.rect(2, 2, 6, 6, m.pit); b.rect(2, 2, 6, 1, m.ink); b.rect(2, 2, 1, 6, m.ink);
  if (ticked) { const o = rag ? EMBER[4] : '#f6cf6a'; b.line(3, 5, 4, 6, o); b.line(4, 7, 8, 1, o); b.line(3, 6, 4, 7, o); b.line(5, 7, 8, 2, o); }
  return b;
}
const skins = (rag) => {
  const m = M[rag], k = m.ink, pr = [m.iron[0], m.iron[3]];
  const N = rag
    ? { n: [k, '#6b5349', '#4b3a35', '#352827', '#2f2322', '#1d1414'], h: [k, '#e8651f', '#7a3a22', '#52332a', '#492c25', '#a82c14'], on: [k, '#ffd98a', '#ffb13d', '#f08a2c', '#e97f25', '#a82c14'], off: [k, '#2a2020', '#241a1a', '#201717', '#1d1515', '#140d0d'], big: ['#3a0c08', '#fff6cf', '#ffe08a', '#ffc04d', '#ffb640', '#d4481f'] }
    : { n: [k, '#a8754a', '#86572f', '#66412a', '#5d3a25', '#3a2119'], h: [k, '#efd195', '#b98650', '#81532f', '#775029', '#4d2d1c'], on: [k, '#ffe7a6', '#eec362', '#dca23a', '#d59a34', '#8a561f'], off: [k, '#4d3426', '#432c20', '#3b271d', '#37241b', '#271812'], big: [k, '#fff2bd', '#fbd877', '#f3c04c', '#eeb842', '#a86a22'] };
  return {
    bt: plank(N.n), 'bt-h': plank(N.h), 'bt-on': plank(N.on), 'bt-off': plank(N.off),
    big: plank(N.big, { inside: rag ? '#e8651f' : '#b9781f', stud: rag ? ['#a82c14', '#ffe9a3'] : ['#7d4f22', '#fff2bd'] }), 'big-h': plank([N.big[0], '#ffffff', '#fff2bd', rag ? '#ffe08a' : '#ffdb7c', rag ? '#ffd468' : '#fbd26a', N.big[5]], { inside: rag ? '#e8651f' : '#b9781f', stud: ['#7d4f22', '#ffffff'] }),
    mod: plank(rag ? N.n : [k, '#a8754a', '#7a4c2b', '#51321f', '#4a2d1c', '#2f1a13'], { stud: pr }), 'mod-h': plank(rag ? N.h : [k, '#efd195', '#b98650', '#603c25', '#573521', '#4d2d1c'], { stud: pr }),
    'mod-on': plank(rag ? [k, '#ffe9a3', '#ffb13d', '#4e2a20', '#45251c', '#e8651f'] : [k, '#fff2bd', '#f3c95c', '#643a20', '#5b341d', '#b0762a'], { inside: rag ? '#e8651f' : '#f3c95c', stud: rag ? ['#a82c14', '#ffe9a3'] : ['#7d4f22', '#fff2bd'] }),
    pl: plank([k, m.v[5], m.v[4], m.f[2], m.f[1], m.v[2]]), key: plank([k, m.pit, m.pit, rag ? '#1a0d0b' : '#23130e', rag ? '#1a0d0b' : '#23130e', m.v[rag ? 3 : 1]], { w: 16, h: 14 }),
    chk: box(m, rag, 0), 'chk-on': box(m, rag, 1),
  };
};

// ---------------------------------------------------------------- logotipo: letras de tábua entalhada sobre a viga do salão
function drawLogo(rag) {
  const w = 472, h = 126, m = M[rag], b = new Pix(w, h), e = 1.62, x0 = Math.round((w - WORD_W * e) / 2), y0 = 15;
  const vx = 52, vy = 81, vw = w - 104; // viga
  beam(b, m, vx, vy, vw, 20, 8); recess(b, m, vx + 18, vy + 3, vw - 36, 13); urnes(b, m, vx + 18, vy + 3, vw - 36, 13, 34, 1);
  for (const x of [vx + 5, vx + vw - 13]) { b.rect(x - 1, vy - 2, 10, 24, m.ink); b.rect(x, vy - 1, 8, 22, (i, j) => m.iron[i === x || j === vy - 1 ? 2 : i === x + 7 || j === vy + 20 ? 0 : 1]); for (const y of [vy + 1, vy + 8, vy + 15]) { b.rect(x + 3, y, 3, 3, m.iron[0]); b.rect(x + 3, y, 2, 2, m.iron[3]); } }
  const mask = letters(w, h, x0, y0, e), fd = depth(mask, 7), on = (x, y) => mask.get(x, y) !== 0, face = new Pix(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) for (let k = 1; k < 7; k++) face.set(x + (k >> 1), y + k, m.v[k < 3 ? 1 : 0]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) {
    const d = fd[y * w + x], light = !on(x - 1, y) || !on(x, y - 1) ? 1 : !on(x + 1, y) || !on(x, y + 1) ? -1 : 0;
    let c = m.v[clamp(grain(y, x, 21) + 1, 3, 5)];
    if (d === 1) c = light > 0 ? m.v[5] : m.v[2]; else if (d === 2) c = !on(x - 2, y) || !on(x, y - 2) ? m.v[5] : m.v[3];
    if (rag) { // carvão com o entalhe em brasa
      c = m.v[clamp(grain(y, x, 21), 2, 5)];
      if (d === 1) c = light > 0 ? m.v[5] : m.v[0];
      const q = crack(x, y, 9, 8, 81), t = noise(x / 15, y / 12, 82);
      if (q < 0.6 && t > 0.35) c = EMBER[t > 0.55 ? 2 : 1];
      if (d > 4) c = EMBER[clamp(Math.floor(2.4 + ((y - y0) / 58) * 1.6 + bayer(x, y) * 0.9 + (d > 5 ? 0.6 : -0.4)), 1, 4)];
    } else if (d > 4) c = d === 5 && (fd[(y - 1) * w + x] < 5 || fd[y * w + x - 1] < 5) ? '#5a1c18' : d > 5 ? '#c5503a' : '#a5382a'; // sulco pintado de vermelho
    face.set(x, y, c);
  }
  face.outline(m.ink); face.outline(m.ink);
  if (rag) for (let x = x0 - 2; x < x0 + WORD_W * e; x += 4) { // o fogo sobe do topo das letras
    let y = y0; while (y < y0 + 12 && !on(x, y)) y++;
    if (y < y0 + 12) { const t = 5 + noise(x / 9, 1, 84) * 15; const f = new Pix(w, h); tongue(f, x + rnd(x, 1, 85) * 3, y + 2, t, 1.5 + t / 7, EMBER.slice(1)); face.under(() => face.blit(f, 0, 0)); }
  }
  b.blit(face, 0, 0);
  return b;
}

// o que o tema veste; rails: cores da moldura das barras de vida, em 5 tons
export default {
  skins, frame, logo: drawLogo,
  rails: (rag) => (rag ? M[1].v.slice(0, 5) : null),
  frames: { card: CARD, config: BOX, dict: BOX, panel: PANEL, sheet: SHEET, stats: PLATE, clans: PLATE, tools: PLATE, map: MAP, nav: MAP },
};
