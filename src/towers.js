import { DT } from './config.js';
import { missing, pay } from './economy.js';

// Torre arqueira: cada cidade tem dois lugares fixos no mapa. range e sight em tiles, time em segundos de obra
export const TOWERS = [
  { cost: { silver: 160, timber: 40 }, time: 20, hp: 400, dmg: 10, range: 9, sight: 14 },
  { cost: { silver: 240, timber: 80 }, time: 30, hp: 650, dmg: 14, range: 9.5, sight: 16 },
  { cost: { silver: 360, timber: 120 }, time: 40, hp: 950, dmg: 18, range: 10, sight: 18 },
];
const FRAIL = 0.1; // vida da torre no começo da obra

// level 0: só a base (hp 0) ou a primeira obra (hp > 0); work: segundos que faltam na obra
export function initTowers(w) {
  w.towers = w.towns.flatMap((town) => town.pads.map(([x, y]) => ({
    id: w.nextId++, kind: 'tower', type: 'tower', town, get owner() { return this.town.owner; }, region: town.region,
    tx: x, ty: y, x: x + 1, y: y + 1, level: 0, hp: 0, work: 0, cd: 0, hurt: -9, lastHit: -99,
  })));
}

export const towersOf = (w, town) => w.towers.filter((t) => t.town === town);
export const towerHp = (t) => TOWERS[Math.max(0, t.level - 1)].hp;
export const nextTower = (t) => TOWERS[t.level] ?? null;

// Constrói na base ou melhora a torre. Devolve null ou um aviso para o jogador
export function build(w, t) {
  const next = nextTower(t);
  if (!next) return 'Torre já no nível máximo';
  if (t.work) return 'Esta torre já está em obra';
  if (towersOf(w, t.town).some((o) => o.work)) return `${t.town.name} já tem uma torre em obra`;
  if (missing(w, t.owner, next.cost).length) return 'Recursos insuficientes';
  pay(w, t.owner, next.cost);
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

export function raze(w, t, by) {
  Object.assign(t, { level: 0, hp: 0, work: 0 });
  w.events.push({ type: 'razed', x: t.x, y: t.y, tower: t, by });
}

// quem toma a cidade fica com as torres um nível abaixo; as de nível 1 e as obras caem
export function inherit(w, town, by) {
  for (const t of towersOf(w, town)) {
    if (t.hp <= 0) continue;
    if (t.level < 2) { raze(w, t, by); continue; }
    t.level--;
    t.work = 0;
    t.hp = towerHp(t) * 0.45;
  }
}
