import { UNITS, POP_MAX, NEUTRAL, LEVELS, FOCUS } from './config.js';
import { siege, townsOf, popCap, popUsed, recruit, setFocus, orderMove, orderAttack, costOf } from './sim.js';

// ecoUntil: nível até o qual a cidade fica em economia
// ready: tropas mínimas para sair; rival/neutral: quanto cada tipo de alvo atrai (menor = mais)
const STYLES = {
  agressivo: { focus: 'mil', ecoUntil: 2, ready: 9, home: 1, rival: 0, neutral: 14 },
  expansionista: { focus: 'eco', ecoUntil: 1, ready: 9, home: 2, rival: 30, neutral: 0 },
  defensivo: { focus: 'def', ecoUntil: 1, ready: 11, home: 4, rival: 22, neutral: 6 },
};
const GRACE = 360; // segundos sem atacar outros clãs
const COUNTER = { spear: 'axe', bow: 'spear', axe: 'bow' };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function think(w, me) {
  const st = STYLES[w.clans[me].style];
  const towns = townsOf(w, me);
  const mine = w.units.filter((u) => u.owner === me);
  const troops = mine.filter((u) => u.type !== 'ship');
  const foes = w.units.filter((u) => u.owner !== me);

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
      if (w.time < GRACE && (rival || w.towns.some((h) => h.region === t.region && h.owner !== me && h.owner !== NEUTRAL))) continue;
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
