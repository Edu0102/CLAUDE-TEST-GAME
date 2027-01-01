import { STOCKS, RESEARCH, UNITS, techTop, RATE, BASIC, NEUTRAL } from './config.js';
import { worked } from './folk.js';
import { WEATHER } from './weather.js';
import { relation, like, others } from './diplomacy.js';
import { tr } from './lang.js';

export const LOT = 10; // trocas são em múltiplos disto
const OFFER_TIME = 30;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function initEconomy(w) {
  for (const c of w.clans) {
    c.stock = Object.fromEntries(STOCKS.map((k) => [k, 0]));
    c.tech = Object.fromEntries(Object.keys(RESEARCH).map((k) => [k, 0]));
  }
}

// ---------- estoque ----------
export const have = (w, o, k) => (k === 'silver' ? w.clans[o].silver : w.clans[o].stock[k]);
export const add = (w, o, k, n) => { if (k === 'silver') w.clans[o].silver += n; else w.clans[o].stock[k] += n; };
const basic = (n) => (n ? BASIC.first + (n - 1) * BASIC.more : 0);
export const yieldOf = (w, o, k) => (worked(w, o, k) * RATE + basic(w.towns.filter((t) => t.owner === o).length)) * w.clans[o].boost * (k === 'fertile' ? WEATHER[w.weather.type].food ?? 1 : 1);

export function tickEconomy(w, dt) {
  w.clans.forEach((c, o) => { if (c.alive) for (const k of STOCKS) c.stock[k] += yieldOf(w, o, k) * dt; });
}

// ---------- pesquisa ----------
// ganho total de uma pesquisa para o clã: 0,12 no nível 1, 0,24 no 2...
export const tech = (w, o, id) => (o === NEUTRAL ? 0 : w.clans[o].tech[id] * RESEARCH[id].gain);
export const locked = (w, o, type) => o !== NEUTRAL && !!UNITS[type].needs && !w.clans[o].tech[UNITS[type].needs];

export function researchCost(w, o, id) {
  const { main, second, cost } = RESEARCH[id], level = w.clans[o].tech[id];
  return level >= techTop(id) ? null : cost ?? { [main]: 30 * (level + 1), ...(level ? { [second]: 30 * level } : {}) };
}
export const missing = (w, o, cost) => Object.entries(cost).filter(([k, n]) => have(w, o, k) < n).map(([k, n]) => [k, n - have(w, o, k)]);

export const pay = (w, o, cost) => { for (const [k, n] of Object.entries(cost)) add(w, o, k, -n); };

export function research(w, o, id) {
  const cost = researchCost(w, o, id);
  if (!cost) return tr('Pesquisa já no nível máximo', 'Research already at maximum level');
  if (missing(w, o, cost).length) return tr('Recursos insuficientes', 'Not enough resources');
  pay(w, o, cost);
  w.clans[o].tech[id]++;
  w.events.push({ type: 'research', clan: o, id, level: w.clans[o].tech[id] });
  return null;
}

// ---------- trocas ----------
// Quanto vale uma unidade para o clã, em prata: o que sobra é barato, o que falta é caro.
// Conta o estoque depois da troca (`after`), senão comprar e revender ao mesmo clã daria lucro.
const worth = (w, o, k, after) => (k === 'silver' ? 1 : 4 * clamp(1.5 - (w.clans[o].stock[k] + after) / 80, 0.6, 1.5));

export function refuses(w, o, other) {
  const r = relation(w, o, other);
  if (r.state === 'war' || r.warAt !== null) return tr('em guerra com você', 'at war with you');
  return w.opinion[o][other] <= -40 ? tr('odeia você', 'hates you') : null;
}
// quem não gosta do outro cobra mais caro
const margin = (w, o, other) => clamp(1.15 - w.opinion[o][other] / 400 - (relation(w, o, other).state === 'pact' ? 0.1 : 0), 1, 1.3);

// quanto de `pay` o clã `o` cobra de `other` por n de `k`
export function priceToBuy(w, o, other, k, n, pay) {
  const value = n * worth(w, o, k, -n) * margin(w, o, other);
  return Math.ceil(value / worth(w, o, pay, value / worth(w, o, pay, 0)));
}
// quanta prata o clã `o` paga a `other` por n de `k`
export const priceToSell = (w, o, other, k, n) => Math.floor((n * worth(w, o, k, n)) / margin(w, o, other));

