import { visible } from './stealth.js';
import { TILE, W, H, FOREST, ROCK, DEEP, SHALLOW, SAND, UNITS, RESOURCES, clanOf, spaceOf } from './config.js';
import { hash2, idx, deposits } from './map.js';
import { maxHp, seats } from './sim.js';
import { settings } from './settings.js';
import { relation } from './diplomacy.js';
import { statsOf, nextTower } from './towers.js';
import { CAMP } from './camp.js';
import { HALL } from './hall.js';
import { clock } from './hud.js';
import { FIRE } from './fire.js';
import { housesOf, fallen, PLUNDER } from './plunder.js';
import { makeFlames, burn, still, strength } from './flames.js';
import { RITES, WARN } from './rituals.js';
import { ICE, canals, stuck as frozen } from './ice.js';
import { JARL, jarlOf } from './jarl.js';
import { wear, stick, stuck } from './scars.js';
import { lookOf } from './veterans.js';
import * as art from './sprites.js';

const WORLD_W = W * TILE, WORLD_H = H * TILE;
const tierOf = (t) => (t.hall ? 4 : t.level); // o Grande Salão é o quinto desenho da cidade
const TOP = [36, 42, 50, 58, 62]; // altura do nome acima de cada nível de cidade
const DAY = 480; // segundos por ciclo de luz
const PANEL = 70; // centraliza na área livre acima do painel
const MINE = { iron: '#e0704a', timber: '#c98f4e', fertile: '#ffd84a', silver: '#dff4ff' };
const VEIL = [255, 125, 0]; // opacidade da névoa: nunca visto, já visto, à vista
const RISE = 2.4; // segundos de obra quando a cidade sobe de nível ou ganha uma casa
const YARD = { town: [-26, 24, 4, 17], hall: [-35, 24, 5, 17], house: [0, 30, 3, 14], tower: [-17, 12, 3, 15], camp: [-22, 13, 3, 20] };
const HIGH = [10, 74, 80, 84]; // altura da barra de vida em cada nível de torre // andaime: esquerda, chão, postes e vão entre eles
// pés das labaredas em cada construção, da primeira a pegar fogo à última
const FLAMES = { town: [[-12, 2], [11, -4], [-2, -12], [20, 8], [-22, 10]], tower: [[-5, 6], [5, -8], [0, -24]], altar: [[-8, 0], [8, 0], [0, -12]], camp: [[-8, 2], [10, 0], [2, -10]], house: [[0, 0]], man: [[0, -2]], tree: [[-2, -3], [3, -9], [-1, -15]] };
// convés, vela e pontas do drakkar, por alongada; simétricos, valem para os dois lados em que ele navega
const DECKS = [];
const deck = (long) => (DECKS[long] ??= [[0, -9], [0, -20], [-16 - art.STRETCH * long, -9], [16 + art.STRETCH * long, -9]]);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function make(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'));
  return c;
}

