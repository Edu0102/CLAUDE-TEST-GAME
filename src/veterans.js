import { DT, UNITS } from './config.js';
import { hash2 } from './map.js';
import { tr } from './lang.js';

// Experiência: abates promovem; treinar parado em cidade Militar leva só até Calejado
export const RANKS = [
  { name: tr('Recruta', 'Recruit'), plural: tr('recrutas', 'recruits'), kills: 0 },
  { name: tr('Calejado', 'Hardened'), plural: tr('calejados', 'hardened'), kills: 2 },
  { name: tr('Veterano', 'Veteran'), plural: tr('veteranos', 'veterans'), kills: 5 },
];
export const RANK_GAIN = 0.1; // de vida e de dano, por nível
export const DRILL = 180; // segundos de treino até Calejado
const DRILL_RANGE = 11, DRILL_CALM = 10;

export const prowess = (u) => 1 + RANK_GAIN * (u.rank ?? 0);

// Marcas de batalha e nome saem do id e do mapa: sorteados por tropa, sempre os mesmos e fora da partida salva
export const LOOKS = 27; // 3 chifres x 3 cortes x 3 enfeites de arma
export const lookOf = (w, u) => (u.rank ? Math.floor(hash2(u.id, w.seed, 61) * LOOKS) : 0);
const NAMES = ['Ulf', 'Bjorn', 'Ragnar', 'Sigurd', 'Leif', 'Erik', 'Ivar', 'Harald', 'Gunnar', 'Torsten', 'Halfdan', 'Orm', 'Knut', 'Egil', 'Hakon', 'Sven', 'Rolf', 'Asger', 'Kettil', 'Frode'];
const EPITHETS = tr(['Quebra-Escudos', 'Barba de Ferro', 'Olho de Corvo', 'Mão Pesada', 'Dente de Lobo', 'Pele de Urso', 'Racha-Elmos', 'Pé de Gelo', 'Sem-Medo', 'Cara Cortada', 'Punho de Pedra', 'Sangue-Frio', 'Fura-Ondas', 'Voz de Trovão', 'Sete Vidas', 'Osso Duro'], ['Shield-Breaker', 'Ironbeard', 'Raven-Eye', 'Heavy-Hand', 'Wolf-Tooth', 'Bearskin', 'Helm-Splitter', 'Ice-Foot', 'the Fearless', 'Scarface', 'Stone-Fist', 'Cold-Blood', 'Wave-Piercer', 'Thunder-Voice', 'Seven-Lives', 'Hard-Bone']);
const pick = (list, r) => list[Math.floor(r * list.length)];
export const nameOf = (w, u) => (u.rank === 2 || u.type === 'jarl' ? `${pick(NAMES, hash2(u.id, w.seed, 62))} ${pick(EPITHETS, hash2(u.id, w.seed, 63))}` : null);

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
  if (u.type === 'jarl') return;
  promote(w, u, RANKS.findLastIndex((r) => u.kills >= r.kills));
}

export const drills = (w, u) => u.type !== 'ship' && u.type !== 'jarl' && !u.rank && !u.order && w.time - u.hurt > DRILL_CALM
  && w.towns.some((t) => t.focus === 'mil' && t.owner === u.owner && t.region === u.region && Math.hypot(t.x - u.x, t.y - u.y) < DRILL_RANGE);

// uma vez por segundo basta
export function tickDrill(w) {
  if (Math.round(w.time / DT) % Math.round(1 / DT)) return;
  for (const u of w.units) if (drills(w, u) && ++u.drill >= DRILL) promote(w, u, 1);
}

// "2 veteranos · 1 calejado"
export const ranksOf = (units) => [2, 1].map((r) => [r, units.filter((u) => u.rank === r).length]).filter(([, n]) => n)
  .map(([r, n]) => `${n} ${n > 1 ? RANKS[r].plural : RANKS[r].name.toLowerCase()}`).join(' · ');
