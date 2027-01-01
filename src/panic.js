import { DT, NEUTRAL } from './config.js';
import { nearestCoast } from './map.js';
import { led } from './jarl.js';
import { alive, damage, gap, goTo, walk } from './sim.js';

// Tropa a até near tiles de uma construção ou árvore em chamas esquenta, no dobro da velocidade se está debaixo da árvore; depois de hold segundos, cada segundo ali tem chance de acendê-la.
// Longe do fogo ela esfria no dobro da velocidade. Em chamas por até lasts segundos, sofre dmg por segundo, corre speed vezes mais depressa e não obedece
export const PANIC = { near: 1.5, hold: 8, chance: 0.2, lasts: 6, dmg: 4, speed: 1.4 };

const UNDER = 0.75; // tiles do tronco em que a tropa está debaixo da copa

export const burning = (w) => [...[...w.towns, ...w.towers, ...w.camps].filter((t) => t.fire > 0), ...w.trees];

function calmDown(u) {
  u.blaze = u.heat = 0;
  u.flee = u.dash = null;
  // volta ao que fazia: o caminho guardado partia de outro lugar
  if (u.order) Object.assign(u.order, { field: null, best: undefined });
}

// recruta corre sem rumo e troca de direção a toda hora; calejado, veterano, jarl e quem está perto do seu jarl correm para a água mais próxima, que apaga o fogo
function run(w, u) {
  if ((u.rank || u.type === 'jarl' || led(w, u)) && !u.flee) { const c = nearestCoast(w.map, u.region, u.x, u.y); if (c) u.flee = { x: c.lx, y: c.ly }; }
  if (u.flee) {
    if (!goTo(w, u, u.flee, u.flee.x + 0.5, u.flee.y + 0.5)) return;
    w.events.push({ type: 'splash', x: u.x, y: u.y, owner: u.owner });
    return calmDown(u);
  }
  if (!u.dash || w.time > u.dash.until) {
    const a = w.rng() * Math.PI * 2;
    u.dash = { dx: Math.cos(a) * 3, dy: Math.sin(a) * 3, until: w.time + 0.4 + w.rng() * 0.7 };
  }
  walk(w, u, u.x + u.dash.dx, u.y + u.dash.dy);
}

// true enquanto a tropa está em pânico e não segue ordens
export function panic(w, u, fires) {
  if (u.type === 'ship') return false;
  const rain = w.weather.type === 'rain';
  if (u.blaze > 0) {
    const before = Math.ceil(u.blaze);
    u.blaze -= DT;
    if (Math.ceil(u.blaze) < before) damage(w, u, PANIC.dmg, { owner: u.arson, fire: true });
    if (!alive(u)) return true;
    if (rain || u.blaze <= 0) calmDown(u); else run(w, u);
    return true;
  }
  const near = rain ? [] : fires.filter((b) => gap(u, b) <= PANIC.near), under = near.find((b) => b.kind === 'tree' && gap(u, b) < UNDER), t = under ?? near[0];
  if (!t) { if (u.heat) u.heat = Math.max(0, u.heat - 2 * DT); return false; }
  u.heat = (u.heat ?? 0) + DT * (under ? 2 : 1);
  if (u.heat < PANIC.hold || w.rng() >= PANIC.chance * DT) return false;
  // quem se queima no fogo do próprio clã não conta como abate dele
  Object.assign(u, { blaze: PANIC.lasts, arson: t.arson === u.owner ? NEUTRAL : t.arson, target: null });
  w.events.push({ type: 'panic', x: u.x, y: u.y, unit: u });
  return true;
}
