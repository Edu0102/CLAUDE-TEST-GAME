import { DT, NEUTRAL } from './config.js';
import { flowField, nextStep, spots } from './path.js';
import { foe } from './diplomacy.js';
import { visible } from './stealth.js';
import { deposits } from './map.js';
import { held } from './camp.js';

const SPEED = 1.3, HP = 24;
const BIRTH = 12; // segundos até a cidade repor um cidadão
const FEAR = 6, CALM = 3; // inimigo a FEAR tiles assusta; volta ao trabalho após CALM segundos
const IDLE = 0.25; // fração da produção que sobra sem ninguém trabalhando

export const jobs = (t) => 3 + t.level;
// t.folk: quantos estão trabalhando agora; escondido ou em fuga não conta
export const staff = (t) => IDLE + (1 - IDLE) * Math.min(1, t.folk / jobs(t));
// riqueza das ilhas do clã em um recurso, na medida de quem está trabalhando
export const worked = (w, o, kind) => w.towns.reduce((s, t) => (t.owner === o ? s + shareOf(w, t, kind) * staff(t) : s), held(w, o, kind));
// t.share é a parte do recurso principal; a do segundo, na ilha grande, sai da mesma divisão
function shareOf(w, t, kind) {
  const { more = [], rich } = w.map.isles[t.region];
  return more.reduce((s, d) => (d.kind === kind ? s + (t.share * d.rich) / rich : s), t.goods === kind ? t.share : 0);
}

export function initFolk(w) {
  w.folk = [];
  for (const t of w.towns) {
    const isle = w.map.isles[t.region];
    const near = (x, y) => { const [[a, b]] = spots(w.map, t.region, x, y, 1); return { x: a, y: b }; };
    Object.assign(t, {
      goods: isle.kind, share: isle.rich / w.towns.filter((v) => v.region === t.region).length, folk: 0, birth: 0,
      // o primeiro é a porta da cidade; os outros, onde se trabalha
      ways: [near(t.tx, t.ty + 2), ...t.plots.map(([x, y]) => near(x, y + 2)), ...deposits(isle).map(({ site }) => near(site.x + 1, site.y + 2)), near(t.dock.lx, t.dock.ly)],
    });
    if (t.owner !== NEUTRAL) for (let i = 0; i < jobs(t); i++) { born(w, t); t.folk++; }
  }
}

function born(w, t) {
  const [door] = t.ways;
  w.folk.push({
    id: w.nextId++, kind: 'folk', type: 'folk', owner: t.owner, town: t, region: t.region, x: door.x + 0.5, y: door.y + 0.5,
    hp: HP, maxHp: HP, way: door, step: null, until: 0, scared: -99, hurt: -9, moving: false, flip: false, aboard: null,
  });
}

// cidadão não pisa no mar congelado: no degelo ficaria parado na água
const dry = (map) => ({ ...map, walk: map.region, root: map.coast.map((_, r) => r) });
// anda de centro em centro de tile; true quando chegou
function go(w, f) {
  if (!f.step) {
    const land = dry(w.map);
    f.way.field ??= flowField(land, f.region, [[f.way.x, f.way.y]]);
    f.step = nextStep(land, f.region, f.way.field, f.x | 0, f.y | 0);
  }
  if (!f.step) return true;
  const dx = f.step[0] + 0.5 - f.x, dy = f.step[1] + 0.5 - f.y, d = Math.hypot(dx, dy), s = SPEED * DT;
  f.moving = true;
  if (Math.abs(dx) > 0.05) f.flip = dx < 0;
  if (d <= s) { f.x += dx; f.y += dy; f.step = null; } else { f.x += (dx / d) * s; f.y += (dy / d) * s; }
  return false;
}

export function tickFolk(w) {
  const turn = Math.round(w.time / DT), count = new Map();
  for (const t of w.towns) t.folk = 0;
  for (const f of w.folk) {
    const t = f.town, [door] = t.ways;
    f.owner = t.owner; // cidade tomada leva os cidadãos junto
    f.moving = false;
    count.set(t, (count.get(t) ?? 0) + 1);
    if ((turn + f.id) % 10 === 0 && w.units.some((u) => u.owner !== NEUTRAL && foe(w, f.owner, u.owner) && visible(f.owner, u) && Math.hypot(u.x - f.x, u.y - f.y) < FEAR)) f.scared = w.time;
    if (w.time - f.scared < CALM) {
      f.way = door;
      if (!f.aboard && go(w, f)) f.aboard = t;
      f.until = 0;
      continue;
    }
    f.aboard = null;
    t.folk++;
    if (w.time < f.until || !go(w, f)) continue;
    if (f.until) { // terminou aqui: alterna entre a porta e um lugar de trabalho
      f.way = f.way === door ? t.ways[1 + ((w.rng() * (t.ways.length - 1)) | 0)] : door;
      f.until = 0;
    } else f.until = w.time + (f.way === door ? 1 : 6) + w.rng() * 4;
  }
  for (const t of w.towns) {
    if (t.owner === NEUTRAL || (count.get(t) ?? 0) >= jobs(t) || w.time - t.lastHit < 8) continue;
    t.birth += DT;
    if (t.birth >= BIRTH) { t.birth = 0; born(w, t); }
  }
}
