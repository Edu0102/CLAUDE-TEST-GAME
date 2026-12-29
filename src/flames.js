// Doom fire: o calor nasce nos pés das labaredas, sobe pixel a pixel, esfria ao acaso e o vento o empurra.
// Só desenho: as regras do fogo ficam em fire.js
export const HOT = 36;
const RATE = 24; // passos por segundo
const SIDE = 9, LEAN = 0.85; // folga dos lados; quanto cada pixel de subida anda com a ventania

// feet: pés [x, y] em relação ao centro da construção, do primeiro a pegar fogo ao último
export function makeFlames(feet, big = true) {
  const R = big ? 6 : 4, tall = big ? 25 : 14, rise = tall + 12;
  const xs = feet.map((p) => p[0]), ys = feet.map((p) => p[1]);
  const ax = SIDE + R - Math.min(...xs), ay = rise - Math.min(...ys);
  const w = ax + Math.max(...xs) + R + SIDE + Math.ceil(rise * LEAN), h = ay + Math.max(...ys) + 1;
  return { feet, R, tall, ax, ay, w, h, heat: new Float32Array(w * h), due: 0, live: false };
}

// força de cada pé, de 0 a 1: part é quanto a construção arde, e um pé novo começa baixo
export const strength = (f, i, part) => { const s = part * f.feet.length - i; return s > 0 ? 0.55 + 0.45 * Math.min(1, s) : 0; };

function step(f, part, wind, wet, rnd) {
  const { heat, w, h, R } = f, cool = (2 * HOT * (1 + wet * 0.6)) / f.tall;
  const lean = Array.from({ length: h }, () => rnd() < wind * LEAN); // a linha inteira anda junto
  let live = false;
  // de cima para baixo: a linha de baixo ainda guarda o passo anterior
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0;
    if (y < h - 1) {
      const below = (y + 1) * w, from = x - (lean[y] ? 1 : 0), side = from + (rnd() < 0.5 ? 1 : -1);
      // a média com um vizinho sorteado deixa a chama em línguas, sem chuvisco
      if (from > 0 && from < w - 1) v = (heat[below + from] * 2 + heat[below + side]) / 3;
      if (v > 0) v = Math.max(0, v - rnd() * cool);
    }
    heat[y * w + x] = v;
    if (v > 0) live = true;
  }
  f.feet.forEach(([x, y], i) => {
    const s = strength(f, i, part);
    if (!s) return;
    live = true;
    for (let d = -R; d <= R; d++) { // base arredondada, mais fria nas pontas
      const at = (f.ay + y - Math.round((d / R) ** 2 * 2)) * w + f.ax + x + d;
      heat[at] = Math.max(heat[at], HOT * s * (1 - 0.45 * (d / R) ** 2) * (0.8 + 0.2 * rnd()));
    }
  });
  f.live = live;
}

// avança dt segundos; devolve true se o desenho mudou
export function burn(f, dt, part, wind = 0, wet = 0, rnd = Math.random) {
  f.due = Math.min(4, f.due + dt * RATE); // não corre atrás do tempo que passou fora da tela
  const turns = Math.floor(f.due);
  f.due -= turns;
  for (let i = 0; i < turns; i++) step(f, part, wind, wet, rnd);
  return turns > 0;
}

// labareda parada, para quem pede menos movimento
export function still(f, part, rnd = Math.random) {
  f.heat.fill(0);
  for (let i = 0; i < f.h; i++) step(f, part, 0, 0, rnd);
}
