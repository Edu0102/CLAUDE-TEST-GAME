// Tutorial: quatro objetivos em ordem. O passo atual fica em w.guide, que só existe no modo Tutorial
import { NEUTRAL, UNITS } from './config.js';
import { START_ARMY, townsOf, popUsed, popCap } from './sim.js';
import { foe } from './diplomacy.js';
import { tr } from './lang.js';

const RECRUITS = 3;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (list, to) => list.toSorted((a, b) => dist(a, to) - dist(b, to))[0];
const homeland = (w) => w.map.towns.find((t) => t.owner === 0);
const men = (w) => w.units.filter((u) => u.owner === 0 && u.type !== 'ship' && u.type !== 'jarl' && !u.aboard);
const ships = (w) => w.units.filter((u) => u.owner === 0 && u.type === 'ship');
const recruited = (w) => Math.max(0, Math.min(RECRUITS, men(w).length + ships(w).reduce((s, u) => s + u.cargo.filter((c) => c.type !== 'jarl').length, 0) - START_ARMY.length));
const village = (w) => w.towns.find((t) => t.region === homeland(w).region && t.owner !== 0);
const guards = (w, t) => (t ? w.units.filter((u) => u.owner === t.owner && dist(u, t) < 12).length : 0);
// a aldeia livre mais perto e menos guardada; sem nenhuma, uma cidade inimiga, e só então a de quem está em paz
function abroad(w) {
  const home = homeland(w), away = w.towns.filter((t) => t.region !== home.region && t.owner !== 0);
  const pool = [away.filter((t) => t.owner === NEUTRAL), away.filter((t) => foe(w, 0, t.owner)), away].find((l) => l.length) ?? [];
  const score = (t) => dist(t, home) + guards(w, t) * 6;
  return pool.toSorted((a, b) => score(a) - score(b))[0];
}

// aim diz para onde apontar: { x, y } com act 'select' ou 'order', a caixa das tropas a selecionar ou o botão a apertar.
// null: é só esperar
function hire(w, sel, type, enough) {
  if (enough) return null;
  const [t] = sel, mine = t?.kind === 'town' && t.owner === 0, to = mine ? t : townsOf(w, 0)[0];
  return to && { x: to.x, y: to.y, town: to, ...(mine ? { button: `[data-hire="${type}"]` } : { act: 'select' }) };
}
function assault(w, sel, t) {
  const all = men(w), going = (o) => o?.target === t || o?.then?.target === t;
  if (!t || !all.length || w.units.some((u) => u.owner === 0 && going(u.order))) return null;
  // o maior bando: quem ficou espalhado não conta
  const band = all.map((u) => all.filter((v) => dist(u, v) < 9)).reduce((a, b) => (b.length > a.length ? b : a));
  if (band.filter((u) => sel.includes(u)).length * 2 >= band.length) return { x: t.x, y: t.y, town: t, act: 'order' };
  const xs = band.map((u) => u.x), ys = band.map((u) => u.y);
  const box = [Math.min(...xs) - 1, Math.min(...ys) - 1.6, Math.max(...xs) + 1, Math.max(...ys) + 0.6];
  return { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2, act: 'select', box, button: '#army' };
}
const queued = (w, ok) => townsOf(w, 0).flatMap((t) => t.queue).filter((q) => ok(q.type)).length;
const sail = (w, sel) => hire(w, sel, 'ship', queued(w, (k) => k === 'ship'));

export const STEPS = [
  {
    icon: 'axe', text: (w) => tr(`Recrute tropas: ${recruited(w)}/${RECRUITS}`, `Recruit troops: ${recruited(w)}/${RECRUITS}`), done: (w) => recruited(w) >= RECRUITS,
    aim: (w, sel) => hire(w, sel, 'axe', recruited(w) + queued(w, (k) => k !== 'ship') >= RECRUITS),
  },
  { icon: 'town', text: (w) => tr(`Tome ${village(w).name}`, `Capture ${village(w).name}`), done: (w) => !village(w), aim: (w, sel) => assault(w, sel, village(w)) },
  { icon: 'ship', text: () => tr(`Construa um ${UNITS.ship.name}`, `Build a ${UNITS.ship.name}`), done: (w) => ships(w).length > 0, aim: sail },
  {
    icon: 'attack', text: (w) => tr(`Tome ${abroad(w)?.name ?? 'uma cidade'}, em outra ilha`, `Capture ${abroad(w)?.name ?? 'a town'}, on another island`), done: (w) => townsOf(w, 0).some((t) => t.region !== homeland(w).region),
    // sem drakkar, volta a apontar para ele; com pouca tropa para o que a aldeia guarda, para o recrutamento
    aim(w, sel) {
      const t = abroad(w);
      if (!ships(w).length) return sail(w, sel);
      const need = Math.min(UNITS.ship.cap, guards(w, t) + 4), coming = queued(w, (k) => k !== 'ship');
      const few = men(w).length < need && (coming || popUsed(w, 0) < popCap(w, 0));
      return few ? hire(w, sel, 'axe', men(w).length + coming >= need) : assault(w, sel, t);
    },
  },
];

// Passa pelos objetivos já cumpridos; true se algum foi
export function advance(w) {
  const from = w.guide;
  while (STEPS[w.guide]?.done(w)) w.guide++;
  return w.guide !== from;
}
