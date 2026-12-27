import { W, H } from './config.js';

// Alcance de visão em tiles
export const SIGHT = { town: 13, ship: 11, unit: 9 };

// O que o jogador (clã 0) enxerga. state: 0 nunca visto, 1 já visto, 2 à vista.
export function createFog(w) {
  const state = new Uint8Array(W * H);
  const memory = new Map(); // cidade -> como estava quando foi vista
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
  const remember = () => { for (const t of w.towns) if (sees(t.x, t.y)) memory.set(t, { ...t, real: t }); };

  function update() {
    // lembra antes de perder a vista: uma cidade que caiu fica guardada com o novo dono
    remember();
    for (let i = 0; i < state.length; i++) if (state[i] === 2) state[i] = 1;
    for (const t of w.towns) if (t.owner === 0) stamp(t.x, t.y, SIGHT.town);
    for (const u of w.units) if (u.owner === 0 && u.hp > 0) stamp(u.x, u.y, u.type === 'ship' ? SIGHT.ship : SIGHT.unit);
    remember();
  }
  update();

  return {
    state, sees, update,
    known: (x, y) => at(x, y) > 0,
    // a cidade como o jogador a conhece, ou null se nunca a viu
    look: (t) => (t.owner === 0 || sees(t.x, t.y) ? t : memory.get(t) ?? null),
    shows: (u) => u.owner === 0 || sees(u.x, u.y),
  };
}
