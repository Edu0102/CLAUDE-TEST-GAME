import { CLANS, W, H, UNITS, POP_MAX, NEUTRAL, LEVELS, FOCUS, MODES, spaceOf, fitting } from './config.js';
import { siege, townsOf, popCap, popUsed, recruit, setFocus, orderMove, orderAttack, orderStop, alive, costOf, gap, seats, lengthen, maxHp, afoot, give, unloadOrder } from './sim.js';
import { foe, others, wars, pacts, allyOf, leader, relation, declareWar, propose, willing, sealed, truced, geld, DISHONOR } from './diplomacy.js';
import { visible } from './stealth.js';
import { manage, missing, refuses, priceToBuy, buy, have, locked } from './economy.js';
import { topHall, hallOf, menace, raiseHall } from './hall.js';
import { seekDuel } from './holmgang.js';
import { ICE, stuck } from './ice.js';
import { iced, idx, joined } from './map.js';
import { build, nextTower, towersOf, ALTAR } from './towers.js';
import { FIRE, wooded, orderBurn } from './fire.js';
import { orderRaid, flee, standing, housesOf, PLUNDER } from './plunder.js';
import { CAMP, campOf, campPlan, campSpot, closed, islet, pitch } from './camp.js';
import { RITES, FAITH, altarOf, barred, cast, offerFood } from './rituals.js';

// ecoUntil: nível até o qual a cidade fica em economia
// warAt: quando começa a pensar em guerra; wars: quantas aguenta ao mesmo tempo
// ready: tropas mínimas para sair; rival/neutral: quanto cada tipo de alvo atrai (menor = mais)
const STYLES = {
  agressivo: { focus: 'mil', ecoUntil: 2, ready: 9, warAt: 270, wars: 2, home: 2, rival: 0, neutral: 14 },
  expansionista: { focus: 'eco', ecoUntil: 1, ready: 9, warAt: 330, wars: 1, home: 2, rival: 30, neutral: 0 },
  // o foco Defesa rende pouca prata; sob ataque a cidade já muda para ele sozinha
  defensivo: { focus: 'eco', ecoUntil: 1, ready: 8, warAt: 420, wars: 1, home: 2, rival: 22, neutral: 6 },
};
const WEARY = 0.35; // fração de vida em que uma tropa experiente recua
const GUARDED = 0.6; // e a do jarl, que vale pelo bando inteiro
const HALL_ARMY = 25; // espaços de tropas para começar a juntar prata para o Grande Salão
const TIDE = 60; // segundos entre um ataque conjunto ao Grande Salão e o próximo
const HALL_PULL = 200; // o Grande Salão inimigo vem antes de qualquer outro alvo
const GRACE = 360; // segundos sem desembarcar na ilha natal dos outros
// quem recrutar contra cada tropa: o triângulo sai da tabela; contra as de pesquisa, quem se saiu melhor em tools/duelo.mjs
export const COUNTER = { dane: 'bow', shield: 'spear', skadi: 'axe' };
for (const [k, u] of Object.entries(UNITS)) if (u.beats) COUNTER[u.beats] = k;
const GELD_REST = 90; // segundos entre propostas de Danegeld do mesmo clã
const EMBERS = 30; // madeira a partir da qual os arqueiros e a Guarda Skadi usam flechas incendiárias
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function think(w, me) {
  const st = STYLES[w.clans[me].style];
  const towns = townsOf(w, me);
  const mine = w.units.filter((u) => u.owner === me);
  const troops = mine.filter((u) => u.type !== 'ship'), grunts = troops.filter((u) => u.type !== 'jarl');
  const fog = w.fog?.[me];
  const foes = w.units.filter((u) => foe(w, me, u.owner) && visible(me, u) && (!fog || fog.shows(u)));
  if (!sealed(w) && w.rng() < 0.2) politics(w, me, st);


  const raids = towns.map((t) => [t, foes.filter((f) => f.owner !== NEUTRAL && dist(f, t) < 11)]).filter(([, f]) => f.length);
  // com exército para defendê-lo, junta prata para o Grande Salão; se outro clã já tem um, a prata vai para derrubá-lo
  const seat = !topHall(w) && spaceOf(troops) >= HALL_ARMY && towns.filter((t) => t.level === 3 && !raids.some(([r]) => r === t)).sort((a, b) => b.hp - a.hp)[0];
  if (seat) raiseHall(w, seat);
  const hoard = seat && !seat.hall;
  // com o bando a caminho de uma ilhota, a prata e a madeira do acampamento ficam guardadas
  const packing = w.time < (w.clans[me].tentAt ?? 0) && !campOf(w, me);
  if (!hoard && !packing && !fortify(w, me, towns)) manage(w, me, w.clans[me].style);
  for (const t of towns) {
    const want = raids.some(([r]) => r === t) ? 'def' : t.level < st.ecoUntil ? 'eco' : st.focus;
    if (t.focus !== want) setFocus(t, want);
  }
  // o fogo para a contagem do Grande Salão: quem não está lutando o apaga mesmo sob ataque
  const hearth = towns.find((t) => t.hall && t.fire > 0);
  const crew = hearth ? douse(w, hearth, grunts.filter((u) => !u.target && !(u.blaze > 0) && (!u.order || u.order.defend || u.order.guard || u.order.douse))) : [];
  for (const [t, f] of raids) {
    const guard = troops.filter((u) => u.region === t.region && (!u.order || dist(u, t) < 16) && u.order?.type !== 'board' && u.order?.type !== 'raid' && u.order?.type !== 'burn' && !u.order?.defend && !u.order?.rest && !crew.includes(u));
    if (!guard.length) continue;
    orderMove(w, guard, f[0].x, f[0].y, { attack: true });
    for (const u of guard) if (u.order) u.order.defend = true;
  }

  // jarl ferido ou tropa experiente muito ferida volta para se curar, se há cidade ou acampamento do clã na ilha
  const camp = campOf(w, me), beds = camp && !camp.work ? [...towns, camp] : towns;
  for (const u of troops) {
    if ((!u.rank && u.type !== 'jarl') || u.hp > u.maxHp * (u.type === 'jarl' ? GUARDED : WEARY) || u.order?.rest || u.order?.type === 'board' || u.order?.type === 'raid') continue;
    const home = beds.filter((t) => t.region === u.region && !raids.some(([r]) => r === t)).sort((a, b) => dist(a, u) - dist(b, u))[0];
    if (!home || dist(home, u) < (home === camp ? CAMP.reach - 1 : 9)) continue;
    orderMove(w, [u], home.x, home.y + 3);
    if (u.order) u.order.rest = true;
  }

  const lit = have(w, me, 'timber') >= EMBERS;
  for (const u of troops) if (u.type === 'bow' || u.type === 'skadi') u.torch = lit;
  // sem inimigos por perto, até quatro tropas paradas vão apagar o fogo
  for (const t of [...towns, ...w.towers.filter((o) => o.owner === me)]) {
    if (t.fire && t !== hearth && !raids.some(([r]) => r === (t.town ?? t))) douse(w, t, grunts.filter((u) => !u.order));
  }
  smokeOut(w, me, troops, foes, fog);
  burnShips(w, me, troops, foes);

  icecraft(w, me, towns, mine, troops, foes);
  seafare(w, me, st, towns, mine, foes, fog);
  keepHall(w, me, troops);
  const held = encamp(w, me, st, towns, troops, foes, raids);
  const plan = chooseTarget(w, me, st, towns, troops.filter((u) => !held.has(u)), foes, raids);
  const ships = mine.filter((u) => u.type === 'ship' && !u.scout && !u.loot);
  const eyeing = fog && explore(w, me, fog, towns, grunts, ships);
  lengthen(w, ships.filter((s) => !s.order));
  // os maiores levam primeiro; o que não couber neles pede navios novos, de casco curto
  let load = plan?.sea ? Math.min(spaceOf(plan.group), 40) : 0, wantShips = 0;
  for (const s of ships.toSorted((a, b) => b.hull - a.hull)) if (load > 0) { load -= seats(s); wantShips++; }
  wantShips += Math.max(0, Math.ceil(load / UNITS.ship.cap));
  const building = towns.flatMap((t) => t.queue).filter((q) => q.type === 'ship').length;
  const saving = ships.length + building < wantShips;
  if (saving) {
    const port = towns.filter((t) => t.region === plan.region)[0] ?? towns[0];
    recruit(w, port, 'ship');
  }
  const buying = packing || w.time < (w.clans[me].saving ?? 0);
  if ((!hoard && ((!saving && !eyeing && !buying) || w.clans[me].silver > UNITS.ship.cost * 2)) || raids.length) enlist(w, me, towns, foes);

  worship(w, me, towns, troops, foes, raids, plan);

  if (!plan || plan.wait) return;
  if (plan.sea) {
    const free = ships.filter((s) => !s.order && !s.cargo.length);
    if (free.length < wantShips) return;
    plan.group = fitting(plan.group, free.reduce((s, v) => s + seats(v), 0));
  }
  if (plan.target.owner !== plan.owner) {
    // mudou de dono sem o clã saber: vai até lá e descobre
    orderMove(w, plan.group, plan.target.x, plan.target.y + 3, { attack: true });
    return;
  }
  orderAttack(w, plan.group, plan.target);
  if (plan.target.kind === 'town') w.events.push({ type: 'warn', clan: me, town: plan.target });
}

