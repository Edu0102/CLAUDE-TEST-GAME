import { spots } from './path.js';
import { idx, inside } from './map.js';

const GAP = 0.9; // distância entre tropas, em tiles; menos que isso elas se empurram

const span = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const lengthOf = (path) => path.reduce((s, p, i) => s + (i ? span(path[i - 1], p) : 0), 0);

// ponto a `d` tiles do começo do traço e a direção ali
function along(path, d) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], l = span(a, b);
    if (d <= l || i === path.length - 1) { const k = l ? Math.min(1, d / l) : 0; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, tx: (b[0] - a[0]) / (l || 1), ty: (b[1] - a[1]) / (l || 1) }; }
    d -= l;
  }
}

// Lugares das tropas ao longo do traço, por fileira. O que não cabe na primeira forma outras atrás,
// do lado de onde as tropas vêm. Lugar em pedra ou água vai para o chão livre mais perto
export function lineup(map, region, units, path) {
  const n = units.length, len = lengthOf(path);
  const per = Math.min(n, Math.floor(len / GAP) + 1), step = per > 1 ? len / (per - 1) : 0;
  const mid = along(path, len / 2);
  const cx = units.reduce((s, u) => s + u.x, 0) / n, cy = units.reduce((s, u) => s + u.y, 0) / n;
  const side = -mid.ty * (cx - mid.x) + mid.tx * (cy - mid.y) < 0 ? -1 : 1;
  const ranks = [], taken = new Set();
  for (let left = n, r = 0; left > 0; left -= per, r++) {
    const m = Math.min(per, left);
    ranks.push(Array.from({ length: m }, (_, i) => {
      const p = along(path, len / 2 + (i - (m - 1) / 2) * step), off = r * GAP * side;
      let x = p.x - p.ty * off, y = p.y + p.tx * off;
      if (!inside(x | 0, y | 0) || map.walk[idx(x | 0, y | 0)] !== map.root[region]) {
        const free = spots(map, region, x | 0, y | 0, n + 1).find(([a, b]) => !taken.has(idx(a, b)));
        if (!free) return { x: cx, y: cy };
        [x, y] = [free[0] + 0.5, free[1] + 0.5];
      }
      taken.add(idx(x | 0, y | 0));
      return { x, y };
    }));
  }
  return ranks;
}
