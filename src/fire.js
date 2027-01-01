import { DT, W, H, FOREST, NEUTRAL } from './config.js';
import { damage, siege, gap, maxHp, alive, goTo, finish, give, landAt } from './sim.js';
import { foe } from './diplomacy.js';
import { missing, pay } from './economy.js';
import { towersOf } from './towers.js';
import { tr } from './lang.js';

// Fogo de uma construção, em segundos que faltam para ele se apagar sozinho, até max.
// arrow: quanto cada flecha acende; crew: quanto cada tropa do dono apaga a mais por segundo, a até near tiles;
// rain: quanto a chuva apaga a mais; na ventania ele não se apaga sozinho e a cada spread segundos pega em outra construção da cidade
// tree: segundos que uma árvore arde, segundos até passar às vizinhas, segundos sem esconder depois de queimar, e o salto em tiles a favor do vento;
// ship: preço de cada flecha da Guarda Skadi, segundos de fogo que ela acende e dano por segundo em cada tropa a bordo
export const FIRE = { cost: { timber: 2 }, max: 20, arrow: 4, dmg: 10, near: 3, crew: 0.5, rain: 10, spread: 5, jump: 8, floor: 0.1, tree: { burn: 12, pass: 2, bare: 120, leap: 3 }, ship: { cost: { timber: 12 }, max: 12, burns: 4 } };

// Floresta: w.trees são as árvores em chamas; w.ash guarda, por tile, até quando a árvore dali não esconde nem atrasa ninguém
export function initWoods(w) {
  w.trees = [];
  w.ash = new Float32Array(W * H);
}
export const wooded = (w, i) => w.map.tiles[i] === FOREST && w.ash[i] <= w.time;

export function kindleTree(w, i, by) {
  if (w.weather.type === 'rain' || !wooded(w, i)) return;
  const { burn, bare } = FIRE.tree, t = { kind: 'tree', type: 'tree', owner: NEUTRAL, i, x: (i % W) + 0.5, y: Math.floor(i / W) + 0.5, fire: burn, arson: by };
  // um fogo só por mata: o aviso não se repete a cada árvore
  if (!w.trees.some((o) => Math.hypot(o.x - t.x, o.y - t.y) < 6)) w.events.push({ type: 'blaze', x: t.x, y: t.y, target: t });
  w.trees.push(t);
  w.ash[i] = w.time + burn + bare;
}

// a favor do vento, que sopra para a direita do mapa
const wide = (t) => (t.kind === 'tower' || t.kind === 'camp' ? 1 : 0);
const lee = (a, b) => b.x > a.x && b.x - a.x <= FIRE.tree.leap + wide(a) + wide(b) && Math.abs(b.y - a.y) <= 1.5;
function leap(w, from) {
  const x = Math.floor(from.x), y = Math.floor(from.y);
  for (let dy = -2; dy <= 2; dy++) for (let dx = 1; dx <= FIRE.tree.leap + 1; dx++) {
    if (x + dx < W && y + dy >= 0 && y + dy < H && lee(from, { x: x + dx + 0.5, y: y + dy + 0.5 })) kindleTree(w, (y + dy) * W + x + dx, from.arson);
  }
}

function tickWoods(w) {
  const { type } = w.weather, { burn, pass } = FIRE.tree;
  for (const t of w.trees.slice()) {
    const before = t.fire;
    t.fire = Math.max(0, t.fire - DT * (1 + (type === 'rain' ? FIRE.rain : 0)));
    if (type === 'rain' || !(before > burn - pass && t.fire <= burn - pass)) continue;
    // o mapa tem mar em toda a borda: as vizinhas de uma árvore sempre existem
    for (const i of [t.i - 1, t.i + 1, t.i - W, t.i + W]) kindleTree(w, i, t.arson);
    if (type !== 'wind') continue;
    leap(w, t);
    // torre ou acampamento de quem não está em guerra fica de fora: seria um ataque sem custo de honra
    for (const o of [...w.towers, ...w.camps]) if (o.hp > 0 && !o.fire && (o.owner === t.arson || foe(w, t.arson, o.owner)) && lee(t, o)) ignite(w, o, t.arson, FIRE.jump);
  }
  w.trees = w.trees.filter((t) => t.fire > 0);
}

// Manda os arqueiros com fogo ligado acenderem a árvore em x, y. Devolve null ou um aviso para o jogador
export function orderBurn(w, units, x, y, queue = false) {
  x = Math.floor(x); y = Math.floor(y);
  const region = landAt(w, x, y), bows = units.filter((u) => u.type === 'bow' && u.torch && u.region === region);
  if (!bows.length) return tr('Leve os arqueiros até a ilha da mata', 'Take your archers to the island where the forest is');
  if (w.weather.type === 'rain') return tr('A chuva não deixa a mata pegar fogo', 'The forest will not catch fire in the rain');
  if (missing(w, bows[0].owner, FIRE.cost).length) return tr('Falta madeira para a flecha incendiária', 'Not enough timber for the fire arrow');
  for (const u of bows) give(u, { type: 'burn', tree: { kind: 'tree', type: 'tree', owner: NEUTRAL, i: y * W + x, x: x + 0.5, y: y + 0.5 } }, queue);
  return null;
}

