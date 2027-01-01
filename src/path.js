import { W, H, FOREST } from './config.js';
import { idx, inside } from './map.js';

const N8 = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];
export const FAR = 65535;

// Campo de fluxo: custo de cada tile até o alvo. Um campo serve o grupo inteiro.
export function flowField(map, region, seeds) {
  const cost = new Uint16Array(W * H).fill(FAR);
  const buckets = [];
  const push = (n, c) => { cost[n] = c; (buckets[c] ??= []).push(n); };
  for (const [x, y] of seeds) if (inside(x, y) && map.walk[idx(x, y)] === map.root[region]) push(idx(x, y), 0);
  for (let c = 0; c < buckets.length; c++) {
    if (!buckets[c]) continue;
    for (const n of buckets[c]) {
      if (cost[n] !== c) continue;
      const x = n % W, y = (n / W) | 0;
      for (const [dx, dy, w] of N8) {
        const nx = x + dx, ny = y + dy;
        if (!canStep(map, region, x, y, dx, dy)) continue;
        const m = idx(nx, ny);
        const nc = c + (map.tiles[m] === FOREST ? w * 1.6 | 0 : w);
        if (nc < cost[m]) push(m, nc);
      }
    }
    buckets[c] = null;
  }
  return cost;
}

export function canStep(map, region, x, y, dx, dy) {
  const land = map.root[region], ok = (a, b) => inside(a, b) && map.walk[idx(a, b)] === land;
  return ok(x + dx, y + dy) && (!dx || !dy || (ok(x + dx, y) && ok(x, y + dy)));
}

// Próximo tile rumo ao alvo, ou null se já chegou ou não há caminho
export function nextStep(map, region, field, x, y) {
  let best = field[idx(x, y)], out = null;
  for (const [dx, dy] of N8) {
    if (!canStep(map, region, x, y, dx, dy)) continue;
    const c = field[idx(x + dx, y + dy)];
    if (c < best) { best = c; out = [x + dx, y + dy]; }
  }
  return out;
}

export function lineClear(map, region, x0, y0, x1, y1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 4) || 1;
  for (let i = 0; i <= n; i++) {
    const x = Math.floor(x0 + ((x1 - x0) * i) / n), y = Math.floor(y0 + ((y1 - y0) * i) / n);
    if (!inside(x, y) || map.walk[idx(x, y)] !== map.root[region]) return false;
  }
  return true;
}

// Tiles da região em torno de um ponto, do mais perto ao mais longe
export function spots(map, region, x, y, count) {
  const out = [];
  for (let r = 0; r < 14 && out.length < count; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (inside(x + dx, y + dy) && map.walk[idx(x + dx, y + dy)] === map.root[region]) out.push([x + dx, y + dy]);
    }
  }
  return out.slice(0, count);
}