const whites = new WeakMap();
function silhouette(canvas) {
  if (!whites.has(canvas)) {
    whites.set(canvas, make(canvas.width, canvas.height, (g) => {
      g.drawImage(canvas, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#fff6dc';
      g.fillRect(0, 0, canvas.width, canvas.height);
    }));
  }
  return whites.get(canvas);
}

const rings = new Map();
function ring(rx, color) {
  const key = rx + color;
  if (!rings.has(key)) {
    const ry = Math.round(rx * 0.55);
    rings.set(key, make(rx * 2 + 1, ry * 2 + 1, (g) => {
      g.fillStyle = color;
      for (let a = 0; a < 360; a += 2) g.fillRect(Math.round(rx + Math.cos(a / 57.3) * rx), Math.round(ry + Math.sin(a / 57.3) * ry), 1, 1);
    }));
  }
  return rings.get(key);
}

// Luz do dia: [momento, vermelho, verde, azul] multiplicados sobre a cena
const LIGHT = [[0, 255, 250, 238], [0.45, 255, 250, 238], [0.6, 255, 214, 170], [0.7, 150, 150, 205], [0.82, 128, 142, 205], [0.93, 235, 200, 200], [1, 255, 250, 238]];
function light(time) {
  const t = (time / DAY) % 1;
  const i = LIGHT.findIndex((l) => l[0] > t), a = LIGHT[i - 1], b = LIGHT[i], k = (t - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map((c) => Math.round(a[c] + (b[c] - a[c]) * k));
}

export function createRenderer(canvas, overlay) {
  const g = canvas.getContext('2d', { alpha: false });
  const o = overlay.getContext('2d');
  const view = { x: 0, y: 0, zoom: innerWidth > 1700 ? 3 : innerHeight < 520 ? 1.5 : 2, w: 0, h: 0 };
  let peaks, world, terrain, scenery, mini, shake = 0, fog = null, veil, haze, mist;
  let wet = 0, gust = 0, soak = 0, damp; // 0 a 1: quanto aparece agora de chuva, vento e chão molhado
  let bits = [], ghosts = [], marks = [], stains = [], sacks = []; // sacks: prata voando de um lugar a outro
  let ice = null, white = null, snowed = 0; // desenhos do gelo e da neve, feitos quando o aviso chega; snowed, de 0 a 1: quanto já nevou
  let scars = new Map(); // cidade -> flechas cravadas nela
  const RED = ['#8f1f28', '#b52a2c', '#d8413a'];
  let works = new Map(); // cidade ou lote -> obra em andamento { level, at }
  const STAIN_LIFE = 40; // segundos até a mancha sumir

  const clouds = make(512, 384, (c) => {
    c.fillStyle = '#0b1a33';
    for (let i = 0; i < 9; i++) {
      const cx = hash2(i, 1) * 512, cy = hash2(i, 2) * 384;
      for (let j = 0; j < 9; j++) {
        const x = cx + (hash2(i, j, 3) - 0.5) * 110, y = cy + (hash2(i, j, 4) - 0.5) * 34, r = 9 + hash2(i, j, 5) * 17;
        for (let py = -r; py <= r; py++) {
          const half = Math.sqrt(r * r - py * py) * 1.5;
          for (const ox of [-512, 0, 512]) for (const oy of [-384, 0, 384]) c.fillRect(Math.round(x - half + ox), Math.round(y + py + oy), Math.round(half * 2), 1);
        }
      }
    }
  });
  const glow = make(64, 64, (c) => {
    for (const [r, a] of [[30, 0.1], [21, 0.14], [12, 0.2]]) {
      c.fillStyle = `rgba(255,170,80,${a})`;
      for (let y = -r; y <= r; y++) { const h = Math.floor(Math.sqrt(r * r - y * y)); c.fillRect(32 - h, 32 + y, h * 2, 1); }
    }
  });

  // um pixel de mapa a mais: a sobra que o deslocamento suave da câmera descobre na borda
  function fit() {
    view.w = Math.ceil(innerWidth / view.zoom) + 1;
    view.h = Math.ceil(innerHeight / view.zoom) + 1;
    canvas.width = view.w;
    canvas.height = view.h;
    canvas.style.width = view.w * view.zoom + 'px';
    canvas.style.height = view.h * view.zoom + 'px';
    clamp();
  }
  function resize() {
    fit();
    const dpr = Math.min(2, devicePixelRatio || 1); // acima de 2 os rótulos não ficam mais nítidos, só mais lentos
    overlay.width = innerWidth * dpr;
    overlay.height = innerHeight * dpr;
    o.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function clamp() {
    const m = 60; // folga para a interface não esconder as bordas do mapa
    view.x = view.w > WORLD_W ? (WORLD_W - view.w) / 2 : Math.max(-m, Math.min(WORLD_W - view.w + m, view.x));
    view.y = view.h > WORLD_H ? (WORLD_H - view.h) / 2 : Math.max(-m, Math.min(WORLD_H - view.h + m * 1.6, view.y));
  }
  const toTile = (sx, sy) => [(sx / view.zoom + view.x) / TILE, (sy / view.zoom + view.y) / TILE];
  const toScreen = (x, y) => [(x * TILE - view.x) * view.zoom, (y * TILE - view.y) * view.zoom];
  function center(x, y) { view.x = x * TILE - view.w / 2; view.y = y * TILE - view.h / 2 + PANEL / view.zoom; clamp(); }
  function zoomTo(z, sx, sy) {
    z = Math.max(innerHeight < 520 ? 0.75 : 1, Math.min(4, z)); // tela baixa mostra pouco mapa: pode se afastar mais
    if (z === view.zoom) return;
    const [x, y] = toTile(sx, sy);
    view.zoom = z;
    fit();
    view.x = x * TILE - sx / z;
    view.y = y * TILE - sy / z;
    clamp();
  }
  // tile da árvore viva desenhada em x, y: a copa sobe quase dois tiles acima do pé e afina até a ponta, com folga na base; vale a da frente
  function treeAt(x, y) {
    const near = scenery.slice(Math.max(0, Math.floor(y) - 1), Math.floor(y) + 3).flat().sort((a, b) => b.y - a.y);
    return near.find((s) => {
      const up = s.y - y * TILE;
      return s.tree !== undefined && world.ash[s.tile] <= world.time && up > -6 && up < 26 && Math.abs(x * TILE - s.x) < 9 - up * 0.25;
    })?.tile;
  }
  const seen = (x, y, m = 2) => x * TILE > view.x - m * TILE && y * TILE > view.y - m * TILE && x * TILE < view.x + view.w + m * TILE && y * TILE < view.y + view.h + m * TILE;

  // com névoa, só entra na tela o que o jogador enxerga ou lembra
  const isles = () => world.map.isles.filter(Boolean).flatMap(deposits).filter(({ site }) => !fog || fog.known(site.x + 1, site.y + 1));
  const towns = () => (fog ? world.towns.map(fog.look).filter(Boolean) : world.towns);
  // a base aparece sempre; a torre, como o clã a conhece
  const towers = () => (fog ? world.towers.map((t) => fog.look(t) ?? { ...t, level: 0, hp: 0, work: 0, altar: false, real: t }) : world.towers);
  const camps = () => (fog ? fog.camps() : world.camps);
  const units = () => world.units.filter(fog ? fog.shows : (u) => visible(0, u));
  const real = (t) => t.real ?? t;

  function setFog(f) {
    fog = f;
    if (!f) return;
    haze = Float32Array.from(f.state, (s) => VEIL[s]);
    veil = make(W, H, (c) => { mist = c.createImageData(W, H); });
    for (let i = 0; i < haze.length; i++) mist.data.set([13, 20, 36], i * 4);
  }
  // a borda da névoa desliza em vez de pular de tile em tile
  function drift(dt) {
    const k = Math.min(1, dt * 5);
    for (let i = 0; i < haze.length; i++) {
      haze[i] += (VEIL[fog.state[i]] - haze[i]) * k;
      mist.data[i * 4 + 3] = haze[i];
    }
    veil.getContext('2d').putImageData(mist, 0, 0);
  }

  function setWorld(w) {
    world = w;
    bits = [];
    ghosts = [];
    sacks = [];
    marks = [];
    stains = [];
    works = new Map();
    scars = new Map();
    terrain = art.buildTerrain(w.map);
    damp = art.buildWet(w.map);
    wet = gust = soak = 0;
    ice = white = null;
    canals(w.map); // a conta pesa: fica para a entrada na partida, não para o meio dela
    snowed = w.ice.now === 'cracking' ? 0 : icy();
    scenery = Array.from({ length: H }, () => []);
    peaks = art.buildMountains(w.map);
    for (const m of peaks) scenery[Math.floor(m.y / TILE)].push(m);
    for (const { site, kind, rich } of w.map.isles.filter(Boolean).flatMap(deposits)) scenery[site.y + 1].push({ s: art.resourceSprite(kind, rich), site: [kind, rich], x: site.x * TILE, y: site.y * TILE, z: (site.y + 2) * TILE - 2 });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (w.map.tiles[idx(x, y)] !== FOREST) continue;
      const jx = Math.round((hash2(x, y, 11) - 0.5) * 7), jy = Math.round((hash2(x, y, 12) - 0.5) * 6);
      scenery[y].push({ s: art.treeSprite((hash2(x, y, 9) * 4) | 0), tree: (hash2(x, y, 9) * 4) | 0, tile: idx(x, y), x: x * TILE + 8 + jx, y: y * TILE + 14 + jy });
    }
    const colors = { [DEEP]: '#1b3354', [SHALLOW]: '#2f6b80', [SAND]: '#d9c08c', [FOREST]: '#2f5a45', [ROCK]: '#7f8794' };
    mini = make(W, H, (c) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { c.fillStyle = colors[w.map.tiles[idx(x, y)]] ?? '#5d8350'; c.fillRect(x, y, 1, 1); }
    });
  }

  // de 0 a 1: quanto dos canais o gelo já cobriu
  const icy = () => (world.ice.now === 'coming' ? Math.max(0, 1 - (world.ice.at - world.time) / ICE.warn) : world.ice.now === 'open' ? 0 : 1);

  // A neve chega com o gelo e some uns segundos depois dele. Cada desenho pesado sai em um quadro, para não travar
  function snow(dt) {
    const goal = world.ice.now === 'cracking' ? 0 : icy();
    snowed = goal > snowed ? Math.min(goal, snowed + dt / 6) : Math.max(goal, snowed - dt / 20);
    if (world.ice.now === 'open') ice = null;
    else if (!ice) return (ice = art.buildIce(world.map, world.ice.tiles));
    if (!snowed && world.ice.now === 'open') white = null;
    else if (!white) white = { ground: art.buildSnow(world.map) };
    else if (!white.peaks) { white.peaks = true; art.winter(true, () => art.buildMountains(world.map)).forEach((m, i) => { peaks[i].cold = m.s; }); }
  }
  // construções e árvores embranquecem uma a uma
  const clad = (x, y, draw) => art.winter(snowed > 0.15 + hash2(x | 0, y | 0, 14) * 0.8, draw);

  // ---------- partículas ----------
  // sangue de tropas e cidadãos; drakkars e cidades não sangram
  function bleed(e, dead) {
    if (!settings.blood || !seen(e.x, e.y, 12)) return;
    burst(e.x, e.y, dead ? 16 : 5, RED, 42, dead ? 0.7 : 0.45, 130);
    if (!dead && Math.random() > 0.12) return;
    const s = art.stainSprite(dead, (Math.random() * 6) | 0);
    stains.push({ s, x: (e.x + (Math.random() - 0.5) * 0.8) * TILE, y: (e.y + (Math.random() - 0.5) * 0.5) * TILE, at: world.time });
  }

  function burst(x, y, n, colors, speed = 30, life = 0.5, gravity = 90) {
    if (!seen(x, y)) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = speed * (0.3 + Math.random() * 0.7);
      bits.push({ x: x * TILE, y: y * TILE - 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, g: gravity, t: 0, life: life * (0.6 + Math.random() * 0.6), c: colors[(Math.random() * colors.length) | 0], s: Math.random() < 0.3 ? 2 : 1 });
    }
  }
  const solid = (e) => e.kind.startsWith('tow') || e.kind === 'hut' || e.kind === 'camp';
  function onEvent(e) {
    if (fog && e.x !== undefined && !fog.sees(e.x, e.y)) return;
    const body = e.type === 'hit' ? e.target : e.type === 'death' ? e.unit : e.type === 'slain' ? e.folk : null;
    if (body && !solid(body) && body.type !== 'ship') { if (world.map.walk[idx(e.x | 0, e.y | 0)]) bleed(e, e.type !== 'hit'); } // quem se afoga não deixa sangue
    if (e.type === 'hit' && e.target.kind === 'town' && e.from.unit) {
      const t = e.target, u = e.from.unit;
      if (!scars.has(t)) scars.set(t, []);
      stick(scars.get(t), t.hp / maxHp(t), { big: u.type === 'skadi', owner: e.from.owner, dir: u.x < t.x ? -1 : 1, u: Math.random(), v: Math.random(), s: Math.random() });
    }
    if (e.type === 'hit') burst(e.x, e.y, solid(e.target) ? 4 : 3, solid(e.target) ? ['#b98a52', '#7d5a3a', '#d9c08c'] : e.target.type === 'ship' ? ['#a9733f', '#e8d4a0'] : [settings.blood ? '#c9412f' : '#b8ab8c', '#f6e3b8'], 34, 0.35);
    else if (e.type === 'death') {
      const u = e.unit;
      ghosts.push({ s: art.unitSprite(u.type, u.owner, 'idle', u.flip, long(u) || u.rank, lookOf(world, u)), x: u.x * TILE, y: u.y * TILE, t: 0, ship: u.type === 'ship' });
      burst(e.x, e.y, u.type === 'ship' ? 26 : 7, u.type === 'ship' ? ['#a9733f', '#e8f4f4', '#7fb6bf'] : [clanOf(u.owner).color, '#e8e0cc', '#6b4a35'], u.type === 'ship' ? 55 : 32, 0.7);
    } else if (e.type === 'slain') {
      const f = e.folk;
      ghosts.push({ s: art.folkSprite(f.owner, f.id % 3, 'idle', f.flip), x: f.x * TILE, y: f.y * TILE, t: 0 });
      burst(e.x, e.y, 6, [clanOf(f.owner).color, '#e8e0cc', '#6b4a35'], 30, 0.6);
    } else if (e.type === 'capture') {
      burst(e.x, e.y, 60, [clanOf(e.by).color, '#ffd98a', '#8b8f98', '#f1803a'], 85, 1);
      if (seen(e.x, e.y) && !calm.matches) shake = 0.45;
    } else if (e.type === 'levelup') {
      if (!calm.matches) works.set(e.town, { level: e.town.level, at: world.time });
      burst(e.x, e.y, 46, ['#ffe08a', '#fff6dc', clanOf(e.town.owner).color], 70, 1.1, 40);
    } else if (e.type === 'rank') burst(e.x, e.y - 0.8, 8, ['#ffd36b', '#fff6dc'], 26, 0.6);
    else if (e.type === 'tower') burst(e.x, e.y, 26, ['#ffe08a', '#fff6dc', clanOf(e.tower.owner).color], 60, 0.9, 40);
    else if (e.type === 'camp') burst(e.x, e.y, e.now === 'up' ? 26 : 40, e.now === 'up' ? ['#ffe08a', '#fff6dc', clanOf(e.camp.owner).color] : ['#9a7046', '#50352f', '#e8e0cc', clanOf(e.camp.owner).color], 60, 0.9, 40);
    else if (e.type === 'panic') burst(e.x, e.y, 10, ['#ffc24d', '#f08a35', '#d4552f'], 36, 0.6, 20);
    else if (e.type === 'blaze') burst(e.x, e.y, 24, ['#ffc24d', '#f08a35', '#d4552f'], 50, 0.8, 30);
    else if (e.type === 'razed') {
      burst(e.x, e.y, 50, ['#9a7046', '#50352f', '#8b8f98', '#c39a5f'], 70, 1);
      if (seen(e.x, e.y) && !calm.matches) shake = 0.25;
    } else if (e.type === 'wreck') {
      if (e.n) toss(e, e.thief, 30);
      burst(e.x, e.y, 34, ['#9a7046', '#50352f', '#d9c9a4', ...(e.n ? ['#d6e2ec', '#ffffff'] : [])], 60, 0.9);
    } else if (e.type === 'stow') toss(e.from, e.ship, 26, e.n);
    else if (e.type === 'spoils') toss(e, e.town, 40, e.n, 1.1);
    else if (e.type === 'landed') {
      const { color, radius } = RITES[e.rite.id];
      for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * radius * TILE; bits.push({ x: e.x * TILE + Math.cos(a) * d, y: e.y * TILE + Math.sin(a) * d, vx: 0, vy: -18 - Math.random() * 20, g: 0, t: 0, life: 0.7 + Math.random() * 0.7, c: Math.random() < 0.3 ? '#ffffff' : color, s: Math.random() < 0.4 ? 2 : 1 }); }
    } else if (e.type === 'flown') burst(e.x, e.y, 40, [RITES.corvo.color, '#2a2f45', '#fff6dc'], 60, 1, 30);
    else if (e.type === 'splash') burst(e.x, e.y, 8, ['#d9f0ee', '#7fb6bf'], 36, 0.5);
    else if (e.type === 'crack') {
      burst(e.x, e.y + 0.4, 34, ['#f8fbf7', '#cddde4', '#a5c0d2', '#66a5a1'], 62, 0.9);
      if (seen(e.x, e.y) && !calm.matches && e.sunk) shake = 0.25;
    } else if (e.type === 'house') {
      if (!calm.matches) works.set(e.plot, { at: world.time });
      burst(e.x, e.y, 14, ['#d9c9a4', '#a58d68'], 34, 0.7, 20);
    }
  }
  // um saco de prata voa em arco de a até b, que pode estar andando; ao chegar, mostra quanto era
  const toss = (a, b, lift, n = 0, life = 0.6) => sacks.push({ x: a.x, y: a.y, to: b, lift, n, life, t: 0 });
  const mark = (x, y, color) => marks.push({ x, y, color, t: 0 });

  const put = (s, x, y) => g.drawImage(s.canvas, Math.round(x) - s.ax, Math.round(y) - s.ay);
  // quadro do trabalho: rate quadros por segundo, com fase própria
  const toil = (time, rate, phase) => (calm.matches ? 0 : Math.floor(time * rate + phase) % art.TOIL);
  const progress = (work) => (work ? Math.min(1, (world.time - work.at) / RISE) : 1);
  // obra: o desenho novo sobe do chão por trás do andaime e cobre o antigo
  function raise({ s, old, p, x, y, yard: [side, floor, posts, gap] }) {
    x = Math.round(x);
    y = Math.round(y);
    const foot = y + floor, left = x + side, wide = (posts - 1) * gap + 5;
    const line = Math.min(y - s.ay + Math.round(s.canvas.height * (1 - p)), foot - 3); // altura da obra
    const part = (d, from, to) => { // só as linhas do desenho entre from e to
      const top = y - d.ay, a = Math.max(0, from - top), n = Math.min(d.canvas.height, to - top) - a;
      if (n > 0) g.drawImage(d.canvas, 0, a, d.canvas.width, n, x - d.ax, top + a, d.canvas.width, n);
    };
    part(old, -Infinity, line);
    part(s, line, Infinity);
    for (let i = 0; i < posts; i++) { g.fillStyle = '#1d1b2c'; g.fillRect(left + i * gap, line - 4, 3, foot - line + 4); g.fillStyle = '#9a7046'; g.fillRect(left + i * gap + 1, line - 3, 1, foot - line + 3); }
    for (let j = line; j < foot; j += 13) { g.fillStyle = '#1d1b2c'; g.fillRect(left - 2, j - 1, wide + 2, 4); g.fillStyle = '#c39a5f'; g.fillRect(left - 1, j, wide, 1); g.fillStyle = '#75503a'; g.fillRect(left - 1, j + 1, wide, 1); }
    if (Math.random() < 0.5) bits.push({ x: left + Math.random() * wide, y: line, vx: 0, vy: 6, g: 40, t: 0, life: 0.7, c: Math.random() < 0.5 ? '#d9c9a4' : '#a58d68', s: 1 });
  }
  function bar(x, y, w, frac, color) {
    x = Math.round(x - w / 2);
    y = Math.round(y);
    g.fillStyle = '#141a28';
    g.fillRect(x - 1, y - 1, w + 2, 4);
    g.fillStyle = color;
    g.fillRect(x, y, Math.max(1, Math.round(w * frac)), 2);
  }

  // fogo à vista: o que o jogador só lembra não aparece queimando
  const ablaze = (t) => t.fire > 0 && !t.real;
  const blazes = new WeakMap(); // cidade, torre, lote ou tropa -> labaredas
  // labaredas da construção em x, y do mapa, em pixels; part de 0 a 1. A fumaça e as brasas saem da ponta e o vento as leva
  function flames(items, key, feet, x, y, z, part, dt, big = true, puff = 0.12) {
    let f = blazes.get(key);
    if (!f || f.feet !== feet) {
      if (!part) return;
      blazes.set(key, (f = makeFlames(feet, big)));
    }
    if (calm.matches) {
      const lit = Math.ceil(part * feet.length);
      if (f.lit !== lit) { f.lit = lit; still(f, lit / feet.length); art.flameSprite(f); }
    } else if (burn(f, dt, part, gust, wet)) art.flameSprite(f);
    if (!f.live && !part) { blazes.delete(key); return; } // apagado, some depois que a última chama sobe
    if (!f.sprite) return;
    items.push({ s: f.sprite, x, y, z });
    if (calm.matches) return;
    feet.forEach(([fx, fy], i) => {
      const s = strength(f, i, part);
      if (!s || Math.random() > puff) return;
      const smoke = Math.random() < 0.5, up = f.tall * s * 0.8;
      bits.push({ x: x + fx + up * gust * 0.7 + (Math.random() - 0.5) * 8, y: y + fy - up, vx: 4 + gust * 60, vy: -20, g: 0, t: 0, life: smoke ? 1.8 : 0.9, c: smoke ? (wet > 0.3 ? '#e6eff0' : '#4a4650') : '#ffc24d', s: smoke ? 2 : 1, smoke });
    });
  }

  // Uma mata inteira arde junto e cada labareda é uma grade simulada: as árvores dividem poucas, em rodízio, por força do fogo
  const grove = Array.from({ length: 12 }, () => ({}));
  function burntTree(items, s, t, stoked, dt) {
    const { burn: whole, bare } = FIRE.tree, left = world.ash[s.tile] - world.time;
    if (!t && left < 20) { // a mata rebrota
      const grow = left < 10 ? 0.7 : 0.4;
      return items.push({ ...s, s: clad(s.x, s.y, () => art.treeSprite(s.tree, 0, grow)), grow });
    }
    const hot = left > bare - 30;
    items.push(t && t.fire > whole / 2 ? s : { s: clad(s.x, s.y, () => art.charredSprite(s.tree, hot)), x: s.x, y: s.y });
    if (!t) {
      if (hot && !calm.matches && Math.random() < 0.01) bits.push({ x: s.x, y: s.y - 6, vx: 3 + gust * 50, vy: -10, g: 0, t: 0, life: 2, c: '#4a4650', s: 1, smoke: true });
      return;
    }
    const force = Math.min(3, 1 + Math.floor((whole - t.fire) / 0.7), Math.ceil(t.fire / 1.5)), key = grove[(force - 1) * 4 + ((hash2(s.tile, 5) * 4) | 0)];
    flames(items, key, FLAMES.tree, s.x, s.y, s.y + 0.1, force / 3, stoked.has(key) ? 0 : dt, false, 0.05);
    stoked.add(key);
  }

  // Pilhagem sem palavras: o que dá para roubar e quanto já está no navio
  const purse = art.iconSprite('tribute'), floe = art.iconSprite('floe');
  function plunder(state, allUnits, allTowns, dt, time) {
    const hop = (i) => (calm.matches ? 0 : Math.round(Math.abs(Math.sin(time * 3 + i)) * 4));
    const ships = allUnits.filter((u) => u.type === 'ship');
    // saco sobre cada casa que ainda tem prata: ao escolher o alvo e enquanto a cidade é pilhada
    const prey = new Set(ships.filter((s) => s.order?.type === 'haven').map((s) => s.order.town));
    for (const t of allTowns) {
      if (!seen(t.x, t.y, 9) || !(prey.has(t.real ?? t) || (state.attack === 'raid' && t.owner > 0 && relation(world, 0, t.owner).state === 'war'))) continue;
      for (let i = 0; i < housesOf(t); i++) if (!fallen(t, i)) put(purse, (t.plots[i][0] + 1) * TILE, t.plots[i][1] * TILE - 8 - hop(i));
    }
    for (const s of ships) {
      if ((!s.loot && s.order?.type !== 'haven') || !seen(s.x, s.y, 4)) continue;
      put(art.lootSprite(s.loot / PLUNDER.hold), s.x * TILE, Math.round(s.y * TILE) - 60);
    }
    // o anel do baú encolhe até ele afundar
    for (const c of world.chests) {
      if (!seen(c.x, c.y, 3) || (fog && !fog.sees(c.x, c.y))) continue;
      const r = 6 + Math.round((18 * Math.max(0, c.until - world.time)) / PLUNDER.float);
      g.drawImage(ring(r, '#d6e2ec'), Math.round(c.x * TILE) - r, Math.round(c.y * TILE) - Math.round(r * 0.55));
      put(purse, c.x * TILE, c.y * TILE - 22 - hop(0));
    }
    for (const s of sacks) {
      s.t += dt;
      const p = Math.min(1, s.t / s.life), x = s.x + (s.to.x - s.x) * p, y = s.y + (s.to.y - s.y) * p;
      if (p < 1) put(purse, x * TILE, y * TILE - 10 - Math.sin(p * Math.PI) * s.lift);
      else if (!s.done) { s.done = true; if (!fog || fog.sees(s.to.x, s.to.y)) burst(s.to.x, s.to.y - 1, 12, ['#d6e2ec', '#ffffff', '#9fb3c8'], 34, 0.7, 20); }
    }
    sacks = sacks.filter((s) => s.t < s.life + (s.n ? 1 : 0));
  }

  // quanto o drakkar já foi alongado
  const long = (u) => (u.type === 'ship' ? u.hull : 0);
  const girth = (u) => (u.type === 'ship' ? 22 + art.STRETCH * long(u) : 7);

  function drawFolk(f, k, time) {
    const x = (f.px + (f.x - f.px) * k) * TILE + ((f.id * 7) % 9) - 4, y = (f.py + (f.y - f.py) * k) * TILE + ((f.id * 5) % 5) - 2;
    // parado no campo ou na mina, balança a ferramenta
    const beat = f.moving ? Math.floor(time * 5 + f.id * 0.37) % 2 : Math.floor(time * 1.6 + f.id * 0.37) % 2;
    const s = art.folkSprite(f.owner, f.id % 3, f.moving ? (beat ? 'walk1' : 'walk2') : beat && f.way !== f.town.ways[0] ? 'walk1' : 'idle', f.flip);
    put(s, x, y);
    if (world.time - f.hurt < 0.08) g.drawImage(silhouette(s.canvas), Math.round(x) - s.ax, Math.round(y) - s.ay);
  }

  const bobOf = (u, time) => (u.type === 'ship' && !frozen(u) ? Math.round(Math.sin(time * 1.8 + u.id)) : 0);
  function drawUnit(u, k, time) {
    g.globalAlpha = u.hidden && u.owner === 0 ? 0.55 : 1; // sua tropa escondida fica translúcida
    const x = (u.px + (u.x - u.px) * k) * TILE, y = (u.py + (u.y - u.py) * k) * TILE;
    const ship = u.type === 'ship';
    const pull = u.moving ? 0 : (u.drawn ?? 0) / UNITS[u.type].draw;
    const frame = pull > 0 ? (pull > 0.6 ? 'attack' : pull > 0.3 ? 'draw2' : 'draw1') : world.time - u.struck < 0.28 ? (u.type === 'skadi' ? 'loose' : 'attack') : u.moving ? (Math.floor(time * (ship ? 3 : 6.5) + u.id * 0.37) % 2 ? 'walk1' : 'walk2') : 'idle';
    const s = art.unitSprite(u.type, u.owner, frame, u.flip, long(u) || u.rank, lookOf(world, u));
    const bob = bobOf(u, time);
    put(s, x, y + bob);
    if (world.time - u.hurt < 0.08) g.drawImage(silhouette(s.canvas), Math.round(x) - s.ax, Math.round(y + bob) - s.ay);
    if (ship && frozen(u)) put(art.collarSprite(long(u)), x, y);
    // o ladrão leva o saco erguido e pinga moedas; no navio, um saco no convés a cada terço da carga
    if (u.loot && ship) for (let i = 0; i < Math.ceil(Math.min(3, (u.loot * 3) / PLUNDER.hold)); i++) put(purse, x - 14 + i * 13, y + bob - 6);
    else if (u.loot) put(purse, x, y - 40);
    if (u.loot && u.moving && !calm.matches && Math.random() < 0.12) bits.push({ x, y: y - (ship ? 2 : 10), vx: 0, vy: -8, g: 50, t: 0, life: 0.8, c: '#d6e2ec', s: 2 });
    if (ship && u.moving && Math.random() < 0.3) bits.push({ x: x + (u.flip ? 1 : -1) * (18 + art.STRETCH * long(u)), y: y + 3 + Math.random() * 5, vx: 0, vy: 0, g: 0, t: 0, life: 0.9, c: '#a9d6d6', s: 1 });
    g.globalAlpha = 1;
  }

  // Cada célula do mapa repete um pingo: cai em um ponto sorteado e depois bate nele
  const CELL = 18, LOOP = 1.1, FALL = 0.27, HIT = 0.4; // FALL e HIT são frações da volta
  function eachDrop(vx, vy, time, draw) {
    for (let cy = Math.floor(vy / CELL); cy * CELL < vy + view.h + 90; cy++) for (let cx = Math.floor(vx / CELL) - 1; cx * CELL < vx + view.w + CELL; cx++) {
      const t = time / LOOP + hash2(cx, cy, 20), turn = Math.floor(t);
      if (hash2(cx, cy + turn * 211, 23) > wet) continue; // a chuva engrossa e afina aos poucos
      draw(Math.floor((cx + hash2(cx + turn * 131, cy, 21)) * CELL), Math.floor((cy + hash2(cx, cy + turn * 131, 22)) * CELL), t - turn);
    }
  }
  // na água e nas poças abre uma onda; na terra respinga
  function drawHits(vx, vy, time) {
    eachDrop(vx, vy, time, (x, y, t) => {
      const q = (t - FALL) / HIT;
      if (q < 0 || q >= 1 || x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
      const ground = damp.ground[y * WORLD_W + x];
      g.globalAlpha = 0.75 * (1 - q);
      if (ground !== 1 && q < 0.15) {
        g.fillStyle = '#e6f3f7';
        g.fillRect(x - 1, y, 3, 1);
      } else if (ground !== 1) {
        const r = 2 + Math.floor(q * (ground ? 2 : 5));
        g.drawImage(ring(r, '#cfe6ee'), x - r, y - Math.round(r * 0.55));
      } else if (q < 0.6) {
        const far = 1 + Math.floor(q * 5), up = Math.round(Math.sin((q / 0.6) * Math.PI) * 3);
        g.fillStyle = '#d5e6ee';
        g.fillRect(x - far, y - up, 1, 1);
        g.fillRect(x + far, y - up, 1, 1);
        if (q < 0.25) g.fillRect(x, y - 1, 1, 1);
      }
    });
    g.globalAlpha = 1;
  }

  // pingos caindo e rajadas de vento, por cima de tudo
  function drawSky(vx, vy, time) {
    if (snowed) {
      // flocos presos ao mapa, que voltam pelo lado oposto; com a chuva, a neve engrossa
      const w = view.w + 20, h = view.h + 20, wrap = (v, size) => ((v % size) + size) % size;
      g.fillStyle = '#f8fbf7';
      g.globalAlpha = 0.85 * snowed;
      for (let i = 0; i < ((view.w * view.h) / 2600) * (0.3 + wet); i++) {
        const fall = 16 + hash2(i, 5) * 16, x = hash2(i, 6) * w + Math.sin(time * 0.9 + i) * 7 + time * (4 + gust * 90), y = hash2(i, 7) * h + time * fall, s = i % 5 ? 1 : 2;
        g.fillRect(vx + Math.round(wrap(x - vx, w)) - 10, vy + Math.round(wrap(y - vy, h)) - 10, s, s);
      }
    }
    if (wet && snowed < 0.5) {
      g.globalAlpha = 0.5;
      g.fillStyle = '#b9d6ea';
      eachDrop(vx, vy, time, (x, y, t) => {
        if (t >= FALL) return;
        const up = Math.round((1 - t / FALL) * 90), side = Math.round(up * 0.25);
        g.fillRect(x + side + 1, y - up - 6, 1, 3);
        g.fillRect(x + side, y - up - 3, 1, 3);
      });
    }
    if (gust) {
      g.globalAlpha = 0.3 * gust;
      g.fillStyle = '#eef4f4';
      // a rajada anda pelo mapa; ao sair da tela, volta pelo lado oposto
      const w = view.w + 60, h = view.h + 20, wrap = (v, size) => ((v % size) + size) % size;
      for (let i = 0; i < (view.w * view.h) / 12000; i++) {
        const wx = hash2(i, 3) * w + time * 260 * (0.8 + hash2(i, 3, 7) * 0.4);
        const x = wrap(wx - vx, w) - 30, y = wrap(hash2(i, 4) * h - vy, h) - 10 + Math.sin(wx * 0.02 + i) * 5;
        for (let d = 0; d < 26; d++) g.fillRect(vx + Math.round(x) + d, vy + Math.round(y + Math.sin(d * 0.16 + i) * 1.6), 1, 1);
      }
    }
    g.globalAlpha = 1;
  }

  function draw(state, k, dt, time) {
    // no congelado só as marcas das ordens andam; o que o cenário soltaria neste quadro é descartado
    const beat = dt, held = bits.length;
    if (state.frozen) dt = 0;
    const { sel, drag, hover } = state;
    const selected = new Set(sel), allTowns = towns(), allTowers = towers(), allCamps = camps(), allUnits = units();
    // verde: seu; azul: pacto; creme: neutro; vermelho: inimigo
    const hp = (e) => (e.owner === 0 ? '#7ddc6a' : e.owner < 0 ? '#d8cfae' : { war: '#e8604a', pact: '#6fb4ff', neutral: '#d8cfae' }[relation(world, 0, e.owner).state]);
    if (shake > 0) shake -= dt;
    const vx = Math.floor(view.x + (dt && shake > 0 ? (Math.random() - 0.5) * 5 * shake * 2 : 0)), vy = Math.floor(view.y + (dt && shake > 0 ? (Math.random() - 0.5) * 5 * shake * 2 : 0));
    const box = { x: vx, y: vy, w: view.w, h: view.h };
    // a cena é desenhada em pixels inteiros do mapa; a fração que falta desloca o canvas, em pixels inteiros da tela
    const slide = (v) => -Math.round((v - Math.floor(v)) * view.zoom * devicePixelRatio) / devicePixelRatio;
    canvas.style.transform = `translate(${slide(view.x)}px, ${slide(view.y)}px)`;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = fog ? '#0d1424' : '#152542';
    g.fillRect(0, 0, view.w, view.h);
    g.translate(-vx, -vy);
    g.drawImage(terrain, 0, 0);
    art.drawWater(g, world.map, box, time);
    snow(dt);
    ice?.draw(g, icy(), world.ice.now === 'cracking' ? 1 - (world.ice.thawAt - world.time) / ICE.thaw : 0, world.ice.holes, world.time, calm.matches ? 0 : time);
    if (white && snowed) {
      g.globalAlpha = snowed;
      g.drawImage(white.ground, 0, 0);
      g.globalAlpha = 1;
    }
    // a chuva e o vento chegam e vão embora aos poucos
    const ease = (v, on) => Math.max(0, Math.min(1, v + (on ? dt : -dt) / 2));
    wet = ease(wet, world.weather.type === 'rain');
    gust = ease(gust, world.weather.type === 'wind');
    soak = Math.max(0, Math.min(1, soak + (world.weather.type === 'rain' ? dt / 10 : -dt / 35))); // molha em 10 s, seca em 35
    if (soak && snowed < 1) {
      g.globalAlpha = soak * (1 - snowed);
      g.drawImage(damp.canvas, 0, 0);
      g.globalAlpha = 1;
    }

    for (const t of allTowns) if (seen(t.dock.lx, t.dock.ly, 4)) put(clad(t.dock.lx, t.dock.ly, () => art.dockSprite(t.dock.wx - t.dock.lx, t.dock.wy - t.dock.ly, toil(time, 8, t.id * 5))), t.dock.lx * TILE + 8, t.dock.ly * TILE + 8);

    stains = stains.filter((m) => world.time - m.at < STAIN_LIFE);
    if (settings.blood) for (const m of stains) {
      if (!seen(m.x / TILE, m.y / TILE)) continue;
      g.globalAlpha = 0.85 * Math.min(1, (STAIN_LIFE - world.time + m.at) / 12);
      put(m.s, m.x, m.y);
    }
    g.globalAlpha = 1;

    if (wet && snowed < 0.5 && !calm.matches) drawHits(vx, vy, time);

    // sombras de nuvem; no branco da neve a mesma sombra pareceria uma bolha cinza
    g.globalAlpha = 0.11 - 0.07 * snowed;
    const cx = Math.round(time * 7) % 512, cy = Math.round(time * 2.4) % 384;
    for (let y = Math.floor((vy - cy) / 384) * 384 + cy; y < vy + view.h; y += 384) for (let x = Math.floor((vx - cx) / 512) * 512 + cx; x < vx + view.w; x += 512) g.drawImage(clouds, x, y);
    g.globalAlpha = 1;

    // caminho das ordens das tropas selecionadas
    for (const u of sel) {
      if (u.kind !== 'unit') continue;
      const ship = u.type === 'ship';
      const wide = girth(u), r = ring(wide, '#fff0b8');
      g.drawImage(r, Math.round((u.px + (u.x - u.px) * k) * TILE) - wide, Math.round((u.py + (u.y - u.py) * k) * TILE) - Math.round(wide * 0.55));
    }
    if (state.showOrders) {
      const dot = state.frozen ? 2 : 1; // congelado, o plano fica mais visível e cada parada ganha um marco
      for (const u of sel) {
        if (u.kind !== 'unit') continue;
        let [x, y] = [u.x, u.y];
        for (const q of [u.order, ...u.queue]) {
          if (!q) continue;
          const goal = q.target ?? q.tree;
          const tx = goal?.x ?? (q.pair ? q.pair.wx + 0.5 : q.x), ty = goal?.y ?? (q.pair ? q.pair.wy + 0.5 : q.y);
          const n = Math.hypot(tx - x, ty - y) * 2;
          g.fillStyle = goal || q.attack || (q.type === 'ram' && !q.gentle) ? '#ff8a6a' : '#fff0b8';
          for (let i = 1; i < n; i++) g.fillRect(Math.round((x + ((tx - x) * i) / n) * TILE), Math.round((y + ((ty - y) * i) / n) * TILE), dot, dot);
          if (state.frozen) g.fillRect(Math.round(tx * TILE) - 2, Math.round(ty * TILE) - 2, 5, 5);
          [x, y] = [tx, ty];
        }
      }
    }
    if (hover && hover.kind !== 'town' && hover.kind !== 'tower' && hover.kind !== 'camp' && !selected.has(hover)) { const w = girth(hover); g.drawImage(ring(w, hp(hover)), Math.round(hover.x * TILE) - w, Math.round(hover.y * TILE) - Math.round(w * 0.55)); }
    for (const t of allTowns) {
      if (real(t) !== hover && !selected.has(real(t))) continue;
      const [x, y] = [t.tx * TILE - 20, t.ty * TILE - 20];
      g.fillStyle = selected.has(real(t)) ? '#fff0b8' : hp(t);
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.fillRect(x + a * 47, y + b * 55, 9, 1); g.fillRect(x + a * 55, y + b * 47, 1, 9); }
      if (t.rally && selected.has(t)) { g.fillStyle = '#fff0b8'; g.fillRect(Math.round(t.rally.x * TILE), Math.round(t.rally.y * TILE) - 12, 1, 12); g.fillStyle = clanOf(0).color; g.fillRect(Math.round(t.rally.x * TILE) + 1, Math.round(t.rally.y * TILE) - 12, 7, 5); }
    }

    const corners = (x, y, w, h) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.fillRect(a > 0 ? x + w - 7 : x - w, y + b * h, 7, 1); g.fillRect(x + a * w - (a > 0 ? 1 : 0), b > 0 ? y + h - 6 : y - h, 1, 7); } };
    for (const t of allTowers) {
      if (real(t) !== hover && !selected.has(real(t))) continue;
      const [x, y] = [t.x * TILE, t.y * TILE], next = nextTower(t);
      g.fillStyle = selected.has(real(t)) || !t.hp ? '#fff0b8' : hp(t);
      corners(x, y, 19, 18);
      if (!selected.has(t)) continue;
      // até onde ela atira: cheio agora, pontilhado depois da melhoria
      for (const [r, gapA] of [[statsOf(t)?.range, 0.02], [next?.range, 0.06]]) if (r) for (let a = 0; a < 6.28; a += gapA) g.fillRect(Math.round(x + Math.cos(a) * r * TILE), Math.round(y + Math.sin(a) * r * TILE), 1, 1);
    }

    // rituais: o círculo se fecha até o efeito cair; quem mira vê a área antes de lançar
    const circle = (x, y, r, color, fill = 1) => {
      g.fillStyle = color;
      const n = Math.round(r * TILE * 2.2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + time * 0.25;
        if (i % 12 < 3 + 7 * fill) g.fillRect(Math.round(x * TILE + Math.cos(a) * r * TILE), Math.round(y * TILE + Math.sin(a) * r * TILE), 2, 1);
      }
    };
    for (const c of allCamps) {
      if (real(c) !== hover && !selected.has(real(c))) continue;
      g.fillStyle = selected.has(real(c)) ? '#fff0b8' : hp(c);
      corners(c.x * TILE, c.y * TILE - 4, 30, 24);
      if (selected.has(c) && c.owner === 0) circle(c.x, c.y, CAMP.reach, '#a9f08a', 0.4); // até onde ele cura
    }
    for (const u of sel) if (u.type === 'jarl') circle(u.px + (u.x - u.px) * k, u.py + (u.y - u.py) * k, JARL.range, '#fff0b8', 0.6); // até onde ele lidera
    for (const m of world.rites) {
      if (!seen(m.x, m.y, 14) || (m.o !== 0 && fog && !fog.sees(m.x, m.y))) continue;
      const { radius, color } = RITES[m.id], left = Math.max(0, (m.at - world.time) / WARN);
      circle(m.x, m.y, radius, color);
      circle(m.x, m.y, Math.max(0.5, radius * left), '#fff6dc', 0.4);
      g.globalAlpha = 0.12 + 0.12 * (1 - left);
      g.fillStyle = color;
      g.beginPath(); g.arc(m.x * TILE, m.y * TILE, radius * TILE, 0, 6.3); g.fill();
      g.globalAlpha = 1;
    }
    for (const e of world.eyes) if (e.o === 0) circle(e.x, e.y, e.radius, RITES.odin.color, 0);
    for (const m of world.mists) {
      if (!seen(m.x, m.y, 10) || (fog && !fog.sees(m.x, m.y))) continue;
      const { color } = RITES.serpente, R = m.radius * TILE;
      circle(m.x, m.y, m.radius, color);
      g.save();
      g.beginPath(); g.arc(m.x * TILE, m.y * TILE, R, 0, 6.3); g.clip();
      g.globalAlpha = 0.2 * Math.min(1, m.left / 2);
      g.fillStyle = color;
      g.fillRect(m.x * TILE - R, m.y * TILE - R, R * 2, R * 2);
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4 + (calm.matches ? 0 : time * (0.12 + (i % 3) * 0.05)), d = Math.sqrt((i + 0.5) / 16) * R;
        g.globalAlpha = 0.2 * Math.min(1, m.left / 2);
        g.fillStyle = i % 3 ? color : '#7fcf6a';
        g.beginPath(); g.ellipse(Math.round(m.x * TILE + Math.cos(a) * d), Math.round(m.y * TILE + Math.sin(a) * d), 26, 14, 0, 0, 6.3); g.fill();
      }
      g.restore();
      if (!calm.matches && Math.random() < 0.3) { const a = Math.random() * 6.28, d = Math.random() * R; bits.push({ x: m.x * TILE + Math.cos(a) * d, y: m.y * TILE + Math.sin(a) * d, vx: 0, vy: -10, g: 0, t: 0, life: 1, c: Math.random() < 0.5 ? color : '#7fcf6a', s: 2 }); }
    }
    if (state.path?.length > 1) {
      g.fillStyle = '#fff0b8';
      state.path.forEach(([x, y], i) => { if (i % 2) g.fillRect(Math.round(x * TILE), Math.round(y * TILE), 2, 2); });
      for (const { x, y } of state.slots) g.drawImage(ring(6, '#a9f08a'), Math.round(x * TILE) - 6, Math.round(y * TILE) - 3);
    }
    if (state.aim) circle(state.aim.x, state.aim.y, RITES[state.rite].radius, RITES[state.rite].color);
    for (const u of allUnits) {
      const c = u.mend > world.time ? RITES.freyr.color : u.fury > world.time ? RITES.tyr.color : u.skin > world.time ? RITES.urso.color : u.slow > world.time ? RITES.lobo.color : null;
      if (!c) continue;
      g.drawImage(ring(8, c), Math.round(u.x * TILE) - 8, Math.round(u.y * TILE) - 4);
      if (!calm.matches && Math.random() < 0.08) bits.push({ x: u.x * TILE + (Math.random() - 0.5) * 10, y: u.y * TILE - 6, vx: 0, vy: -16, g: 0, t: 0, life: 0.7, c, s: 1 });
    }

    // objetos em ordem de profundidade
    const items = [], alight = new Map(world.trees.map((t) => [t.i, t])), stoked = new Set();
    for (let y = Math.max(0, Math.floor(vy / TILE) - 1); y < Math.min(H, (vy + view.h) / TILE + 5); y++) for (const s of scenery[y]) {
      if (s.x <= vx - 72 || s.x >= vx + view.w + 24) continue;
      // longe dos olhos, a mata lembrada segue inteira
      if (world.ash[s.tile] > world.time && (!fog || fog.sees(s.tile % W, y))) burntTree(items, s, alight.get(s.tile), stoked, dt);
      else items.push(s);
    }
    for (const t of allTowns) {
      const n = housesOf(t);
      for (let i = t.houses ?? n; i < n; i++) onEvent({ type: 'house', plot: t.plots[i], x: t.plots[i][0] + 1, y: t.plots[i][1] + 1 });
      t.houses = n;
      if (!seen(t.x, t.y, 9)) continue;
      const work = works.get(real(t)), p = work?.level === t.level ? progress(work) : 1, tier = tierOf(t);
      t.plots.forEach((plot, i) => {
        const [x, y] = plot, look = i === t.plots.length - 1 ? 4 : (i + t.id) % 4, at = { x: x * TILE, y: y * TILE, z: (y + 2) * TILE - 2 };
        const field = clad(x, y, () => art.plotSprite(look, toil(time, look === 2 ? 3 : 8, i * 5 + t.id)));
        if (i >= n) return items.push({ s: field, ...at });
        if (fallen(t, i)) return items.push({ s: clad(x, y, () => art.ruinSprite(i % 2)), ...at, smoke: Math.random() < 0.03 });
        // casa nova sobe do lote; casa antiga é reformada junto com a cidade
        const q = progress(works.get(plot)), old = q < 1 ? field : p < 1 && clad(x, y, () => art.houseSprite(look, t.level - 1));
        items.push({ s: clad(x, y, () => art.houseSprite(look, t.level)), old, p: q < 1 ? q : p, yard: YARD.house, ...at, smoke: !old && Math.random() < 0.012 });
      });
      const beat = calm.matches ? 0 : Math.floor(time * 6 + t.id * 1.37) % art.BEATS;
      const frac = t.hp / maxHp(t), hurt = wear(frac), arrows = stuck(scars.get(real(t)) ?? [], frac);
      if (arrows.length) scars.set(real(t), arrows); else scars.delete(real(t));
      const q = t.hall?.work ? 1 - t.hall.work / HALL.time : p;
      items.push({ s: clad(t.x, t.y, () => art.townSprite(tier, t.owner, beat, hurt)), arrows, level: tier, p: q, old: q < 1 && clad(t.x, t.y, () => art.townSprite(tier - 1, t.owner, beat, hurt)), yard: tier === 4 ? YARD.hall : YARD.town, x: t.x * TILE, y: t.y * TILE, z: (t.y + 1.5) * TILE, flash: world.time - t.hurt < 0.07 });
      if (!t.real) {
        const part = t.fire / FIRE.max, houses = Math.floor(part * n);
        flames(items, t, FLAMES.town, t.x * TILE, t.y * TILE, (t.y + 1.5) * TILE + 0.1, part, dt);
        // as casas em volta também ardem, só no desenho
        t.plots.forEach((plot, i) => flames(items, plot, FLAMES.house, (plot[0] + 1) * TILE, (plot[1] + 1) * TILE + 2, (plot[1] + 2) * TILE - 1.9, i < houses ? 1 : 0, dt, false));
      }
      if (Math.random() < 0.05) bits.push({ x: t.x * TILE, y: t.y * TILE - 22, vx: 4, vy: -11, g: 0, t: 0, life: 2.2, c: '#c9ccd2', s: 2, smoke: true });
      if (t.hp < maxHp(t) * 0.5 && Math.random() < 0.3) bits.push({ x: t.x * TILE + (Math.random() - 0.5) * 34, y: t.y * TILE - Math.random() * 14, vx: 3, vy: -20, g: 0, t: 0, life: 0.8, c: Math.random() < 0.5 ? '#ff9a3d' : '#ffd36b', s: 2 });
    }
    for (const t of allTowers) {
      if (!seen(t.x, t.y, 5)) continue;
      const beat = calm.matches ? 0 : Math.floor(time * 6 + t.id * 1.37) % art.BEATS, next = nextTower(t);
      items.push({ s: clad(t.x, t.y, () => (t.altar ? art.altarSprite(t.owner, beat) : art.towerSprite(t.work ? t.level + 1 : t.level, t.owner, beat))), old: t.work && clad(t.x, t.y, () => art.towerSprite(t.level, t.owner, beat)), p: t.work && 1 - t.work / next.time, yard: YARD.tower, x: t.x * TILE, y: t.y * TILE, z: (t.y + (t.hp ? 0.8 : 0)) * TILE, flash: world.time - t.hurt < 0.07 });
      if (!t.real) flames(items, t, FLAMES[t.altar ? 'altar' : 'tower'], t.x * TILE, t.y * TILE, (t.y + 0.8) * TILE + 0.1, t.fire / FIRE.max, dt);
      if (t.hp && t.hp < maxHp(t) * 0.5 && !t.work && Math.random() < 0.2) bits.push({ x: t.x * TILE + (Math.random() - 0.5) * 18, y: t.y * TILE - 20 - Math.random() * 14, vx: 3, vy: -20, g: 0, t: 0, life: 0.8, c: Math.random() < 0.5 ? '#ff9a3d' : '#ffd36b', s: 2 });
    }
    for (const c of allCamps) {
      if (!seen(c.x, c.y, 4)) continue;
      const beat = calm.matches ? 0 : Math.floor(time * 6 + c.id * 1.37) % art.BEATS;
      items.push({ s: clad(c.x, c.y, () => art.campSprite(c.owner, beat)), old: c.work && clad(c.x, c.y, () => art.campSprite(c.owner, 0, false)), p: 1 - c.work / CAMP.time, yard: YARD.camp, x: c.x * TILE, y: c.y * TILE, z: (c.y + 0.8) * TILE, flash: world.time - c.hurt < 0.07 });
      if (!c.real) flames(items, c, FLAMES.camp, c.x * TILE, c.y * TILE, (c.y + 0.8) * TILE + 0.1, c.fire / FIRE.max, dt);
      if (!c.work && Math.random() < 0.05) bits.push({ x: c.x * TILE - 6, y: c.y * TILE + 8, vx: 4, vy: -11, g: 0, t: 0, life: 2.2, c: '#c9ccd2', s: 2, smoke: true });
    }
    for (const u of allUnits) {
      if (!seen(u.x, u.y, 3)) continue;
      items.push({ u, z: u.y * TILE });
      if (u.type !== 'ship' && (u.blaze > 0 || blazes.has(u))) flames(items, u, FLAMES.man, (u.px + (u.x - u.px) * k) * TILE, (u.py + (u.y - u.py) * k) * TILE, u.y * TILE + 0.1, u.blaze > 0 ? 1 : 0, dt, false);
      if (u.type === 'ship' && (u.fire > 0 || blazes.has(u))) flames(items, u, deck(long(u)), (u.px + (u.x - u.px) * k) * TILE, (u.py + (u.y - u.py) * k) * TILE + bobOf(u, time), u.y * TILE + 0.1, u.fire / FIRE.ship.max, dt);
    }
    for (const c of world.chests) if (seen(c.x, c.y, 3) && (!fog || fog.sees(c.x, c.y)) && (c.until - world.time > 6 || time % 0.4 < 0.28)) items.push({ s: art.chestSprite(), x: c.x * TILE, y: c.y * TILE + (calm.matches ? 0 : Math.sin(time * 2 + c.x) * 1.5), z: c.y * TILE });
    for (const f of world.folk) if (!f.aboard && seen(f.x, f.y, 3) && (!fog || fog.shows(f))) items.push({ f, z: f.y * TILE });
    items.sort((a, b) => (a.z ?? a.y) - (b.z ?? b.y));
    const sway = (i) => Math.round(gust * (calm.matches ? 2 : 2 + 1.6 * Math.sin(time * 3.2 - i.x * 0.03 + i.y * 0.02)));
    for (const i of items) {
      if (gust && i.tree !== undefined) {
        put(clad(i.x, i.y, () => art.treeSprite(i.tree, sway(i), i.grow)), i.x, i.y);
        if (!calm.matches && Math.random() < 0.004 * gust) bits.push({ x: i.x, y: i.y - 14, vx: 60 + Math.random() * 40, vy: -4, g: 12, t: 0, life: 1.6, c: Math.random() < 0.5 ? '#5f8f5a' : '#3f6d4c', s: 1 });
        continue;
      }
      if (i.u) { drawUnit(i.u, k, time); continue; }
      if (i.f) { drawFolk(i.f, k, time); continue; }
      if (i.site) i.s = clad(i.x, i.y, () => art.resourceSprite(...i.site, toil(time, 8, i.x)));
      let { s } = i;
      if (snowed && i.tree !== undefined) s = clad(i.x, i.y, () => art.treeSprite(i.tree, 0, i.grow));
      else if (i.cold && snowed > 0.15 + hash2(i.x, i.y, 14) * 0.8) s = i.cold;
      if (i.old) raise(i); else put(s, i.x, i.y);
      if (i.flash) g.drawImage(silhouette(i.s.canvas), Math.round(i.x) - i.s.ax, Math.round(i.y) - i.s.ay);
      if (i.arrows && !i.old) for (const a of i.arrows) { const [x, y] = art.skinSpot(i.level, a); put(art.stuckSprite(a.big, a.owner, a.dir), Math.round(i.x) + x, Math.round(i.y) + y); }
      if (i.smoke) bits.push({ x: i.x + 9, y: i.y + 2, vx: 4, vy: -9, g: 0, t: 0, life: 2.4, c: '#c9ccd2', s: 2, smoke: true });
    }

    for (const d of ghosts) {
      d.t += dt;
      const p = d.t / (d.ship ? 2 : 0.6), c = d.s.canvas;
      g.globalAlpha = Math.max(0, 1 - p);
      const cut = Math.round(d.s.ay * Math.min(1, p) * (d.ship ? 1 : 0.8));
      if (c.height > cut) g.drawImage(c, 0, 0, c.width, c.height - cut, Math.round(d.x) - d.s.ax, Math.round(d.y) - d.s.ay + cut, c.width, c.height - cut);
    }
    g.globalAlpha = 1;
    ghosts = ghosts.filter((d) => d.t < (d.ship ? 2 : 0.6));

    for (const a of world.arrows) {
      if (fog && !fog.sees(a.x, a.y)) continue;
      const big = a.from.unit.type === 'skadi';
      const d = Math.hypot(a.target.x - a.x0, a.target.y - a.y0), lift = (q) => Math.sin(Math.min(1, q) * Math.PI) * d * (big ? 0.4 : 2.4);
      const q = a.t / a.dur, dx = (a.target.x - a.x0) / d || 0, dy = (a.target.y - a.y0) / d || 0;
      const slope = (lift(q + 0.05) - lift(q)) / Math.max(0.05 * d * TILE, 0.1);
      if (big) { // quase um virote: haste grossa, penas na cor do clã e ponta larga
        const n = Math.hypot(dx, dy - slope) || 1, ux = dx / n, uy = (dy - slope) / n, X = a.x * TILE, Y = a.y * TILE - 10 - lift(q);
        const dot = (i, side, c) => { g.fillStyle = c; g.fillRect(Math.round(X + ux * i - uy * side), Math.round(Y + uy * i + ux * side), 1, 1); };
        for (let i = -9; i < 7; i += 0.5) { dot(i, 0, '#c39a5f'); dot(i, 1, '#50352f'); }
        for (let i = -9; i < -4; i += 0.5) for (const side of [-1, 2]) dot(i, side, clanOf(a.from.owner).color);
        for (let i = 6; i < 11; i += 0.5) for (let side = -2; side <= 3; side += 0.5) if (Math.abs(side - 0.5) <= (11 - i) / 2) dot(i, side, '#f2f6f2');
        if (a.lit) { // trapo em chamas atrás da ponta, que o voo joga para trás
          const lick = calm.matches ? 0 : Math.floor(time * 12) % 3;
          for (const [len, wide, c] of [[9 + lick, 3.4, '#d4552f'], [7 + lick, 2.4, '#f08a35'], [5, 1.8, '#ffc24d'], [3, 1, '#fff0a8']]) {
            for (let i = 0; i < len; i += 0.5) for (let side = -4; side <= 5; side += 0.5) if (Math.abs(side - 0.5) <= wide * (1 - i / len) ** 0.7) dot(10 - i, side, c);
          }
          if (!calm.matches) bits.push({ x: X - ux * 4, y: Y - uy * 4, vx: (Math.random() - 0.5) * 14, vy: -8, g: 0, t: 0, life: 0.5, c: Math.random() < 0.5 ? '#ffc24d' : '#d4552f', s: Math.random() < 0.4 ? 2 : 1 });
        }
        continue;
      }
      for (let i = 0; i < 6; i++) { g.fillStyle = i > 4 ? (a.lit ? '#ffc24d' : '#e9eef2') : a.lit && i > 2 ? '#f08a35' : '#5a4030'; g.fillRect(Math.round(a.x * TILE + dx * i), Math.round(a.y * TILE - 8 - lift(q) + (dy - slope) * i), 1, 1); }
      if (a.lit && !calm.matches) bits.push({ x: a.x * TILE, y: a.y * TILE - 8 - lift(q), vx: 0, vy: -6, g: 0, t: 0, life: 0.35, c: Math.random() < 0.5 ? '#ffc24d' : '#d4552f', s: 1 });
    }

    if (state.frozen) bits.length = held;
    for (const b of bits) {
      b.t += dt;
      b.vy += b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      g.globalAlpha = b.smoke ? 0.5 * (1 - b.t / b.life) : Math.min(1, 2 - (2 * b.t) / b.life);
      g.fillStyle = b.c;
      const s = b.smoke ? b.s + Math.floor(b.t * 1.4) : b.s;
      if (b.t < b.life) g.fillRect(Math.round(b.x), Math.round(b.y), s, s);
    }
    g.globalAlpha = 1;
    bits = bits.filter((b) => b.t < b.life);

    // luz do dia e janelas acesas
    const [lr, lg, lb] = light(world.time).map((c, i) => Math.round(c * (1 - wet * [0.24, 0.18, 0.1][i])));
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = `rgb(${lr},${lg},${lb})`;
    g.fillRect(vx, vy, view.w, view.h);
    if (lr < 225) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.min(1, (225 - lr) / 70);
      for (const t of allTowns) {
        if (!seen(t.x, t.y, 9)) continue;
        g.drawImage(glow, t.x * TILE - 32, t.y * TILE - 26);
        t.plots.forEach(([x, y], i) => { if (i < t.houses && !fallen(t, i)) g.drawImage(glow, 0, 0, 64, 64, (x + 1) * TILE - 18, (y + 1) * TILE - 12, 36, 36); });
      }
      for (const c of allCamps) if (!c.work && seen(c.x, c.y, 4)) g.drawImage(glow, c.x * TILE - 32, c.y * TILE - 24);
      g.globalAlpha = 1;
    }
    // o fogo ilumina em volta, mais ainda de noite
    g.globalCompositeOperation = 'lighter';
    const shine = lr < 225 ? 1 : 0.5;
    for (const t of [...allTowns, ...allTowers, ...allCamps, ...allUnits]) {
      if (!ablaze(t) || !seen(t.x, t.y, 5)) continue;
      g.globalAlpha = shine * Math.min(1, 0.3 + t.fire / (t.type === 'ship' ? FIRE.ship.max : FIRE.max));
      g.drawImage(glow, t.x * TILE - 56, t.y * TILE - 64, 112, 112);
    }
    // uma luz só a cada 4x4 tiles de mata: somadas árvore a árvore, estourariam em branco
    const lamps = new Map();
    for (const t of world.trees) {
      if (!seen(t.x, t.y, 5) || (fog && !fog.sees(t.x, t.y))) continue;
      const cell = (t.y >> 2) * W + (t.x >> 2), { x, y, fire } = lamps.get(cell) ?? t; // fica na primeira que acendeu
      lamps.set(cell, { x, y, fire: Math.max(fire, t.fire) });
    }
    for (const t of lamps.values()) {
      g.globalAlpha = shine * 0.7 * Math.min(1, t.fire / 4);
      g.drawImage(glow, t.x * TILE - 48, t.y * TILE - 56, 96, 96);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    if (fog) { drift(dt); g.drawImage(veil, 0, 0, WORLD_W, WORLD_H); }
    if (!calm.matches) drawSky(vx, vy, time);

    for (const u of allUnits) {
      if (!seen(u.x, u.y) || (u.hp >= u.maxHp && !selected.has(u) && u !== hover)) continue;
      const ship = u.type === 'ship';
      bar(u.x * TILE, u.y * TILE - (ship ? 42 : 23), ship ? 26 + 2 * art.STRETCH * long(u) : 12, u.hp / u.maxHp, hp(u));
    }
    // drakkar preso: o aviso em cima e, com as tropas em volta, quanto falta para soltar
    for (const u of allUnits) {
      if (!frozen(u) || u.owner !== 0 || !seen(u.x, u.y, 4)) continue;
      put(floe, u.x * TILE, u.y * TILE - 56);
      if (u.dig) bar(u.x * TILE, u.y * TILE - 47, 26, u.dig, '#a5d8ee');
    }
    for (const t of allTowns) if (seen(t.x, t.y, 4) && (t.hp < maxHp(t) - 1 || real(t) === hover || selected.has(real(t)))) bar(t.x * TILE, t.y * TILE - TOP[tierOf(t)], 40, t.hp / maxHp(t), hp(t));

    for (const t of world.towns) if (seen(t.x, t.y, 9)) for (const h of t.huts) if (h.hp > 0 && h.hp < h.maxHp && (!fog || fog.sees(h.x, h.y))) bar(h.x * TILE, h.y * TILE - 24, 18, h.hp / h.maxHp, hp(h));
    plunder(state, allUnits, allTowns, dt, time);
    for (const t of allTowers) if (t.hp && seen(t.x, t.y, 6) && (t.hp < maxHp(t) - 1 || real(t) === hover || selected.has(real(t)))) bar(t.x * TILE, t.y * TILE - (t.altar ? 46 : HIGH[t.level]), 26, t.hp / maxHp(t), hp(t));
    for (const c of allCamps) if (seen(c.x, c.y, 4) && (c.hp < c.maxHp - 1 || real(c) === hover || selected.has(real(c)))) bar(c.x * TILE, c.y * TILE - 36, 26, c.hp / c.maxHp, hp(c));

    for (const m of marks) {
      m.t += beat;
      const r = Math.max(2, Math.round(11 - m.t * 22));
      g.drawImage(ring(r, m.color), Math.round(m.x * TILE) - r, Math.round(m.y * TILE) - Math.round(r * 0.55));
    }
    marks = marks.filter((m) => m.t < 0.45);
    if (drag) {
      g.strokeStyle = '#fff0b8';
      g.lineWidth = 1;
      const [x0, y0, x1, y1] = [Math.min(drag.x0, drag.x1), Math.min(drag.y0, drag.y1), Math.max(drag.x0, drag.x1), Math.max(drag.y0, drag.y1)].map((v) => Math.round(v * TILE));
      g.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0, y1 - y0);
    }
    if (state.tip) guide(state.tip, state.touch, time);
    labels(state);
  }

  // tutorial: a seta sobre o alvo ou, com ele fora da vista, na borda da tela, e ao lado o gesto pedido
  function guide({ x, y, act, box, town }, touch, time) {
    if (!act) return;
    const still = calm.matches, z = view.zoom, pressed = !still && time % 1 > 0.6;
    const px = x * TILE;
    let py = y * TILE - (town ? TOP[town.level] + 26 : 34);
    // a área livre entre os painéis do topo e de baixo
    const low = innerHeight < 520;
    const [left, right, top, bottom] = [view.x + (low ? 110 : 40) / z, view.x + view.w - 60 / z, view.y + (low ? 100 : 130) / z, view.y + view.h - (low ? 130 : 240) / z];
    // com o alvo à vista mas sem espaço acima dele, a seta desce sobre ele em vez de apontar para fora
    if (y * TILE > top) py = Math.max(top, py);
    const cx = Math.max(left, Math.min(right, px)), cy = Math.max(top, Math.min(bottom, py));
    const [dx, dy] = [px - cx, py - cy];
    const way = !dx && !dy ? 'down' : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    const bob = still ? 0 : Math.round(Math.sin(time * 5) * 2);
    if (box && !touch && !dx && !dy) {
      // mostra o arrasto: a caixa se abre em volta das tropas, com o mouse no canto
      const k = still ? 1 : Math.min(1, (time % 2) / 1.3), [x0, y0, x1, y1] = box.map((v) => Math.round(v * TILE));
      const [w, h] = [Math.round((x1 - x0) * k), Math.round((y1 - y0) * k)];
      g.strokeStyle = '#f3c95c';
      g.lineWidth = 1;
      g.strokeRect(x0 + 0.5, y0 + 0.5, w, h);
      return put(art.gestureSprite(act, touch, k < 1), x0 + w + 9, y0 + h + 8);
    }
    const side = way === 'down' || way === 'up';
    put(art.pointerSprite(way), cx + (side ? 0 : bob), cy + (side ? bob : 0));
    if (way === 'down' && !dy) put(art.gestureSprite(act, touch, pressed), cx + 20, cy);
  }

  function label(text, x, y, color, size) {
    o.font = `700 ${size}px "Trebuchet MS", sans-serif`;
    o.lineWidth = 4;
    o.strokeStyle = 'rgba(16,22,36,.85)';
    o.strokeText(text, x, y);
    o.fillStyle = color;
    o.fillText(text, x, y);
  }
  function labels(state) {
    o.clearRect(0, 0, innerWidth, innerHeight);
    if (!state.started) return;
    o.textAlign = 'center';
    o.lineJoin = 'round';
    for (const t of towns()) {
      if (!seen(t.x, t.y, 5)) continue;
      const [x, y] = toScreen(t.x, t.y);
      if (t.hall) label(clock(Math.ceil(t.hall.work || t.hall.hold)), x, y - (TOP[4] + 5) * view.zoom - 16, '#ffe08a', 16);
      label(t.name, x, y - (TOP[tierOf(t)] + 5) * view.zoom, t.owner < 0 ? '#e4dcc2' : `color-mix(in srgb, ${clanOf(t.owner).color}, white 45%)`, view.zoom > 1 ? 14 : 11);
    }
    for (const { site, kind, rich } of isles()) {
      if (view.zoom < 1.5 || !seen(site.x, site.y)) continue;
      const [x, y] = toScreen(site.x + 1.5, site.y + 2);
      label(`${RESOURCES[kind].name} ${'★'.repeat(rich)}`, x, y + 14, '#ffe08a', 12);
    }
    for (const u of world.units) {
      if (u.type !== 'ship' || !seen(u.x, u.y)) continue;
      if (u.owner !== 0) continue;
      const waiting = u.order?.type === 'pickup';
      if (!u.cargo.length && !waiting) continue;
      const [x, y] = toScreen(u.x, u.y);
      label(`${spaceOf(u.cargo)}/${seats(u)}`, x, y - 45 * view.zoom, waiting ? '#ffe08a' : '#ffffff', 13);
    }
    for (const s of sacks) if (s.done && s.n) { const [x, y] = toScreen(s.to.x, s.to.y); label(`+${s.n}`, x, y - (48 + (s.t - s.life) * 16) * view.zoom, '#ffffff', 16); }
    for (const [n, group] of Object.entries(state.groups)) for (const u of group) if (u.hp > 0 && !u.aboard && seen(u.x, u.y)) { const [x, y] = toScreen(u.x, u.y); label(n, x + 9 * view.zoom, y + 2, '#fff0b8', 11); }
  }

  function drawMini(m, pings, time) {
    m.drawImage(mini, 0, 0);
    const { tiles } = world.ice;
    m.fillStyle = '#dcebf0';
    const gone = new Set(world.ice.holes.flatMap((h) => h.tiles));
    for (let i = 0; i < tiles.length * icy(); i++) if (!gone.has(tiles[i])) m.fillRect(tiles[i] % W, (tiles[i] / W) | 0, 1, 1);
    if (fog) m.drawImage(veil, 0, 0);
    // um losango por ilha, na cor do recurso, com um ponto por riqueza
    for (const { site, kind, rich } of isles()) {
      for (let d = -2; d <= 2; d++) { m.fillStyle = '#10182a'; m.fillRect(site.x + 1 + d, site.y - 2 + Math.abs(d), 1, 5 - 2 * Math.abs(d)); }
      m.fillStyle = MINE[kind];
      m.fillRect(site.x, site.y, 3, 1);
      m.fillRect(site.x + 1, site.y - 1, 1, 3);
      m.fillStyle = '#ffe08a';
      for (let i = 0; i < rich; i++) m.fillRect(site.x + 2 - rich + i * 2, site.y + 4, 1, 1);
    }
    for (const u of units()) { m.fillStyle = clanOf(u.owner).color; const s = u.type === 'ship' ? 2 : 1; m.fillRect(u.x | 0, u.y | 0, s, s); }
    // prata no mar pisca no minimapa
    if (time % 0.8 < 0.5) for (const e of [...units().filter((u) => u.type === 'ship' && u.loot), ...world.chests.filter((c) => !fog || fog.sees(c.x, c.y))]) { m.fillStyle = '#ffffff'; m.fillRect((e.x | 0) - 1, (e.y | 0) - 1, 4, 4); }
    for (const t of towns()) {
      if (t.hall) { m.fillStyle = '#ffe08a'; m.fillRect(t.tx - 5, t.ty - 5, 11, 11); }
      m.fillStyle = '#10182a';
      m.fillRect(t.tx - 3, t.ty - 3, 7, 7);
      m.fillStyle = clanOf(t.owner).color;
      m.fillRect(t.tx - 2, t.ty - 2, 5, 5);
    }
    for (const t of towers()) if (t.level) { m.fillStyle = '#10182a'; m.fillRect(t.tx - 1, t.ty - 1, 4, 4); m.fillStyle = clanOf(t.owner).color; m.fillRect(t.tx, t.ty, 2, 2); }
    // acampamento: uma tenda na cor do clã
    for (const c of camps()) for (const [color, top] of [['#10182a', 3], [clanOf(c.owner).color, 2]]) { m.fillStyle = color; for (let d = 0; d <= top; d++) m.fillRect(Math.round(c.x) - d, Math.round(c.y) - 2 + d + (top === 3 ? -1 : 0), d * 2 + 1, top === 3 && d === 3 ? 2 : 1); }
    // só o jarl do jogador; a bordo, a bandeira segue o drakkar
    const j = jarlOf(world, 0), at = j?.aboard || j;
    if (at) { const s = art.jarlFlag(0); m.drawImage(s.canvas, (at.x | 0) - s.ax, (at.y | 0) - s.ay); }
    m.strokeStyle = '#ff5b45';
    for (const p of pings) { const r = 3 + ((time * 9) % 9); m.strokeRect(Math.round(p.x - r) + 0.5, Math.round(p.y - r) + 0.5, Math.round(r * 2), Math.round(r * 2)); }
    m.strokeStyle = '#fff6dc';
    m.strokeRect(Math.round(view.x / TILE) + 0.5, Math.round(view.y / TILE) + 0.5, Math.round(view.w / TILE) - 1, Math.round(view.h / TILE) - 1);
  }

  return { view, resize, clamp, center, zoomTo, toTile, toScreen, treeAt, seen, setWorld, setFog, onEvent, mark, draw, drawMini };
}
