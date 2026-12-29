import { DT, UNITS } from './config.js';

// Experiência: abates promovem; treinar parado em cidade Militar leva só até Guerreiro
export const RANKS = [
  { name: 'Recruta', plural: 'recrutas', kills: 0 },
  { name: 'Guerreiro', plural: 'guerreiros', kills: 2 },
  { name: 'Veterano', plural: 'veteranos', kills: 6 },
];
export const RANK_GAIN = 0.1; // de vida e de dano, por nível
export const DRILL = 180; // segundos de treino até Guerreiro
const DRILL_RANGE = 11, DRILL_CALM = 10;

export const prowess = (u) => 1 + RANK_GAIN * (u.rank ?? 0);

function promote(w, u, rank) {
  if (rank <= u.rank) return;
  const gain = UNITS[u.type].hp * RANK_GAIN * (rank - u.rank);
  u.maxHp += gain;
  u.hp += gain;
  u.rank = rank;
  w.events.push({ type: 'rank', x: u.x, y: u.y, unit: u });
}

// o golpe final conta para quem o deu, mesmo que a flecha chegue depois da morte do arqueiro
export function credit(w, u) {
  if (!u || u.kind !== 'unit' || u.type === 'ship' || u.hp <= 0) return;
  u.kills++;
  promote(w, u, RANKS.findLastIndex((r) => u.kills >= r.kills));
}

export const drills = (w, u) => u.type !== 'ship' && !u.rank && !u.order && w.time - u.hurt > DRILL_CALM
  && w.towns.some((t) => t.focus === 'mil' && t.owner === u.owner && t.region === u.region && Math.hypot(t.x - u.x, t.y - u.y) < DRILL_RANGE);

// uma vez por segundo basta
export function tickDrill(w) {
  if (Math.round(w.time / DT) % Math.round(1 / DT)) return;
  for (const u of w.units) if (drills(w, u) && ++u.drill >= DRILL) promote(w, u, 1);
}

// "2 veteranos · 1 guerreiro"
export const ranksOf = (units) => [2, 1].map((r) => [r, units.filter((u) => u.rank === r).length]).filter(([, n]) => n)
  .map(([r, n]) => `${n} ${n > 1 ? RANKS[r].plural : RANKS[r].name.toLowerCase()}`).join(' · ');
