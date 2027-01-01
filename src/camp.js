import { DT, SAND, GRASS, NEUTRAL, spaceOf } from './config.js';
import { idx, inside, deposits } from './map.js';
import { afoot, alive, gap, orderMove, orderStop, freeShips, updateBonus } from './sim.js';
import { foe } from './diplomacy.js';
import { missing, pay } from './economy.js';
import { tr } from './lang.js';

// Acampamento de guerra: um por clã, em ilha sem cidade do clã. Cura quem está a até reach tiles e fica com o recurso da ilhota.
// crew: espaços de tropas que o erguem, a até near tiles; time: segundos de obra com elas paradas ao lado; heal: fração da vida por segundo;
// away e free: tiles de distância de cidade ou torre de outro clã e de aldeia livre
export const CAMP = { cost: { silver: 80, timber: 20 }, time: 12, hp: 200, crew: 4, near: 3, heal: 0.02, reach: 8, away: 12, free: 8, sight: 10 };
const FRAIL = 0.1; // vida no começo da obra
const REPAIR_DELAY = 8;
const MUSTER = { space: 12, wait: 15 }; // recrutas partem para o acampamento quando somam tantos espaços ou depois de tantos segundos

export const campOf = (w, o) => w.camps.find((c) => c.owner === o);
// ilha sem cidade nenhuma: o recurso é de quem acampa
export const islet = (w, region) => !!w.map.isles[region] && !w.towns.some((t) => t.region === region);
// riqueza das ilhotas do clã em um recurso
export const held = (w, o, kind) => {
  const c = campOf(w, o);
  return !c || c.work || !islet(w, c.region) ? 0 : deposits(w.map.isles[c.region]).reduce((s, d) => s + (d.kind === kind ? d.rich : 0), 0);
};

const ashore = (units) => units.filter((u) => u.type !== 'ship' && u.region > 0);
// Por que o clã não pode acampar na ilha, ou null
export function closed(w, o, region) {
  const lords = new Set(w.towns.filter((t) => t.region === region && t.owner !== NEUTRAL).map((t) => t.owner));
  if (lords.has(o)) return tr('Nesta ilha você já tem cidade', 'You already have a town on this island');
  if (lords.size && ![...lords].some((c) => foe(w, o, c))) return tr('Só dá para acampar na ilha de um clã em guerra com você', 'You can only camp on the island of a clan at war with you');
  return islet(w, region) && w.camps.some((c) => c.region === region && c.owner !== o) ? tr('Derrube antes o acampamento que já está aqui', 'First destroy the camp that is already here') : null;
}

// Canto do lugar 2x2 mais perto de x, y, ou null. Aceita relva e areia, longe de quem atira.
// O desenho passa do 2x2: o lugar com o pé na água só serve se não houver outro
export function campSpot(w, o, region, x, y, far = 10) {
  const { tiles, region: land } = w.map;
  const shots = [...w.towns, ...w.towers.filter((t) => t.hp > 0)].filter((t) => t.owner !== o && Math.abs(t.x - x) < far + CAMP.away + 2);
  const dry = (a, b) => [-1, 0, 1, 2].every((i) => [0, 1, 2].every((j) => inside(a + i, b + j) && tiles[idx(a + i, b + j)] >= SAND));
  let best = null, bd = far, wet = null, wd = far;
  for (let b = Math.floor(y - far); b <= y + far; b++) for (let a = Math.floor(x - far); a <= x + far; a++) {
    const d = Math.hypot(a + 1 - x, b + 1 - y);
    if (d >= bd && d >= wd || ![0, 1].every((i) => [0, 1].every((j) => { const n = idx(a + i, b + j); return inside(a + i, b + j) && land[n] === region && (tiles[n] === GRASS || tiles[n] === SAND); }))) continue;
    if (shots.some((t) => Math.hypot(t.x - a - 1, t.y - b - 1) < (t.owner === NEUTRAL ? CAMP.free : CAMP.away))) continue;
    if (!dry(a, b)) { if (d < wd) { wet = [a, b]; wd = d; } } else if (d < bd) { best = [a, b]; bd = d; }
  }
  return best ?? wet;
}