// Manda até quatro das tropas livres mais próximas para junto da construção em chamas e as devolve
function douse(w, t, free) {
  const crew = free.filter((u) => u.region === t.region && dist(u, t) < 20).sort((a, b) => dist(a, t) - dist(b, t)).slice(0, 4);
  const busy = crew.filter((u) => !u.order?.douse), far = busy.filter((u) => gap(u, t) > FIRE.near);
  orderStop(busy.filter((u) => u.order && !far.includes(u)));
  orderMove(w, far, t.x, t.y + 2);
  for (const u of far) if (u.order) u.order.douse = true;
  return crew;
}

// Emboscada: segundos em que o clã se lembra dela, até onde os arqueiros vão, a que distância a mata precisa estar das tropas do clã
// e até onde, do último lugar em que foi visto, um inimigo que sumiu pode ter entrado na mata
const LAIR = { lasts: 20, reach: 12, clear: 3, step: 4 };

// Acende a mata de onde feriram o clã, ou onde um inimigo à vista sumiu. Só usa o que o clã viu, nunca a posição de quem se esconde
function smokeOut(w, me, troops, foes, fog) {
  const clan = w.clans[me], tile = (p) => Math.floor(p.y) * W + Math.floor(p.x), men = foes.filter((f) => f.type !== 'ship' && f.owner !== NEUTRAL);
  const nearest = ({ x, y }) => {
    let best = null;
    for (let dy = -LAIR.step; dy <= LAIR.step; dy++) for (let dx = -LAIR.step; dx <= LAIR.step; dx++) {
      const p = { x: Math.floor(x) + dx + 0.5, y: Math.floor(y) + dy + 0.5 }, d = dist(p, { x, y });
      if (d <= LAIR.step && !(d >= best?.d) && wooded(w, tile(p)) && (!fog || fog.sees(p.x, p.y))) best = { ...p, d };
    }
    return best;
  };
  const bites = men.filter((f) => wooded(w, tile(f)) && w.time - f.struck < 4 && troops.some((u) => u.hitBy === f.owner && w.time - u.hurt < 4 && dist(u, f) < UNITS[f.type].range + 2));
  const gone = (clan.seen ?? []).filter(({ u, x, y }) => alive(u) && foe(w, me, u.owner) && !men.includes(u) && (!fog || fog.sees(x, y))).map(nearest).filter(Boolean);
  clan.seen = men.map((u) => ({ u, x: u.x, y: u.y }));
  clan.lairs = [...(clan.lairs ?? []), ...[...bites, ...gone].map(({ x, y }) => ({ x, y, until: w.time + LAIR.lasts }))].filter((l) => l.until > w.time && wooded(w, tile(l)));
  if (troops.some((u) => u.order?.type === 'burn')) return;
  for (const l of clan.lairs) {
    if (w.trees.some((t) => dist(t, l) < 6) || troops.some((u) => dist(u, l) <= LAIR.clear)) continue;
    const bows = troops.filter((u) => u.type === 'bow' && u.torch && u.region === w.map.region[tile(l)] && dist(u, l) < LAIR.reach && !u.order?.rest && !['board', 'raid', 'later'].includes(u.order?.type))
      .sort((a, b) => dist(a, l) - dist(b, l)).slice(0, 3), before = bows.map((u) => u.order);
    if (!bows.length || orderBurn(w, bows, Math.floor(l.x), Math.floor(l.y))) continue;
    bows.forEach((u, i) => { if (before[i]) u.queue = [before[i]]; }); // depois da mata, voltam ao que faziam
    return;
  }
}

