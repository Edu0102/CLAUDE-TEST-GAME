import { UNITS, POP_MAX, NEUTRAL, LEVELS, FOCUS, MODES } from './config.js';
import { siege, townsOf, popCap, popUsed, recruit, setFocus, orderMove, orderAttack, costOf } from './sim.js';
import { foe, others, wars, pacts, relation, declareWar, propose, willing, DISHONOR } from './diplomacy.js';

// ecoUntil: nível até o qual a cidade fica em economia
// warAt: quando começa a pensar em guerra; wars: quantas aguenta ao mesmo tempo
// ready: tropas mínimas para sair; rival/neutral: quanto cada tipo de alvo atrai (menor = mais)
const STYLES = {
  agressivo: { focus: 'mil', ecoUntil: 2, ready: 9, warAt: 270, wars: 2, home: 2, rival: 0, neutral: 14 },
  expansionista: { focus: 'eco', ecoUntil: 1, ready: 9, warAt: 330, wars: 1, home: 2, rival: 30, neutral: 0 },
  defensivo: { focus: 'def', ecoUntil: 1, ready: 8, warAt: 420, wars: 1, home: 2, rival: 22, neutral: 6 },
};
const GRACE = 360; // segundos sem desembarcar na ilha natal dos outros
const COUNTER = { spear: 'axe', bow: 'spear', axe: 'bow' };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function think(w, me) {
  const st = STYLES[w.clans[me].style];
  const towns = townsOf(w, me);
  const mine = w.units.filter((u) => u.owner === me);
  const troops = mine.filter((u) => u.type !== 'ship');
  const foes = w.units.filter((u) => foe(w, me, u.owner));
  if (!w.final && w.rng() < 0.2) politics(w, me, st);

  const raids = towns.map((t) => [t, foes.filter((f) => f.owner !== NEUTRAL && dist(f, t) < 11)]).filter(([, f]) => f.length);
  for (const t of towns) {
    const want = raids.some(([r]) => r === t) ? 'def' : t.level < st.ecoUntil ? 'eco' : st.focus;
    if (t.focus !== want) setFocus(t, want);
  }
  for (const [t, f] of raids) {
    const guard = troops.filter((u) => u.region === t.region && (!u.order || dist(u, t) < 16) && u.order?.type !== 'board' && !u.order?.defend);
    if (!guard.length) continue;
    orderMove(w, guard, f[0].x, f[0].y, { attack: true });
    for (const u of guard) if (u.order) u.order.defend = true;
  }

  const plan = chooseTarget(w, me, st, towns, troops, foes, raids);
  const ships = mine.filter((u) => u.type === 'ship');
  const wantShips = plan?.sea ? Math.ceil(Math.min(plan.group.length, 40) / UNITS.ship.cap) : 0;
  const building = towns.flatMap((t) => t.queue).filter((q) => q.type === 'ship').length;
  const saving = ships.length + building < wantShips;
  if (saving) {
    const port = towns.filter((t) => t.region === plan.region)[0] ?? towns[0];
    recruit(w, port, 'ship');
  }
  if (!saving || w.clans[me].silver > UNITS.ship.cost * 2 || raids.length) enlist(w, me, towns, foes);

  if (!plan || plan.wait) return;
  if (plan.sea) {
    const free = ships.filter((s) => !s.order && !s.cargo.length).length;
    if (free < wantShips) return;
    plan.group = plan.group.slice(0, free * UNITS.ship.cap);
  }
  orderAttack(w, plan.group, plan.target);
  w.events.push({ type: 'warn', clan: me, town: plan.target });
}

