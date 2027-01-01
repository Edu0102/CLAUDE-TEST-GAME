// Holmgang: dois jarls em guerra, um duelo até o primeiro sangue. O mundo para enquanto o jogador duela (w.duel), ver tick.
// Estado que só nasce no primeiro uso, para as partidas salvas antigas seguirem valendo: w.duel, clan.dared, clan.maimed e o side do jarl
import { STOCKS } from './config.js';
import { addHonor, allyOf, callTruce, might, OFFER_TIME, relation } from './diplomacy.js';
import { add } from './economy.js';
import { hallOf, menace } from './hall.js';
import { jarlOf } from './jarl.js';
import { kill } from './sim.js';
import { tr } from './lang.js';

// share: parte dos recursos do perdedor; toll: a de quem recusa no Ragnarök; maim: espaços de tropas perdidos para sempre ali; floor: o mínimo que sobra
export const DUEL = { shields: 3, silver: 200, share: 0.5, honor: 10, refuse: 20, toll: 0.25, truce: 90, rest: 300, wound: 0.3, maim: 7, floor: 10 };
const HABIT = 0.65; // parte dos golpes que um jarl rival dá no lado preferido
const WARY = { last: 4, step: 0.12, most: 0.8 }; // o rival olha os últimos golpes do jogador e guarda mais o lado repetido
const STRONG = 1.5; // com esta vantagem ninguém arrisca um duelo
const human = (w, o) => !w.clans[o].style;
const say = (w, now, data) => w.events.push({ type: 'holmgang', now, ...data });
export const maimed = (w, o) => (w.clans[o].maimed ?? 0) * DUEL.maim;

// ---------- desafio ----------
// null quando `a` pode desafiar `b`, ou o motivo
export function barredDuel(w, a, b) {
  if (relation(w, a, b).state !== 'war') return tr('O holmgang só existe em guerra', 'Holmgang exists only during war');
  if (!jarlOf(w, a)) return tr('Seu clã está sem jarl', 'Your clan has no jarl');
  if (!jarlOf(w, b)) return tr('Eles estão sem jarl', 'They have no jarl');
  const wait = Math.ceil((w.clans[a].dared?.[b] ?? 0) - w.time);
  return wait > 0 ? tr(`Novo desafio em ${wait} s`, `Next challenge in ${wait} s`) : null;
}

// Vontade de `me` de aceitar o desafio de `from`
export function dares(w, me, from) {
  const rival = menace(w, me);
  // a trégua daria sossego a quem está para vencer
  if (!w.doom && rival !== undefined && (rival === from || allyOf(w, from) === rival)) return false;
  return might(w, me) < might(w, from) * STRONG;
}

export function challenge(w, a, b) {
  const no = barredDuel(w, a, b);
  if (no) return no;
  (w.clans[a].dared ??= {})[b] = w.time + DUEL.rest;
  if (human(w, b)) {
    w.offers.push({ from: a, to: b, kind: 'holmgang', until: w.time + OFFER_TIME });
    w.events.push({ type: 'offer', a, b, kind: 'holmgang' });
  } else if (dares(w, b, a)) begin(w, a, b);
  else refuse(w, a, b);
  return null;
}

function refuse(w, a, b) {
  // ao dono de um Grande Salão se diz não sem vergonha: senão ele compraria sossego com desafios
  if (!hallOf(w, a)) addHonor(w, b, -DUEL.refuse);
  if (w.doom) seize(w, a, b, DUEL.toll);
  say(w, 'refused', { a, b });
}
function seize(w, to, from, share) {
  for (const k of STOCKS) {
    const n = Math.floor(w.clans[from].stock[k] * share);
    add(w, from, k, -n);
    add(w, to, k, n);
  }
}

// Resposta do jogador. Devolve null ou um aviso
export function replyDuel(w, f, yes) {
  if (!w.offers.includes(f)) return null;
  w.offers = w.offers.filter((x) => x !== f);
  if (!yes) refuse(w, f.from, f.to);
  else if (jarlOf(w, f.from) && jarlOf(w, f.to)) begin(w, f.from, f.to);
  return null;
}
// roda antes da diplomacia: não responder é recusar, e sem um dos jarls o desafio some. A paz já leva embora os desafios do par
export function tickDares(w) {
  for (const f of w.offers.filter((x) => x.kind === 'holmgang')) {
    if (!jarlOf(w, f.from) || !jarlOf(w, f.to)) w.offers = w.offers.filter((x) => x !== f);
    else if (f.until <= w.time) replyDuel(w, f, false);
  }
}