// A Guarda Skadi mira os drakkars que ainda não ardem: primeiro o que leva prata, à vista no convés, depois o mais próximo
function burnShips(w, me, troops, foes) {
  const ships = foes.filter((f) => f.type === 'ship' && !(f.fire > 0));
  for (const u of troops) {
    const hunting = u.order?.type === 'attack' && u.order.target.type === 'ship';
    if (u.type !== 'skadi' || (u.order && !hunting && !u.order.defend && !u.order.guard)) continue;
    const [prey] = w.weather.type === 'rain' || !u.torch ? [] : ships.filter((s) => gap(u, s) <= UNITS.skadi.range).sort((a, b) => !!b.loot - !!a.loot || gap(u, a) - gap(u, b));
    if (prey) { if (u.order?.target !== prey) orderAttack(w, [u], prey); } else if (hunting) orderStop([u]);
  }
}

// O dono manda para junto do Grande Salão quem está parado; o aliado, metade
function keepHall(w, me, troops) {
  const pal = allyOf(w, me), t = hallOf(w, me) ?? (pal === undefined ? undefined : hallOf(w, pal));
  if (!t) return;
  const near = (u) => u.region === t.region && dist(u, t) < 14;
  const idle = troops.filter((u) => !u.order && !u.scout && !near(u));
  const want = t.owner === me ? idle.length : Math.floor(troops.length / 2) - troops.filter((u) => near(u) || u.order?.guard).length;
  const pack = idle.slice(0, Math.max(0, want));
  if (!pack.length) return;
  orderMove(w, pack, t.x, t.y + 4, { attack: true });
  for (const u of pack) if (u.order) u.order.guard = true;
}

// O gelo: quebra a placa com inimigos, tira os drakkars do canal, solta os presos e ataca os presos dos outros.
// reach: até onde um drakkar ou as tropas vão por isso; prey: espaços de tropas que valem uma placa
const FLOES = { reach: 26, help: 16, prey: 4 };
function icecraft(w, me, towns, mine, troops, foes) {
  const { ice, map } = w, tile = (u) => idx(u.x | 0, u.y | 0), ships = mine.filter((u) => u.type === 'ship'), { wx, wy } = towns[0].dock;
  if (ice.now !== 'coming' && ice.now !== 'shut') return;
  // canal que vai congelar, ou buraco que vai fechar: quem está parado sai
  const risky = new Set(ice.now === 'coming' ? ice.tiles : ice.holes.flatMap((h) => h.tiles));
  orderMove(w, ships.filter((s) => !s.order && !stuck(s) && risky.has(tile(s))), wx, wy);
  if (ice.now !== 'shut') return;
  for (const s of ships.filter(stuck)) {
    if (s.cargo.length && !s.order) give(s, unloadOrder(w, towns[0].region, s.x, s.y, null));
    const near = troops.filter((u) => joined(map, u.region, s.region) && dist(u, s) < FLOES.help && !u.target && (!u.order || u.order.dig || u.order.defend)).sort((a, b) => dist(a, s) - dist(b, s)).slice(0, ICE.crew);
    for (const u of near) {
      const at = { type: 'move', attack: true, dig: true, x: s.x, y: s.y, fx: s.x | 0, fy: s.y | 0 };
      if (gap(u, s) > 1 && !u.order?.dig) give(u, at);
    }
  }
  for (const s of foes.filter(stuck)) orderAttack(w, troops.filter((u) => !u.order && u.type !== 'skadi' && joined(map, u.region, s.region) && dist(u, s) < FLOES.help), s);
  const plate = (u) => idx((u.x | 0) & ~1, (u.y | 0) & ~1), onIce = w.units.filter((u) => u.type !== 'ship' && iced(map, tile(u)));
  const spared = new Set(onIce.filter((u) => !foe(w, me, u.owner)).map(plate));
  const prey = [...Map.groupBy(foes.filter((u) => onIce.includes(u)), plate)].filter(([p, men]) => !spared.has(p) && spaceOf(men) >= FLOES.prey).map(([, men]) => men[0]);
  for (const s of ships) {
    if (stuck(s) || s.cargo.length || s.loot || s.order?.gentle || (s.order && s.order.type !== 'ram')) continue;
    const goal = s.hp > s.maxHp / 2 && prey.filter((u) => dist(u, s) < FLOES.reach).sort((a, b) => dist(a, s) - dist(b, s))[0];
    if (goal) give(s, { type: 'ram', x: (goal.x | 0) + 0.5, y: (goal.y | 0) + 0.5, next: s.order?.next });
    else if (s.order) orderMove(w, [s], wx, wy);
  }
}

