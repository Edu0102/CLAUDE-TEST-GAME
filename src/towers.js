import { DT } from './config.js';
import { missing, pay } from './economy.js';
import { tr } from './lang.js';

// Torre arqueira: cada cidade tem dois lugares fixos no mapa. range e sight em tiles, time em segundos de obra
export const TOWERS = [
  { cost: { silver: 160, timber: 40 }, time: 20, hp: 400, dmg: 10, range: 9, sight: 14 },
  { cost: { silver: 240, timber: 80 }, time: 30, hp: 650, dmg: 14, range: 9.5, sight: 16 },
  { cost: { silver: 360, timber: 120 }, time: 40, hp: 950, dmg: 18, range: 10, sight: 18 },
];
// O altar ocupa um lugar de torre, tem um nível só e não atira. Um por clã
export const ALTAR = { cost: { silver: 150 }, time: 20, hp: 500, dmg: 0, range: 0, sight: 10 };
const FRAIL = 0.1; // vida da torre no começo da obra

// level 0: só a base (hp 0) ou a primeira obra (hp > 0); work: segundos que faltam na obra
// a torre é sempre de quem tem a cidade
export const ofTown = (t) => Object.defineProperty(t, 'owner', { get() { return this.town.owner; }, enumerable: true, configurable: true });
export function initTowers(w) {
  w.towers = w.towns.flatMap((town) => town.pads.map(([x, y]) => ofTown({
    id: w.nextId++, kind: 'tower', type: 'tower', town, region: town.region,
    tx: x, ty: y, x: x + 1, y: y + 1, altar: false, level: 0, hp: 0, work: 0, cd: 0, hurt: -9, lastHit: -99, fire: 0,
  })));
}

export const towersOf = (w, town) => w.towers.filter((t) => t.town === town);
const tiers = (t) => (t.altar ? [ALTAR] : TOWERS);
export const statsOf = (t) => tiers(t)[t.level - 1] ?? null;
export const towerHp = (t) => tiers(t)[Math.max(0, t.level - 1)].hp;
export const nextTower = (t) => tiers(t)[t.level] ?? null;

// Constrói na base, torre ou altar, ou melhora a torre. Devolve null ou um aviso para o jogador
export function build(w, t, altar = t.altar) {
  if (altar && !t.altar) {
    if (t.hp > 0) return tr('Este lugar já está ocupado', 'This spot is already taken');
    if (w.towers.some((o) => o.altar && o.owner === t.owner && o.hp > 0)) return tr('Seu clã já tem um altar', 'Your clan already has an altar');
  }
  const next = altar && !t.altar ? ALTAR : nextTower(t);
  if (!next) return tr('Torre já no nível máximo', 'Tower already at maximum level');
  if (t.work) return tr('Esta torre já está em obra', 'This tower is already being built');
  if (towersOf(w, t.town).some((o) => o.work)) return tr(`${t.town.name} já tem uma obra dessas em andamento`, `${t.town.name} is already building one of these`);
  if (missing(w, t.owner, next.cost).length) return tr('Recursos insuficientes', 'Not enough resources');
  pay(w, t.owner, next.cost);
  t.altar = altar;
  t.work = next.time;
  if (!t.level) t.hp = next.hp * FRAIL;
  return null;
}

export function tickWorks(w, t) {
  if (!t.work) return;
  const next = nextTower(t);
  t.work = Math.max(0, t.work - DT);
  if (!t.level) t.hp = Math.min(next.hp, t.hp + (next.hp * (1 - FRAIL) * DT) / next.time);
  if (t.work > 0) return;
  if (t.level) t.hp += next.hp - towerHp(t);
  t.level++;
  w.events.push({ type: 'tower', x: t.x, y: t.y, tower: t });
}

export function raze(w, t, by, loser = t.owner) {
  const { altar } = t;
  if (altar && w.clans[loser]) w.clans[loser].faith /= 2;
  Object.assign(t, { altar: false, level: 0, hp: 0, work: 0, fire: 0 });
  w.events.push({ type: 'razed', x: t.x, y: t.y, tower: t, altar, by });
}

// quem toma a cidade fica com as torres um nível abaixo; as de nível 1, as obras e o altar caem
export function inherit(w, town, by, from) {
  for (const t of towersOf(w, town)) {
    if (t.hp <= 0) continue;
    if (t.level < 2) { raze(w, t, by, from); continue; }
    t.level--;
    t.work = t.fire = 0;
    t.hp = towerHp(t) * 0.45;
  }
}