// a entrega n de `give` e recebe m de `get` de b
export function swap(w, a, b, give, n, get, m) {
  if (refuses(w, a, b) || refuses(w, b, a)) return tr('Não há comércio entre vocês', 'There is no trade between you');
  if (have(w, a, give) < n || have(w, b, get) < m) return tr('Recursos insuficientes', 'Not enough resources');
  add(w, a, give, -n);
  add(w, b, give, n);
  add(w, b, get, -m);
  add(w, a, get, m);
  like(w, a, b, 2);
  like(w, b, a, 2);
  w.events.push({ type: 'trade', a, b, give, n, get, m });
  return null;
}

export const buy = (w, o, seller, k, n, pay) => swap(w, o, seller, pay, priceToBuy(w, seller, o, k, n, pay), k, n);
export const sell = (w, o, buyer, k, n) => swap(w, o, buyer, k, n, 'silver', priceToSell(w, buyer, o, k, n));

// proposta de um rival para comprar do jogador; vale como as outras propostas, por 30 s
export function offerToBuy(w, from, to, k, n) {
  const m = priceToSell(w, from, to, k, n);
  if (have(w, from, 'silver') < m) return;
  w.offers.push({ from, to, kind: 'trade', k, n, m, until: w.time + OFFER_TIME });
  w.events.push({ type: 'offer', a: from, b: to, kind: 'trade' });
}
export function answerTrade(w, f, yes) {
  if (!w.offers.includes(f)) return null;
  w.offers = w.offers.filter((x) => x !== f);
  return yes ? swap(w, f.to, f.from, f.k, f.n, 'silver', f.m) : null;
}

// ---------- IA ----------
const WISH = {
  agressivo: ['blades', 'longaxes', 'forge', 'barns', 'shields', 'sails', 'hull', 'longbows', 'feasts', 'walls'],
  expansionista: ['feasts', 'barns', 'shields', 'forge', 'longaxes', 'sails', 'hull', 'longbows', 'blades', 'walls'],
  defensivo: ['walls', 'shields', 'longbows', 'forge', 'blades', 'feasts', 'longaxes', 'barns', 'sails', 'hull'],
};

export function manage(w, me, style) {
  const clan = w.clans[me];
  // sobe tudo por igual: primeiro o nível mais baixo, na ordem de gosto do clã
  const open = WISH[style].filter((id) => clan.tech[id] < techTop(id)).sort((a, b) => clan.tech[a] - clan.tech[b]);
  const ready = open.find((id) => !missing(w, me, researchCost(w, me, id)).length);
  if (ready) { clan.studied = w.time; return research(w, me, ready); }
  if (!open.length || w.time < (clan.tradeAt ?? 0)) return null;
  clan.tradeAt = w.time + 20;

  // compra o que falta para a pesquisa mais próxima de sair, com prata de sobra
  const [need] = open.map((id) => missing(w, me, researchCost(w, me, id)).filter(([k]) => k !== 'silver')).sort((a, b) => a.reduce((s, m) => s + m[1], 0) - b.reduce((s, m) => s + m[1], 0));
  // só falta prata: segura a das tropas até dar
  if (!need.length) { clan.saving = w.time + 21; return null; }
  const k = need[0][0];
  const friends = others(w, me).filter((o) => !refuses(w, me, o) && !refuses(w, o, me));
  const n = Math.min(20, Math.ceil(need[0][1] / LOT) * LOT, Math.floor(Math.max(0, ...friends.map((o) => have(w, o, k))) / LOT) * LOT);
  if (!n) return null;
  const rich = friends.filter((o) => have(w, o, k) >= n);
  const human = rich.find((o) => !w.clans[o].style);
  const cost = (o) => priceToBuy(w, o, me, k, n, 'silver');
  const seller = rich.filter((o) => o !== human).sort((a, b) => cost(a) - cost(b))[0];
  if (seller !== undefined && clan.silver > cost(seller) + 60) return buy(w, me, seller, k, n, 'silver');
  // muito tempo sem pesquisar: segura a prata das tropas até dar para comprar
  if (rich.length && w.time - (clan.studied ?? 0) > 100) { clan.saving = w.time + 10; clan.tradeAt = w.time + 5; }
  if (human !== undefined && w.time >= (clan.pitchAt ?? 0) && clan.silver > priceToSell(w, me, human, k, n) + 60 && !w.offers.some((f) => f.from === me)) {
    clan.pitchAt = w.time + 90;
    offerToBuy(w, me, human, k, n);
  }
  return null;
}