// arqueiro a caminho da árvore: atira quando alcança, e uma flecha no ar basta para o grupo; false: nada a atirar agora
export function burnTree(w, u, o, range) {
  const { tree } = o;
  if (!wooded(w, tree.i) || w.weather.type === 'rain' || !u.torch) return finish(u), false;
  if (gap(u, tree) > range) { if (goTo(w, u, o, tree.x, tree.y)) finish(u); return false; }
  if (u.cd > 0 || w.arrows.some((a) => a.target.i === tree.i && a.target.kind === 'tree')) return false;
  if (missing(w, u.owner, FIRE.cost).length) return finish(u), false;
  pay(w, u.owner, FIRE.cost);
  return true;
}

// Paga a madeira e devolve true se a flecha sai em chamas. Construção já bem acesa não gasta mais,
// contando as flechas que ainda estão no ar
export function kindle(w, u, t) {
  if (u.type !== 'bow' || !u.torch || w.weather.type === 'rain' || missing(w, u.owner, FIRE.cost).length) return false;
  const coming = w.arrows.filter((a) => a.lit && a.target === t).length;
  if (t.fire + (coming + 1) * FIRE.arrow > FIRE.max) return false;
  pay(w, u.owner, FIRE.cost);
  return true;
}

// quem pode ligar as flechas incendiárias
export const torches = (u) => u.type === 'bow' || u.type === 'skadi';
// por que a Guarda Skadi não pode atirar em um drakkar agora; null: pode
export const noFlame = (w, u) => (!u.torch ? tr('Ligue o Fogo: a Guarda Skadi só acerta barcos com flecha incendiária', 'Turn Fire on: the Skadi Guard only hits ships with fire arrows')
  : w.weather.type === 'rain' ? tr('A chuva não deixa a flecha incendiária acesa', 'The rain puts out fire arrows')
    : missing(w, u.owner, FIRE.ship.cost).length ? tr(`Falta madeira: cada flecha incendiária em um barco custa ${FIRE.ship.cost.timber}`, `Not enough timber: each fire arrow at a ship costs ${FIRE.ship.cost.timber}`) : null);
// drakkar em chamas ou com a flecha que vai acendê-lo no ar: outra seria madeira jogada fora
export const alight = (w, s) => s.fire > 0 || w.arrows.some((a) => a.lit && a.target === s);

export function ignite(w, t, by, n = t.type === 'ship' ? FIRE.ship.max : FIRE.arrow) {
  if (w.weather.type === 'rain') return;
  if (!t.fire) {
    w.events.push({ type: 'blaze', x: t.x, y: t.y, target: t });
    t.litAt = w.time;
  }
  t.arson = by;
  t.fire = Math.min(FIRE.max, t.fire + n);
}

// no mar o vento não muda nada, e quem apaga é quem está a bordo, que se queima
function tickShips(w) {
  for (const s of w.units.filter((u) => u.type === 'ship' && u.fire > 0 && alive(u))) {
    // cada segundo conta de quando acendeu: com muita gente a bordo o fogo dura só dois
    if (Math.round((w.time - s.litAt) / DT) % (1 / DT) === 0) {
      const from = { owner: s.arson, fire: true };
      for (const u of s.cargo) {
        Object.assign(u, { x: s.x, y: s.y }); // a bordo a posição é a do embarque
        damage(w, u, FIRE.ship.burns, from);
      }
      s.cargo = s.cargo.filter((u) => u.hp > 0);
      damage(w, s, FIRE.dmg, from);
    }
    s.fire = Math.max(0, s.fire - DT * (1 + s.cargo.length * FIRE.crew + (w.weather.type === 'rain' ? FIRE.rain : 0)));
    if (s.fire < DT / 2) s.fire = 0; // sobra de arredondamento daria um segundo a mais de dano
  }
}

export function tickFire(w) {
  tickWoods(w);
  tickShips(w);
  const wind = w.weather.type === 'wind', rain = w.weather.type === 'rain', turn = Math.round(w.time / DT);
  for (const t of [...w.towns, ...w.towers, ...w.camps].filter((b) => b.fire > 0)) {
    // quem está lutando ou em pânico não apaga
    const crew = w.units.filter((u) => u.owner === t.owner && u.type !== 'ship' && !u.target && !(u.blaze > 0) && alive(u) && gap(u, t) <= FIRE.near).length;
    t.fire = Math.max(0, t.fire - DT * ((wind ? 0 : 1) + crew * FIRE.crew + (rain ? FIRE.rain : 0)));
    t.lastHit = w.time; // em chamas não conserta nem cresce
    if (!t.fire) continue;
    if (wind && turn % (FIRE.spread / DT) === 0) {
      const town = t.town ?? t, next = [town, ...towersOf(w, town)].find((b) => b.hp > 0 && !b.fire);
      if (next) ignite(w, next, t.arson, FIRE.jump);
      if (t.kind !== 'town') leap(w, t);
    }
    // o fogo derruba torre e acampamento, mas não toma cidade: isso é das tropas
    if (turn % (1 / DT) === 0 && (t.kind !== 'town' || t.hp - FIRE.dmg * siege(w) > maxHp(t) * FIRE.floor)) damage(w, t, FIRE.dmg, { owner: t.arson, fire: true });
  }
}
