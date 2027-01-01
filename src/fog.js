import { W, H, UNITS, spaceOf } from './config.js';
import { visible } from './stealth.js';
import { statsOf } from './towers.js';
import { HALL } from './hall.js';
import { CAMP } from './camp.js';

// Alcance de visão em tiles
export const SIGHT = { town: 13, ship: 11, unit: 9 };

// O que um clã enxerga. state: 0 nunca visto, 1 já visto, 2 à vista.
// saved: o que save() devolveu, ao retomar uma partida
export function createFog(w, o = 0, saved = null) {
  const state = saved?.state ?? new Uint8Array(W * H);
  const memory = saved?.memory ?? new Map(); // cidade -> como estava quando foi vista
  const at = (x, y) => state[(y | 0) * W + (x | 0)] ?? 0;
  const sees = (x, y) => at(x, y) === 2;

  function stamp(x, y, r) {
    x |= 0; y |= 0;
    for (let dy = -r; dy <= r; dy++) {
      if (y + dy < 0 || y + dy >= H) continue;
      const half = Math.floor(Math.sqrt(r * r - dy * dy));
      state.fill(2, (y + dy) * W + Math.max(0, x - half), (y + dy) * W + Math.min(W - 1, x + half) + 1);
    }
  }
  // basta ver um pedaço da cidade, não só o centro
  const spots = (t) => [-2, 0, 2].some((dy) => [-2, 0, 2].some((dx) => sees(t.x + dx, t.y + dy)));
  const guards = (t) => spaceOf(w.units.filter((u) => u.owner === t.owner && u.type !== 'ship' && visible(o, u) && Math.hypot(u.x - t.x, u.y - t.y) < 12));
  const remember = () => {
    for (const t of w.towns) if (spots(t)) memory.set(t, { ...t, real: t, guards: guards(t), seenAt: w.time });
    for (const t of [...w.towers, ...w.camps]) if (spots(t)) memory.set(t, { ...t, real: t });
    // o acampamento que sumiu só é esquecido quando alguém volta ao lugar e não o encontra
    for (const t of memory.keys()) if (t.kind === 'camp' && t.hp <= 0 && spots(t)) memory.delete(t);
  };

  function update() {
    // lembra antes de perder a vista: uma cidade que caiu fica guardada com o novo dono
    remember();
    for (let i = 0; i < state.length; i++) if (state[i] === 2) state[i] = 1;
    for (const t of w.towns) if (t.owner === o || t.hall) stamp(t.x, t.y, t.owner === o ? SIGHT.town : HALL.sight);
    for (const t of w.towers) if (t.owner === o && t.level) stamp(t.x, t.y, statsOf(t).sight);
    for (const c of w.camps) if (c.owner === o) stamp(c.x, c.y, CAMP.sight);
    for (const e of w.eyes) if (e.o === o) stamp(e.x, e.y, e.radius);
    for (const u of w.units) if (u.owner === o && u.hp > 0) stamp(u.x, u.y, u.type === 'ship' ? SIGHT.ship : UNITS[u.type].sight ?? SIGHT.unit);
    remember();
  }
  if (!saved) update();

  return {
    state, sees, update,
    save: () => ({ state, memory }),
    known: (x, y) => at(x, y) > 0,
    // a cidade ou torre como o clã a conhece, ou null se nunca a viu
    look: (t) => (t.owner === o || spots(t) ? t : memory.get(t) ?? null),
    // acampamentos à vista e os lembrados, que podem já ter caído
    camps: () => [...w.camps.filter((c) => c.owner === o || spots(c)), ...[...memory].filter(([c]) => c.kind === 'camp' && c.owner !== o && !spots(c)).map(([, seen]) => seen)],
    shows: (u) => u.owner === o || (sees(u.x, u.y) && visible(o, u)),
  };
}
