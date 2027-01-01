// O jarl: um por clã, sem custo e fora do limite de tropas. Sua força é a de quem está por perto
import { UNITS, AGGRO } from './config.js';
import { joined } from './map.js';
import { spots } from './path.js';
import { gap, nearestEnemy, orderStop, spawn, strike, townsOf, walk } from './sim.js';

// range: tiles que a liderança alcança; dmg: dano a mais das tropas sob ela; heir: segundos até o herdeiro
export const JARL = { range: 6, dmg: 0.25, heir: 120 };
// watch: distância do inimigo em que ele toma posição; near: até onde vai o bando em volta dele; back: tiles atrás do centro do bando
const POST = { watch: 8, near: 10, back: 1.5 };

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// as tropas a bordo vêm junto
const troopsOf = (w, o) => w.units.flatMap((u) => (u.owner === o ? [u, ...(u.cargo ?? [])] : [])).filter((u) => u.hp > 0);
export const jarlOf = (w, o) => troopsOf(w, o).find((u) => u.type === 'jarl');
export const led = (w, u) => u.led > w.time;
export const heirIn = (w, o) => Math.max(0, Math.ceil((w.clans[o].heirAt ?? 0) - w.time));

export function fallen(w, u) {
  if (u.type !== 'jarl') return;
  w.clans[u.owner].heirAt = w.time + JARL.heir;
  w.events.push({ type: 'jarl', now: 'dead', x: u.x, y: u.y, unit: u });
}

// herda o veterano com mais abates; sem nenhum, chega outro na cidade mais forte
function crown(w, o) {
  let u = troopsOf(w, o).filter((v) => v.rank === 2).sort((a, b) => b.kills - a.kills)[0];
  if (u) {
    const { hp } = UNITS.jarl;
    if (UNITS[u.type].range > 2) orderStop([u]); // a ordem podia ser de arqueiro
    Object.assign(u, { type: 'jarl', rank: 0, hp: hp * (u.hp / u.maxHp), maxHp: hp, torch: false });
  } else {
    const t = townsOf(w, o).sort((a, b) => b.level - a.level || b.hp - a.hp)[0], [[x, y]] = spots(w.map, t.region, t.tx, t.ty + 3, 1);
    u = spawn(w, 'jarl', o, x + 0.5, y + 0.5);
  }
  w.clans[o].heirAt = 0;
  w.events.push({ type: 'jarl', now: 'heir', x: u.x, y: u.y, unit: u });
}

// partida salva antes de existir jarl: cada clã recebe o seu
export const enthrone = (w) => w.clans.forEach((c, o) => { if (c.alive && !c.heirAt && !jarlOf(w, o)) crown(w, o); });

export function tickJarls(w) {
  w.clans.forEach((c, o) => { if (c.alive && c.heirAt && w.time >= c.heirAt) crown(w, o); });
  for (const j of w.units) {
    if (j.type !== 'jarl') continue;
    for (const u of w.units) if (u !== j && u.owner === j.owner && u.type !== 'ship' && dist(u, j) <= JARL.range) u.led = w.time + 0.3; // renovado a cada 0,2 s
  }
}

// Em combate ele fica atrás do bando. false: a ordem é só dele, ou não há bando ou inimigo por perto, e ele age como qualquer tropa
export function holdBack(w, u) {
  const o = u.order;
  if (u.region <= 0 || (o && !['later', 'attack'].includes(o.type) && !o.attack)) return false;
  const band = w.units.filter((v) => v !== u && v.owner === u.owner && v.type !== 'ship' && joined(w.map, v.region, u.region) && dist(v, u) < POST.near);
  if (band.length < 2 || (o?.type === 'attack' && !band.some((v) => v.order?.target === o.target))) return false;
  // sem ordem, só outras tropas o tiram do lugar
  const e = nearestEnemy(w, u, o ? POST.watch : AGGRO, (t) => o || t.kind === 'unit');
  if (!e) return false;
  if (u.cd <= 0 && gap(u, e) <= UNITS.jarl.range) strike(w, u, e);
  const mid = { x: band.reduce((s, v) => s + v.x, 0) / band.length, y: band.reduce((s, v) => s + v.y, 0) / band.length }, d = dist(e, mid) || 1;
  const to = { x: mid.x - ((e.x - mid.x) / d) * POST.back, y: mid.y - ((e.y - mid.y) / d) * POST.back };
  if (dist(to, u) > 0.6) walk(w, u, to.x, to.y);
  return true;
}