// ---------- duelo ----------
// who: [desafiante, desafiado]; os outros pares seguem essa ordem. turn: quem bate agora; blows: os golpes de cada um, 1 no alto e 0 embaixo
function begin(w, a, b) {
  const d = { who: [a, b], shields: [DUEL.shields, DUEL.shields], turn: 1, blows: [[], []], last: null, won: null };
  for (const o of d.who) jarlOf(w, o).side ??= +(w.rng() < 0.5);
  if (human(w, a) || human(w, b)) { w.duel = d; say(w, 'begin', { a, b }); } else { while (d.won === null) driftDuel(w, d); settle(w, d); }
}

// o golpe `hit` de quem está na vez contra a guarda `guard` do outro
function blow(d, hit, guard) {
  const s = d.turn, t = 1 - s, held = hit === guard, blood = !held && !d.shields[t];
  if (blood) d.won = s; else if (!held) d.shields[t]--;
  d.blows[s].push(hit);
  d.last = { s, hit, guard, held, blood };
  d.turn = t;
}
const coin = (w) => +(w.rng() < 0.5);
// um golpe na sorte, para o duelo que o jogador deixou com o jarl
export const driftDuel = (w, d = w.duel) => blow(d, coin(w), coin(w));

// o jogador escolhe o lado do golpe ou do escudo: 1 no alto, 0 embaixo
export function strikeDuel(w, side) {
  const d = w.duel, me = d.who.indexOf(0), him = jarlOf(w, d.who[1 - me]);
  if (d.won !== null) return;
  if (d.turn !== me) return blow(d, w.rng() < HABIT ? him.side : 1 - him.side, side);
  const seen = d.blows[me].slice(-WARY.last), lean = seen.reduce((s, x) => s + (x ? 1 : -1), 0) * WARY.step;
  const high = Math.max(1 - WARY.most, Math.min(WARY.most, 0.5 + lean));
  blow(d, side, +(w.rng() < high));
}

// fecha a tela e faz valer o resultado
export function endDuel(w) {
  const d = w.duel;
  delete w.duel;
  settle(w, d);
}

function settle(w, d) {
  const a = d.who[d.won], b = d.who[1 - d.won], m = Math.min(DUEL.silver, Math.floor(w.clans[b].silver)), j = jarlOf(w, b);
  add(w, b, 'silver', -m);
  add(w, a, 'silver', m);
  seize(w, a, b, DUEL.share);
  addHonor(w, a, DUEL.honor);
  if (w.doom) {
    w.clans[b].maimed = (w.clans[b].maimed ?? 0) + 1;
    if (j.aboard) { Object.assign(j, { x: j.aboard.x, y: j.aboard.y }); j.aboard.cargo = j.aboard.cargo.filter((u) => u !== j); }
    kill(w, j, a);
  } else {
    j.hp = Math.min(j.hp, j.maxHp * DUEL.wound);
    callTruce(w, a, b, DUEL.truce);
  }
  say(w, 'end', { a, b, doom: w.doom });
}

// ---------- rivais ----------
const LONG = 75; // segundos de guerra para ela ser das que se arrastam
const PAUSE = 150; // segundos entre dois desafios do mesmo clã
const POOR = 150; // recursos somados que um clã perdendo no Ragnarök aceita arriscar
// a guerra que `me` decide por duelo, entre os inimigos `at`; power estima a força de cada um
export function seekDuel(w, me, at, power) {
  const clan = w.clans[me], mine = power(me), rival = menace(w, me);
  if (w.time < (clan.dareAt ?? 0)) return;
  const fits = (c) => {
    const r = relation(w, me, c), odds = mine / power(c);
    if (barredDuel(w, me, c) || w.offers.some((f) => f.from === me && f.to === c)) return false;
    if (w.doom) return odds < 0.6 || (odds < 0.9 && STOCKS.reduce((s, k) => s + clan.stock[k], 0) < POOR); // quem está quase caído arrisca tudo
    if (rival !== undefined && (c === rival || allyOf(w, c) === rival)) return false;
    return odds > 0.5 && odds < STRONG && w.time - r.since > LONG && (at.length > 1 || (odds > 0.75 && odds < 1.33));
  };
  const c = at.filter(fits).toSorted((x, y) => power(y) - power(x))[0];
  if (c === undefined) return;
  clan.dareAt = w.time + PAUSE;
  challenge(w, me, c);
}