// Onde as tropas escolhidas acampariam: { men, at }, ou { no } com o motivo
export function campPlan(w, units) {
  const men = [...Map.groupBy(ashore(units), (u) => u.region).values()].sort((a, b) => spaceOf(b) - spaceOf(a))[0];
  if (!men) return { no: tr('Selecione tropas que estejam em terra', 'Select troops that are on land') };
  const [{ owner, region }] = men, no = closed(w, owner, region);
  if (no) return { no };
  if (spaceOf(men) < CAMP.crew) return { no: tr(`Leve tropas que somem ${CAMP.crew} espaços`, `Bring troops worth ${CAMP.crew} spaces`) };
  if (missing(w, owner, CAMP.cost).length) return { no: tr(`Faltam recursos: ${CAMP.cost.silver} de prata e ${CAMP.cost.timber} de madeira`, `Not enough resources: ${CAMP.cost.silver} silver and ${CAMP.cost.timber} timber`) };
  const mean = (k) => men.reduce((s, u) => s + u[k], 0) / men.length;
  const at = campSpot(w, owner, region, mean('x'), mean('y'));
  return at ? { men, at } : { no: tr('Perto demais de uma cidade ou torre: afaste as tropas', 'Too close to a town or tower: move the troops away') };
}

// Começa a obra. Devolve null ou um aviso para o jogador
export function pitch(w, units) {
  const { no, men, at: [x, y] = [] } = campPlan(w, units);
  if (no) return no;
  const [{ owner, region }] = men, old = campOf(w, owner);
  if (old) strikeCamp(w, old);
  pay(w, owner, CAMP.cost);
  const camp = { id: w.nextId++, kind: 'camp', type: 'camp', owner, region, tx: x, ty: y, x: x + 1, y: y + 1, hp: CAMP.hp * FRAIL, maxHp: CAMP.hp, work: CAMP.time, hurt: -9, lastHit: -99, fire: 0 };
  w.camps.push(camp);
  orderStop(men);
  // quem está longe chega perto, e quem está em cima sai da frente da tenda
  orderMove(w, men.filter((u) => gap(u, camp) > CAMP.near - 1 || gap(u, camp) < 0.5), camp.x, camp.y + 1.5);
  return null;
}

// some sem ruído: desmontado para erguer outro, ou o clã caiu
function strikeCamp(w, c) {
  c.hp = 0;
  w.camps = w.camps.filter((o) => o !== c);
  for (const t of w.towns) if (t.owner === c.owner && t.rally?.camp) t.rally = null;
  updateBonus(w);
}
export function fellCamp(w, c, by) {
  strikeCamp(w, c);
  w.events.push({ type: 'camp', now: 'fell', x: c.x, y: c.y, camp: c, by });
}

const meet = (c) => ({ x: c.x, y: c.y + 1.5, camp: true });
// só uma cidade manda os recrutas para o acampamento
export const gatherFrom = (t, c) => { t.rally = meet(c); };
// As cidades passam a mandar os recrutas para o acampamento, ou deixam de mandar. Devolve se agora mandam
export const gathers = (w, o) => w.towns.some((t) => t.owner === o && t.rally?.camp);
export function gather(w, o) {
  const c = campOf(w, o), on = !gathers(w, o);
  for (const t of w.towns) if (t.owner === o) t.rally = on ? meet(c) : t.rally?.camp ? null : t.rally;
  return on;
}
// recruta que vai ao acampamento em outra ilha espera companhia, senão cada um levaria um drakkar inteiro
export const musters = (w, t, u) => u.type !== 'ship' && t.rally.camp && campOf(w, t.owner)?.region !== t.region;
function shuttle(w, c) {
  const all = w.units.filter((u) => u.owner === c.owner && u.muster);
  for (const u of all) if (u.order && !u.order.yard) u.muster = 0; // recebeu outra ordem
  for (const men of Map.groupBy(all.filter((u) => u.muster && !u.order), (u) => u.region).values()) {
    if (spaceOf(men) < MUSTER.space && !men.some((u) => w.time - u.muster > MUSTER.wait)) continue;
    if (freeShips(w, c.owner).length || afoot(w, men[0], c.region, c.x, c.y)) orderMove(w, men, c.x, c.y + 1);
  }
}

export function tickCamps(w) {
  const second = Math.round(w.time / DT) % (1 / DT) === 0;
  for (const c of w.camps.slice()) {
    if (!w.clans[c.owner].alive) { strikeCamp(w, c); continue; }
    if (second) shuttle(w, c);
    if (c.work) {
      const crew = w.units.filter((u) => u.owner === c.owner && u.type !== 'ship' && !u.moving && !u.target && !(u.blaze > 0) && alive(u) && gap(u, c) <= CAMP.near);
      if (spaceOf(crew) < CAMP.crew) continue;
      c.work = Math.max(0, c.work - DT);
      c.hp = Math.min(CAMP.hp, c.hp + (CAMP.hp * (1 - FRAIL) * DT) / CAMP.time);
      if (c.work) continue;
      updateBonus(w);
      w.events.push({ type: 'camp', now: 'up', x: c.x, y: c.y, camp: c });
    } else if (w.time - c.lastHit > REPAIR_DELAY) c.hp = Math.min(CAMP.hp, c.hp + CAMP.hp * 0.01 * DT);
  }
}
