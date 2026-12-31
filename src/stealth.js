import { W, H, FOREST, ROCK } from './config.js';

export const SPOT = 2.5; // a esta distância, em tiles, uma tropa escondida é vista
const REVEAL = 4; // segundos à vista depois de atacar

// Esconderijos: floresta e os dois tiles logo atrás (ao norte) de um pico, que a pedra cobre na tela.
// 1: só árvores, que a ventania abre; 2: pedra, que esconde sempre
function coverOf({ tiles }) {
  const cover = new Uint8Array(W * H);
  for (let i = 0; i < cover.length; i++) cover[i] = tiles[i] !== ROCK && (tiles[i + W] === ROCK || tiles[i + 2 * W] === ROCK) ? 2 : tiles[i] === FOREST ? 1 : 0;
  return cover;
}

export function initStealth(w) {
  w.cover = coverOf(w.map);
  tickStealth(w);
}

// árvore em chamas ou queimada não esconde
const coverAt = (w, i) => (w.cover[i] === 1 && w.ash[i] > w.time ? 0 : w.cover[i]);

// u.hidden: está escondida; u.spotted: um bit por clã (o + 1) com tropa perto o bastante para ver
export function tickStealth(w) {
  const open = w.weather.type === 'wind' ? 1 : 0;
  for (const u of w.units) {
    u.spotted = 0;
    u.hidden = u.region > 0 && !(u.blaze > 0) && w.time - u.struck > REVEAL && coverAt(w, (u.y | 0) * W + (u.x | 0)) > open;
    if (!u.hidden) continue;
    for (const e of w.eyes) if (Math.hypot(e.x - u.x, e.y - u.y) <= e.radius) u.spotted |= 1 << (e.o + 1);
    for (const e of w.units) if (e.owner !== u.owner && Math.hypot(e.x - u.x, e.y - u.y) <= SPOT) u.spotted |= 1 << (e.owner + 1);
  }
}

// o clã `o` enxerga `e`? Só tropas se escondem; cidades e cidadãos estão sempre à mostra
export const visible = (o, e) => !e.hidden || e.owner === o || (e.spotted & (1 << (o + 1))) !== 0;