// Decide guerra, paz e pactos a cada ~10 s, com as mesmas regras do jogador
function politics(w, me, st) {
  const clan = w.clans[me];
  const power = (o) => w.units.filter((u) => u.owner === o).length + townsOf(w, o).length * 4;
  const mine = power(me), at = wars(w, me);
  const { rush } = MODES[w.mode];
  const human = (c) => !w.clans[c].style;
  clan.ambush = null;

  for (const c of at) {
    const r = relation(w, me, c);
    if (r.state === 'war' && w.time - r.since > 90 && (mine < power(c) * 0.8 || at.length > 1) && (!w.doom || willing(w, me, c, 'peace') > 0)) { propose(w, me, c, human(c)); break; }
  }

  const calm = others(w, me).filter((c) => relation(w, me, c).state === 'neutral' && !at.includes(c));
  const outlaw = calm.find((c) => w.clans[c].honor < DISHONOR);
  const limit = (w.time < 600 * rush ? 1 : st.wars) + (outlaw === undefined ? 0 : 1);
  const armed = popUsed(w, me) >= popCap(w, me) * 0.6;
  if (w.time > st.warAt * rush && armed && at.length < limit) {
    // não chuta quem já está em guerra, a não ser um desonrado
    const score = (c) => power(c) / mine + w.opinion[me][c] / 50 + (c === outlaw ? -1.5 : wars(w, c).length * 0.6);
    const prey = calm.toSorted((a, b) => score(a) - score(b))[0];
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

function enlist(w, me, towns, foes) {
  const near = foes.filter((f) => f.type !== 'ship' && towns.some((t) => dist(t, f) < 45));
  for (const t of towns.slice().sort((a, b) => b.level - a.level)) {
    if (t.queue.length >= 2) continue;
    // metade das tropas responde ao que o inimigo tem; o resto é variado
    const seen = near.length && w.rng() < 0.5 ? COUNTER[near[(w.rng() * near.length) | 0].type] : null;
    const type = seen ?? ['axe', 'spear', 'bow'][(w.rng() * 3) | 0];
    if (w.clans[me].silver >= costOf(w, t, type)) recruit(w, t, type);
  }
}

function chooseTarget(w, me, st, towns, troops, foes, raids) {
  const full = popUsed(w, me) >= Math.min(POP_MAX, popCap(w, me)) - 1;
  let best = null;
  for (const [region, all] of Map.groupBy(troops.filter((u) => !u.order), (u) => u.region)) {
    if (raids.some(([t]) => t.region === region)) continue;
    const homeland = towns.some((t) => t.region === region);
    const group = all.slice(homeland ? st.home : 0);
    if (!group.length) continue;
    for (const t of w.towns) {
      if (t.owner === me) continue;
      const rival = t.owner !== NEUTRAL;
      // no começo cada clã respeita a ilha natal dos outros, aldeia livre inclusive
      if (rival && !foe(w, me, t.owner) && w.clans[me].ambush !== t.owner) continue;
      if (w.time < GRACE * MODES[w.mode].rush && (w.towns.some((h) => h.region === t.region && h.owner !== me && h.owner !== NEUTRAL && !foe(w, me, h.owner)))) continue;
      const guards = foes.filter((f) => f.owner === t.owner && f.region === t.region && dist(f, t) < 12).length;
      const need = 3 + (LEVELS[t.level].hp * FOCUS[t.focus].hp) / (160 * siege(w)) + guards * 1.1;
      const sea = t.region !== region;
      // acabar com um clã quase caído vale a viagem
      const finish = rival ? Math.max(0, 4 - townsOf(w, t.owner).length) * 12 : 0;
      const strong = group.length >= Math.max(st.ready, need) || (full && group.length >= st.ready);
      // longe de casa e sem reforço: ataca o que der em vez de ficar parado
      const stranded = !homeland && !sea;
      const score = dist(group[0], t) + need * 3 + (sea ? 18 : 0) - w.map.isles[t.region].rich * 6 + (rival ? st.rival - finish : st.neutral) + (strong || stranded ? 0 : 500);
      if (!best || score < best.score) best = { score, target: t, group, sea, region, wait: !strong && !stranded };
    }
  }
  return best;
}
