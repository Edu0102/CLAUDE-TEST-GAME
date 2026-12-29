import { DT } from './config.js';
import { damage, siege, gap, maxHp, alive } from './sim.js';
import { missing, pay } from './economy.js';
import { towersOf } from './towers.js';

// Fogo de uma construção, em segundos que faltam para ele se apagar sozinho, até max.
// arrow: quanto cada flecha acende; crew: quanto cada tropa do dono apaga a mais por segundo, a até near tiles;
// rain: quanto a chuva apaga a mais; na ventania ele não se apaga sozinho e a cada spread segundos pega em outra construção da cidade
export const FIRE = { cost: { timber: 2 }, max: 20, arrow: 4, dmg: 10, near: 3, crew: 0.5, rain: 10, spread: 5, jump: 8, floor: 0.1 };

// Paga a madeira e devolve true se a flecha sai em chamas. Construção já bem acesa não gasta mais,
// contando as flechas que ainda estão no ar
export function kindle(w, u, t) {
  if (!u.torch || w.weather.type === 'rain' || missing(w, u.owner, FIRE.cost).length) return false;
  const coming = w.arrows.filter((a) => a.lit && a.target === t).length;
  if (t.fire + (coming + 1) * FIRE.arrow > FIRE.max) return false;
  pay(w, u.owner, FIRE.cost);
  return true;
}

export function ignite(w, t, by, n = FIRE.arrow) {
  if (w.weather.type === 'rain') return;
  if (!t.fire) w.events.push({ type: 'blaze', x: t.x, y: t.y, target: t });
  t.arson = by;
  t.fire = Math.min(FIRE.max, t.fire + n);
}

export function tickFire(w) {
  const wind = w.weather.type === 'wind', rain = w.weather.type === 'rain', turn = Math.round(w.time / DT);
  for (const t of [...w.towns, ...w.towers].filter((b) => b.fire > 0)) {
    // quem está lutando ou em pânico não apaga
    const crew = w.units.filter((u) => u.owner === t.owner && u.type !== 'ship' && !u.target && !(u.blaze > 0) && alive(u) && gap(u, t) <= FIRE.near).length;
    t.fire = Math.max(0, t.fire - DT * ((wind ? 0 : 1) + crew * FIRE.crew + (rain ? FIRE.rain : 0)));
    t.lastHit = w.time; // em chamas não conserta nem cresce
    if (!t.fire) continue;
    if (wind && turn % (FIRE.spread / DT) === 0) {
      const town = t.town ?? t, next = [town, ...towersOf(w, town)].find((b) => b.hp > 0 && !b.fire);
      if (next) ignite(w, next, t.arson, FIRE.jump);
    }
    // o fogo derruba torre, mas não toma cidade: isso é das tropas
    if (turn % (1 / DT) === 0 && (t.kind === 'tower' || t.hp - FIRE.dmg * siege(w) > maxHp(t) * FIRE.floor)) damage(w, t, FIRE.dmg, { owner: t.arson, fire: true });
  }
}