const HUNT = 45; // até onde, em tiles, um drakkar sai atrás de um ladrão ou de um baú
const RAID = { rest: 110, crew: 6, silver: 150 }; // segundos entre pilhagens, bando mínimo e prata que atrai

// O mar: caça navios com prata roubada, recolhe baús, recua de pilhagens perdidas e começa outras
function seafare(w, me, st, towns, mine, foes, fog) {
  const clan = w.clans[me], ships = mine.filter((u) => u.type === 'ship');
  const idle = () => ships.filter((s) => !s.order && !s.cargo.length && !s.loot);
  for (const s of ships) {
    if (s.loot && !s.order) flee(w, s);
    // a presa guardou a prata: insistir seria morrer no porto dela
    if (s.order?.hunt && !s.order.target.loot) orderMove(w, [s], towns[0].dock.wx, towns[0].dock.wy);
    if (s.order?.type !== 'haven') continue;
    const { crew, size, town } = s.order, left = crew.filter((u) => u.hp > 0).length;
    const guard = foes.filter((f) => f.owner !== NEUTRAL && f.region === town.region && dist(f, town) < 12).length;
    if (left * 2 <= size || guard > left) flee(w, s);
  }
  for (const f of foes) {
    if (f.type !== 'ship' || !f.loot || !towns.some((t) => dist(t, f) < HUNT)) continue;
    const after = ships.filter((s) => s.order?.hunt && s.order.target === f).length;
    const pack = idle().filter((s) => dist(s, f) < HUNT).sort((a, b) => dist(a, f) - dist(b, f)).slice(0, 3 - after);
    orderAttack(w, pack, f);
    for (const s of pack) s.order.hunt = true;
  }
  for (const c of w.chests) {
    if (fog && !fog.sees(c.x, c.y)) continue;
    const s = idle().filter((v) => dist(v, c) < HUNT).sort((a, b) => dist(a, c) - dist(b, c))[0];
    if (s) orderMove(w, [s], c.x, c.y);
  }

  if (w.time < (clan.raidAt ?? 0) || w.time < GRACE * MODES[w.mode].rush || ships.some((s) => s.order?.type === 'haven' || s.order?.raid || s.order?.then?.raid)) return;
  const prey = known(w, me).filter((t) => t.owner !== NEUTRAL && foe(w, me, t.owner) && w.clans[t.owner].silver >= RAID.silver).map((t) => t.real ?? t).filter((t) => foe(w, me, t.owner) && standing(t).length > 1);
  if (!prey.length) return;
  const homes = new Set(towns.filter((t) => !foes.some((f) => f.owner !== NEUTRAL && dist(f, t) < 11)).map((t) => t.region));
  const [band] = [...Map.groupBy(mine.filter((u) => u.type !== 'ship' && u.type !== 'jarl' && !u.order && !u.scout && homes.has(u.region)), (u) => u.region).values()]
    .map((all) => all.toSorted((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(st.home)).filter((g) => g.length >= RAID.crew).sort((a, b) => b.length - a.length);
  if (!band) return;
  const guards = (t) => foes.filter((f) => f.owner === t.owner && f.region === t.region && dist(f, t) < 12).length;
  const worth = (t) => standing(t).length * Math.min(PLUNDER.bag, (w.clans[t.owner].silver * PLUNDER.share) / housesOf(t)) - dist(t, band[0]) / 2 - guards(t) * 12;
  const [town] = prey.filter((t) => guards(t) < 6).sort((a, b) => worth(b) - worth(a));
  if (!town || worth(town) < 20) return;
  if (!idle().length) { if (!towns.some((t) => t.queue.some((q) => q.type === 'ship'))) recruit(w, towns.find((t) => t.region === band[0].region), 'ship'); return; }
  // os mais inteiros vão; o resto fica
  if (!orderRaid(w, fitting(band.toReversed(), Math.min(...idle().map(seats))), town)) clan.raidAt = w.time + RAID.rest * (0.7 + w.rng() * 0.6);
}

// Torres: a partir de `at` segundos o clã junta recursos até ter `n`; além disso, só com o que sobra
const FORTS = { agressivo: { at: 420, n: 1 }, expansionista: { at: 300, n: 2 }, defensivo: { at: 420, n: 1 } };
// Devolve true quando está guardando recursos para a próxima torre.
function fortify(w, me, towns) {
  const clan = w.clans[me], { at, n: want } = FORTS[clan.style];
  const keen = w.time > at && w.towers.filter((t) => t.owner === me && t.hp > 0 && !t.altar).length < want;
  const next = towns.flatMap((t) => { const own = towersOf(w, t); return own.some((o) => o.work) ? [] : own; }).filter(nextTower)
    .sort((a, b) => a.level - b.level || b.town.level - a.town.level)[0];
  if (!next) return false;
  const { cost } = nextTower(next);
  if (!missing(w, me, keen ? cost : { silver: cost.silver + 120, timber: cost.timber + 30 }).length) { build(w, next); return false; }
  if (!keen || next.level) return false;
  const lack = cost.timber - have(w, me, 'timber');
  if (lack <= 0) { clan.saving = w.time + 3; return true; }
  if (w.time < (clan.woodAt ?? 0)) return true;
  clan.woodAt = w.time + 20;
  const n = Math.min(20, Math.ceil(lack / 10) * 10), price = (o) => priceToBuy(w, o, me, 'timber', n, 'silver');
  const seller = others(w, me).filter((o) => w.clans[o].style && !refuses(w, me, o) && !refuses(w, o, me) && have(w, o, 'timber') >= n).sort((a, b) => price(a) - price(b))[0];
  if (seller !== undefined && clan.silver > price(seller) + 40) buy(w, me, seller, 'timber', n, 'silver');
  // sem madeira própria nem à venda, as pesquisas não esperam
  return seller !== undefined;
}

// Ergue o altar, troca comida que sobra por Fé e lança rituais onde o clã está lutando
const ALTAR_AT = 180;
function worship(w, me, towns, troops, foes, raids, plan) {
  const clan = w.clans[me], altar = altarOf(w, me);
  if (!altar) {
    if (w.time < ALTAR_AT || raids.length) return;
    const free = towns.filter((t) => !towersOf(w, t).some((o) => o.work)).flatMap((t) => towersOf(w, t)).find((o) => o.hp <= 0);
    if (free && !missing(w, me, ALTAR.cost).length) build(w, free, true);
    else if (free && popUsed(w, me) >= popCap(w, me) * 0.75) clan.saving = w.time + 3;
    return;
  }
  // a pesquisa vem antes: só oferece a comida que passa do que ela usa
  if (have(w, me, 'fertile') >= 60 && clan.faith < FAITH.max - FAITH.offer) offerFood(w, me);
  if (w.time < clan.riteAt) return;
  const near = (list, c, r) => list.filter((u) => dist(u, c) <= r);
  const own = CLANS[me].id;
  // o Corvo voa para a cidade atacada com o bando parado mais numeroso que está longe dela
  if (own === 'corvo' && raids.length && !barred(w, me, own)) {
    const [town] = raids.toSorted((a, b) => b[1].length - a[1].length)[0];
    const idle = troops.filter((u) => !u.order && dist(u, town) > 20), pals = (u) => near(idle, u, RITES.corvo.radius).length;
    const lead = idle.toSorted((a, b) => pals(b) - pals(a))[0];
    if (lead && pals(lead) >= 5) { cast(w, me, own, lead.x, lead.y, town); return; }
  }
  // quem ataca as cidades da Serpente respira veneno; ela guarda a Fé para isso
  if (own === 'serpente' && raids.length) {
    const crowd = (f) => near(foes, f, RITES.serpente.radius).length;
    const [f] = raids.flatMap(([, list]) => list).filter((u) => u.type !== 'ship').sort((a, b) => crowd(b) - crowd(a));
    if (f && crowd(f) >= 3 && !barred(w, me, own)) cast(w, me, own, f.x, f.y);
    return;
  }
  const { radius } = RITES.tyr;
  // o centro da briga: a tropa com mais companheiros em volta e inimigos à vista
  let best = null;
  for (const u of troops) {
    if (near(foes, u, UNITS.bow.range + 1).length < 3) continue;
    const pals = near(troops, u, radius);
    if (pals.length >= 5 && !(best?.pals.length >= pals.length)) best = { u, pals };
  }
  if (best) {
    const hurt = best.pals.reduce((s, u) => s + Math.min(RITES.freyr.heal, u.maxHp - u.hp), 0);
    if (hurt > best.pals.length * 12 && !barred(w, me, 'freyr')) { cast(w, me, 'freyr', best.u.x, best.u.y); return; }
    // Lobo e Urso alternam a Fúria com o ritual do clã
    const id = clan.lastRite === 'tyr' && (own === 'lobo' || own === 'urso') ? own : 'tyr';
    if (!barred(w, me, id)) { cast(w, me, id, best.u.x, best.u.y); clan.lastRite = id; return; }
  }
  // cercado por arqueiros, chama o vento
  const raid = raids.find(([, f]) => f.length >= 6 && f.filter((u) => u.type === 'bow').length * 2 >= f.length);
  if (raid && w.weather.type === 'clear' && !barred(w, me, 'thor')) { cast(w, me, 'thor', 0, 0, 'wind'); return; }
  // com névoa e Fé sobrando, espia o alvo antes de atacar
  if (w.fog && plan && !plan.wait && clan.faith >= 90 && !w.fog[me].sees(plan.target.x, plan.target.y)) cast(w, me, 'odin', plan.target.x, plan.target.y);
}

// Decide guerra, paz e pactos a cada ~10 s, com as mesmas regras do jogador
function politics(w, me, st) {
  const clan = w.clans[me];
  const fog = w.fog?.[me];
  const met = (o) => known(w, me).filter((t) => t.owner === o).length;
  // com névoa, a força do outro é estimada pelas cidades e tropas que o clã conhece
  const power = (o) => fog && o !== me ? met(o) * 4 + Math.max(met(o) * 6, spaceOf(w.units.filter((u) => u.owner === o && fog.shows(u)))) : spaceOf(w.units.filter((u) => u.owner === o)) + townsOf(w, o).length * 4;
  const mine = power(me), at = wars(w, me);
  const { rush } = MODES[w.mode];
  const human = (c) => !w.clans[c].style;
  // com um clã disparado na frente, os outros param de brigar entre si e se voltam contra ele
  const top = leader(w), threat = top !== undefined && top !== me && allyOf(w, me) !== top;
  const rival = menace(w, me); // dono do Grande Salão a derrubar
  clan.ambush = null;
  const waiting = (c) => w.offers.some((f) => f.from === me && f.to === c);
  // Danegeld, no máximo um a cada GELD_REST: devolve true se a proposta saiu
  const deal = (c, kind) => {
    if (w.doom || w.time < (clan.geldAt ?? 0) || waiting(c) || propose(w, me, c, human(c), kind)) return false;
    clan.geldAt = w.time + GELD_REST;
    return true;
  };

  for (const c of at) {
    const r = relation(w, me, c);
    if (r.state === 'war' && (rival === undefined || (c !== rival && allyOf(w, c) !== rival)) && (rival !== undefined || w.time - r.since > 90) && (rival !== undefined || mine < power(c) * 0.8 || at.length > 1 || (threat && c !== top)) && (!w.doom || willing(w, me, c, 'peace') > 0)) {
      // perdendo e sem paz de graça, compra uma trégua
      const losing = rival === undefined && mine < power(c) * 0.8 && (human(c) || willing(w, c, me, 'peace') <= 0);
      if (!waiting(c) && !(losing && deal(c, 'geld'))) propose(w, me, c, human(c));
      break;
    }
  }
  // cobra de quem está perdendo; quem está quase caído ele prefere conquistar
  const debtor = rival === undefined ? at.find((c) => {
    const r = relation(w, me, c);
    return r.state === 'war' && w.time - r.since > 90 && mine > power(c) * 1.5 && mine < power(c) * 3 && w.clans[c].silver >= geld(w, c);
  }) : undefined;
  if (debtor !== undefined) deal(debtor, 'levy');
  seekDuel(w, me, at, power);

  if (allyOf(w, me) === undefined && (threat || at.length)) {
    const wish = (c) => willing(w, me, c, 'ally');
    const mate = others(w, me).filter((c) => !at.includes(c) && (c !== top || c === rival)).toSorted((a, b) => wish(b) - wish(a))[0];
    if (mate !== undefined && wish(mate) > 0) propose(w, me, mate, human(mate), 'ally');
  }
  if (rival !== undefined) {
    const r = relation(w, me, rival);
    // sem aliança com o dono, resta derrubá-lo; quem tem pacto ou trégua espera a obra terminar
    if (r.state !== 'war' && r.warAt === null && !r.ally && !w.offers.some((f) => f.from === me && f.to === rival)
      && ((r.state !== 'pact' && !truced(w, me, rival)) || !topHall(w).hall.work)) declareWar(w, me, rival);
  }
  const calm = others(w, me).filter((c) => relation(w, me, c).state === 'neutral' && !at.includes(c) && c !== rival);
  const outlaw = calm.find((c) => w.clans[c].honor < DISHONOR);
  const limit = (w.time < 600 * rush ? 1 : st.wars) + (outlaw === undefined ? 0 : 1);
  const armed = popUsed(w, me) >= popCap(w, me) * 0.6;
  if (rival === undefined && w.time > st.warAt * rush && armed && at.length < limit) {
    // não chuta quem já está em guerra, a não ser um desonrado
    const score = (c) => power(c) / mine + w.opinion[me][c] / 50 + (c === outlaw ? -1.5 : wars(w, c).length * 0.6) - (threat && c === top ? 2.5 : 0);
    const prey = calm.filter((c) => (!fog || met(c)) && !truced(w, me, c)).toSorted((a, b) => score(a) - score(b))[0];
    // depois de 10 minutos ninguém mais fica só olhando
    if (prey !== undefined && (score(prey) < 1.2 || (!at.length && w.time > 600 * rush))) {
      if (clan.style === 'agressivo' && w.rng() < 0.25) clan.ambush = prey; else declareWar(w, me, prey);
      return;
    }
  }

  if (pacts(w, me).length) return;
  const friend = calm.toSorted((a, b) => willing(w, me, b, 'pact') - willing(w, me, a, 'pact'))[0];
  if (friend !== undefined && willing(w, me, friend, 'pact') > 0) propose(w, me, friend, human(friend));
}

// Cidades como o clã as conhece
const known = (w, me) => (w.fog ? w.towns.map((t) => w.fog[me].look(t)).filter(Boolean) : w.towns);

// Manda uma tropa por ilha e um drakkar para onde o clã ainda não viu.
// Devolve true quando está juntando prata para o drakkar batedor.
function explore(w, me, fog, towns, troops, ships) {
  const unseen = (ok, u) => {
    let best = null;
    for (let i = 0; i < 250; i++) {
      const x = (w.rng() * W) | 0, y = (w.rng() * H) | 0;
      if (ok(w.map.region[y * W + x]) && !fog.known(x, y) && (!best || dist({ x, y }, u) < dist(best, u))) best = { x, y };
    }
    return best;
  };
  for (const [region, all] of Map.groupBy(troops, (u) => u.region)) {
    if (region <= 0 || all.some((u) => u.scout && u.order)) continue;
    const u = all.find((v) => v.scout) ?? all.find((v) => !v.order);
    const to = u && unseen((r) => r === region, u);
    if (to) { u.scout = true; orderMove(w, [u], to.x + 0.5, to.y + 0.5); } else if (u?.scout) {
      u.scout = false;
      const home = towns.find((t) => t.region === region);
      if (home) orderMove(w, [u], home.x, home.y + 3);
    }
  }
  const clan = w.clans[me];
  if (clan.charted) {
    // do mar não se vê o meio das ilhas grandes: desembarca um batedor de tempos em tempos
    if (clan.mapped || w.time < (clan.scoutAt ?? 0) || !ships.some((s) => !s.order && !s.cargo.length)) return false;
    const u = troops.find((v) => !v.order && !v.scout && towns.some((t) => t.region === v.region));
    if (!u) return false;
    const to = unseen((r) => r > 0 && r !== u.region, u);
    clan.mapped = !to;
    clan.scoutAt = w.time + 45;
    if (to) { u.scout = true; orderMove(w, [u], to.x + 0.5, to.y + 0.5); }
    return false;
  }
  const scout = w.units.find((u) => u.owner === me && u.type === 'ship' && u.scout) ?? ships.find((s) => !s.order && !s.cargo.length);
  if (scout) {
    if (scout.scout && scout.order) return false;
    const to = unseen((r) => r === 0, scout);
    scout.scout = !!to;
    clan.charted = !to;
    // volta para casa no fim: parado na costa dos outros, seria tratado como invasão
    orderMove(w, [scout], to ? to.x + 0.5 : towns[0].dock.wx, to ? to.y + 0.5 : towns[0].dock.wy);
    return false;
  }
  if (w.time < 60 * MODES[w.mode].rush || towns.some((t) => t.queue.some((q) => q.type === 'ship'))) return false;
  return !!recruit(w, towns[0], 'ship');
}

function enlist(w, me, towns, foes) {
  const near = foes.filter((f) => f.type !== 'ship' && towns.some((t) => dist(t, f) < 45));
  for (const t of towns.slice().sort((a, b) => b.level - a.level)) {
    if (t.queue.length >= 2) continue;
    // metade das tropas responde ao que o inimigo tem; o resto é variado
    const seen = near.length && w.rng() < 0.5 ? COUNTER[near[(w.rng() * near.length) | 0].type] : null;
    const known = ['axe', 'spear', 'bow', 'dane', 'shield', 'skadi'].filter((k) => !locked(w, me, k));
    const type = seen ?? known[(w.rng() * known.length) | 0];
    if (w.clans[me].silver >= costOf(w, t, type)) recruit(w, t, type);
  }
}

// Acampamentos como o clã os conhece
const tents = (w, me) => (w.fog ? w.fog[me].camps() : w.camps);
// Espaços de tropas para tomar a cidade ou derrubar o acampamento
function needFor(w, me, t, foes) {
  const near = foes.filter((f) => f.owner === t.owner && f.region === t.region && dist(f, t) < 12);
  if (t.kind === 'camp') return 3 + spaceOf(near) * 1.1;
  const fog = w.fog?.[me];
  // guarnição lembrada perde peso com o tempo, senão um susto antigo paralisa o clã
  const guards = t.real ? t.guards * Math.max(0, 1 - (w.time - t.seenAt) / 180) : spaceOf(near);
  return 3 + (LEVELS[t.level].hp * FOCUS[t.focus].hp) / (160 * siege(w)) + guards * 1.1
    + w.towers.reduce((s, o) => s + (o.town === (t.real ?? t) ? 1.5 * ((fog ? fog.look(o) : o)?.level ?? 0) * (o.altar ? 0 : 1) : 0), 0);
}

// at: quando o clã começa a pensar nas ilhotas; rest: segundos entre uma tentativa e outra; trip: segundos em que guarda o preço enquanto o bando viaja; crew: espaços que vão;
// spare: prata que precisa sobrar; worn e whole: fração da vida em que o bando acampa e em que volta a atacar;
// lost: fração da força necessária abaixo da qual o ataque vira acampamento; front: espaços que fazem valer trocar a ilhota por um acampamento na frente
const OUTPOST = { at: 240, rest: 40, trip: 75, crew: 5, spare: 60, worn: 0.6, whole: 0.85, lost: 0.7, front: 6 };
// Derruba acampamentos nas ilhas do clã, acampa onde desembarcou sem força e disputa as ilhotas.
// Devolve as tropas que ficam onde estão: obra, cura e guarda da ilhota
function encamp(w, me, st, towns, troops, foes, raids) {
  const clan = w.clans[me], held = new Set(), fog = w.fog?.[me];
  const idle = troops.filter((u) => !u.order && !u.scout);
  for (const c of tents(w, me)) {
    if (!foe(w, me, c.owner) || !towns.some((t) => t.region === c.region)) continue;
    const pack = idle.filter((u) => u.region === c.region);
    if (spaceOf(pack) >= needFor(w, me, c, foes)) orderAttack(w, pack, c.real ?? c);
  }
  // ataque que perdeu a força longe de casa: o bando larga a cidade e recua para acampar
  const broken = troops.filter((u) => u.order?.type === 'attack' && u.order.target.kind === 'town' && !towns.some((t) => t.region === u.region));
  for (const [region, all] of Map.groupBy(broken, (u) => u.region)) {
    const { target } = all[0].order, size = spaceOf(all);
    if (size >= needFor(w, me, target, foes) * OUTPOST.lost || size < CAMP.crew || target.hp < maxHp(target) * 0.4) continue;
    if ((campOf(w, me) && !islet(w, campOf(w, me).region)) || closed(w, me, region) || missing(w, me, CAMP.cost).length) continue;
    const at = campSpot(w, me, region, all[0].x, all[0].y, 24);
    if (at) orderMove(w, all, at[0], at[1]);
  }
  for (const [region, all] of Map.groupBy(idle.filter((u) => !u.order), (u) => u.region)) {
    if (region <= 0 || towns.some((t) => t.region === region)) continue;
    const camp = campOf(w, me), here = camp?.region === region, bare = islet(w, region), hold = () => all.forEach((u) => held.add(u));
    if (here) {
      const far = all.filter((u) => dist(u, camp) > CAMP.near + 1 && !u.target);
      const hurt = all.reduce((s, u) => s + u.hp / u.maxHp, 0) / all.length < OUTPOST.whole;
      if (!camp.work && !bare && !hurt) continue;
      if (camp.work || hurt) orderMove(w, far, camp.x, camp.y + 1);
      hold();
      continue;
    }
    if (bare) {
      const rival = tents(w, me).find((c) => c.region === region && c.owner !== me);
      if (rival && foe(w, me, rival.owner) && spaceOf(all) >= needFor(w, me, rival, foes)) { orderAttack(w, all, rival.real ?? rival); continue; }
      if (camp || (pitch(w, all) && (spaceOf(all) < CAMP.crew || closed(w, me, region)))) orderMove(w, all, towns[0].x, towns[0].y + 3);
      hold();
      continue;
    }
    // em terra inimiga, ferido ou sem força para a cidade mais fraca. Só um bando grande vale trocar a ilhota pela frente
    const weak = all.reduce((s, u) => s + u.hp / u.maxHp, 0) / all.length < OUTPOST.worn || spaceOf(all) < Math.min(...known(w, me).filter((t) => t.region === region && foe(w, me, t.owner)).map((t) => needFor(w, me, t, foes)));
    if (!weak || spaceOf(all) < (camp ? OUTPOST.front : CAMP.crew) || (camp && !islet(w, camp.region)) || closed(w, me, region) || missing(w, me, CAMP.cost).length || all.some((u) => u.target)) continue;
    if (!campPlan(w, all).no) pitch(w, all);
    else {
      const at = campSpot(w, me, region, all[0].x, all[0].y, 24);
      if (!at) continue;
      orderMove(w, all, at[0], at[1]);
    }
    hold();
  }
  if (campOf(w, me) || raids.length || w.time < Math.max(OUTPOST.at * MODES[w.mode].rush, clan.campAt ?? 0) || missing(w, me, { ...CAMP.cost, silver: CAMP.cost.silver + OUTPOST.spare }).length) return held;
  const ships = w.units.filter((s) => s.owner === me && s.type === 'ship' && !s.order && !s.cargo.length && !s.loot && !s.scout);
  if (!ships.length) return held;
  const [band] = [...Map.groupBy(idle.filter((u) => !u.order && u.type !== 'jarl' && towns.some((t) => t.region === u.region)), (u) => u.region).values()]
    .map((all) => all.toSorted((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(st.home)).sort((a, b) => spaceOf(b) - spaceOf(a));
  if (!band || spaceOf(band) < OUTPOST.crew) return held;
  const [goal] = w.map.isles.filter((is) => is && islet(w, is.region) && (!fog || fog.known(is.site.x + 1, is.site.y + 1)) && !tents(w, me).some((c) => c.region === is.region)
    && !foes.some((f) => f.region === is.region)).sort((a, b) => dist(a.site, band[0]) - dist(b.site, band[0]));
  if (!goal) return held;
  clan.campAt = w.time + OUTPOST.rest;
  clan.tentAt = w.time + OUTPOST.trip;
  const crew = fitting(band.toReversed(), OUTPOST.crew);
  orderMove(w, crew, goal.site.x + 1, goal.site.y + 3);
  for (const u of crew) held.add(u);
  return held;
}

function chooseTarget(w, me, st, towns, troops, foes, raids) {
  const full = popUsed(w, me) >= Math.min(POP_MAX, popCap(w, me)) - 1;
  const map = known(w, me), camps = tents(w, me).filter((c) => c.owner !== me && foe(w, me, c.owner) && islet(w, c.region));
  let best = null;
  for (const [region, all] of Map.groupBy(troops.filter((u) => !u.order && !u.scout), (u) => u.region)) {
    if (raids.some(([t]) => t.region === region)) continue;
    const homeland = towns.some((t) => t.region === region);
    // os mais feridos ficam de guarda e se curam
    const group = homeland ? all.toSorted((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(st.home) : all;
    if (!spaceOf(group)) continue; // o jarl não ataca sozinho
    const size = spaceOf(group);
    for (const t of [...map, ...camps]) {
      if (t.owner === me) continue;
      const rival = t.owner !== NEUTRAL;
      // no começo cada clã respeita a ilha natal dos outros, aldeia livre inclusive
      if (rival && !foe(w, me, t.owner) && w.clans[me].ambush !== t.owner) continue;
      if (w.time < GRACE * MODES[w.mode].rush && (map.some((h) => h.region === t.region && h.owner !== me && h.owner !== NEUTRAL && !foe(w, me, h.owner)))) continue;
      const need = needFor(w, me, t, foes);
      const sea = !afoot(w, group[0], t.region, t.x, t.y);
      // acabar com um clã quase caído vale a viagem
      const finish = rival ? Math.max(0, 4 - map.filter((v) => v.owner === t.owner).length) * 12 : 0;
      // contra o Grande Salão os clãs esperam a mesma maré e chegam juntos: aos poucos, morreriam nas torres
      const strong = t.hall ? size >= st.ready && w.time % TIDE < 12 : size >= Math.max(st.ready, need) || (full && size >= st.ready);
      // longe de casa e sem reforço: ataca o que der em vez de ficar parado
      const stranded = !homeland && !sea;
      const score = dist(group[0], t) + need * 3 + (sea ? 18 : 0) - w.map.isles[t.region].rich * 6 + (rival ? st.rival - finish : st.neutral) - (t.hall ? HALL_PULL : 0) + (strong || stranded ? 0 : 500);
      if (!best || score < best.score) best = { score, target: t.real ?? t, owner: t.owner, group, sea, region, wait: !strong && !stranded };
    }
  }
  return best;
}
