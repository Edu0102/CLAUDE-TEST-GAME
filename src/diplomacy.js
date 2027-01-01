import { NEUTRAL, RAGNAROK, spaceOf } from './config.js';
import { topHall, hallOf, menace } from './hall.js';
import { thaw } from './ice.js';
import { tr } from './lang.js';

// Relação entre dois clãs: 'neutral' | 'war' | 'pact'. warAt marca guerra declarada que ainda vai começar.
// ally: o pacto é uma aliança, e cada um entra nas guerras do outro
export const WARN = 20, TRIBUTE = 100, OFFER_TIME = 30, SURPRISE = 25, BETRAY = 40, DISHONOR = 25;
// Danegeld: prata por uma trégua. Cada pagamento encarece o próximo do mesmo clã. No Ragnarök não existe.
// clan.paid conta os pagamentos e rel.truce guarda até quando a trégua vale. Os dois só nascem no primeiro uso, e as partidas salvas antigas seguem valendo
export const GELD = { cost: 200, grow: 1.5, truce: 180 };
export const geld = (w, o) => Math.round((GELD.cost * GELD.grow ** (w.clans[o].paid ?? 0)) / 10) * 10;
const CLANS4 = [0, 1, 2, 3];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function initDiplomacy(w) {
  w.rel = CLANS4.map(() => CLANS4.map(() => null));
  for (const a of CLANS4) for (const b of CLANS4) if (a < b) w.rel[a][b] = w.rel[b][a] = { state: 'neutral', since: 0, warAt: null, ally: false };
  w.opinion = CLANS4.map(() => [0, 0, 0, 0]);
  w.offers = [];
  for (const c of w.clans) c.honor = 50;
  // doom: Ragnarök ativo; final: sem volta; doomAt: quando começou ou vai começar
  Object.assign(w, { doom: false, final: false, doomAt: RAGNAROK });
}

const allWar = (w) => { for (const a of CLANS4) for (const b of CLANS4) if (a < b && w.rel[a][b].state !== 'war') set(w, a, b, 'war'); };
// no Ragnarök definitivo só há acordos enquanto existe um Grande Salão
export const sealed = (w) => w.final && !topHall(w);
export function startDoom(w, final = false) {
  Object.assign(w, { doom: true, final, doomAt: w.time });
  allWar(w);
  say(w, 'ragnarok', { final });
}
// rivais com quem o jogador ainda precisa fazer as pazes para encerrar o Ragnarök
export const unsettled = (w) => others(w, 0).filter((c) => w.rel[0][c].state === 'war' || w.rel[0][c].warAt !== null);

export const relation = (w, a, b) => w.rel[a]?.[b];
export const foe = (w, a, b) => a !== b && (a === NEUTRAL || b === NEUTRAL || w.rel[a][b].state === 'war');
export const truced = (w, a, b) => w.rel[a][b].state === 'neutral' && w.time < w.rel[a][b].truce;
export const others = (w, o) => CLANS4.filter((c) => c !== o && w.clans[c].alive);
export const wars = (w, o) => others(w, o).filter((c) => w.rel[o][c].state === 'war' || w.rel[o][c].warAt !== null);
export const pacts = (w, o) => others(w, o).filter((c) => w.rel[o][c].state === 'pact');
export const allyOf = (w, o) => pacts(w, o).find((c) => w.rel[o][c].ally);
// comércio: rende mais com quem tem honra
export const trade = (w, o) => pacts(w, o).reduce((s, c) => s + 0.4 + w.clans[c].honor / 100, 0);

export const like = (w, who, about, by) => { w.opinion[who][about] = clamp(w.opinion[who][about] + by, -100, 100); };
export const addHonor = (w, o, by) => { w.clans[o].honor = clamp(w.clans[o].honor + by, 0, 100); };
const say = (w, type, data) => w.events.push({ type, ...data });

// força de um clã: espaços de tropas e cidades
export const might = (w, o) => w.units.reduce((s, u) => s + (u.owner === o ? spaceOf(u.cargo ?? [u]) || 1 : 0), 0) + w.towns.filter((t) => t.owner === o).length * 4;

// Quem está para vencer pelo Grande Salão ou disparou na frente dos outros vivos, ou undefined. A fama corre: vale mesmo com névoa
const LEAD = 1.35;
export function leader(w) {
  const hall = topHall(w);
  if (hall) return hall.owner;
  const alive = CLANS4.filter((c) => w.clans[c].alive);
  if (alive.length < 3 || w.time < 300) return undefined;
  const list = alive.map((o) => ({ o, p: might(w, o) })).sort((a, b) => b.p - a.p);
  return list[0].p * (alive.length - 1) > LEAD * list.slice(1).reduce((s, c) => s + c.p, 0) ? list[0].o : undefined;
}

// `me` entra na guerra do aliado contra c, com o mesmo aviso de sempre. Quem tem pacto com c fica de fora
function join(w, me, ally, c) {
  const r = w.rel[me][c];
  if (me === c || !w.clans[c].alive || r.state !== 'neutral' || r.warAt !== null || truced(w, me, c)) return;
  Object.assign(r, { warAt: w.time + WARN, by: me });
  say(w, 'join', { a: me, b: c, ally });
}

// o que impede a aliança entre os dois, ou null
function clash(w, a, b) {
  if (allyOf(w, a) !== undefined) return tr('Você já tem um aliado', 'You already have an ally');
  if (allyOf(w, b) !== undefined) return tr('Eles já têm um aliado', 'They already have an ally');
  if (pacts(w, a).some((c) => wars(w, b).includes(c))) return tr('Você tem pacto com um inimigo deles', 'You have a pact with one of their enemies');
  return pacts(w, b).some((c) => wars(w, a).includes(c)) ? tr('Eles têm pacto com um inimigo seu', 'They have a pact with one of your enemies') : null;
}

function set(w, a, b, state) {
  Object.assign(w.rel[a][b], { state, since: w.time, warAt: null, ally: false, truce: 0 });
  w.offers = w.offers.filter((f) => !(f.from === a && f.to === b) && !(f.from === b && f.to === a));
}

function startWar(w, a, b) {
  set(w, a, b, 'war');
  like(w, b, a, -45);
  // amigos do atacado não gostam; inimigos dele aplaudem
  for (const c of others(w, a)) if (c !== b) like(w, c, a, w.rel[c][b].state === 'pact' ? -25 : w.rel[c][b].state === 'war' ? 20 : 0);
  if (w.clans[b].honor < DISHONOR) addHonor(w, a, 6);
  say(w, 'war', { a, b });
  for (const [x, y] of [[a, b], [b, a]]) { const ally = allyOf(w, x); if (ally !== undefined) join(w, ally, x, y); }
}

// vale também para a trégua do Danegeld e a do holmgang
function breakPact(w, a, b) {
  const truce = truced(w, a, b);
  if (w.rel[a][b].state !== 'pact' && !truce) return false;
  // ninguém é obrigado a assistir à vitória do outro: contra o dono de um Grande Salão, romper o pacto não custa honra
  if (hallOf(w, b) && !w.rel[a][b].ally) { set(w, a, b, 'neutral'); return false; }
  addHonor(w, a, -BETRAY);
  like(w, b, a, -60);
  for (const c of others(w, a)) if (c !== b) like(w, c, a, -20);
  set(w, a, b, 'neutral');
  say(w, 'betray', { a, b, truce });
  return true;
}

// Guerra avisada: sem custo, mas o alvo tem WARN segundos para se preparar
export function declareWar(w, a, b) {
  const r = relation(w, a, b);
  if (r.state === 'war' || r.warAt !== null) return tr('Vocês já estão em guerra', 'You are already at war');
  breakPact(w, a, b);
  r.warAt = w.time + WARN;
  r.by = a;
  say(w, 'declare', { a, b });
  return null;
}

// Ataque sem aviso: guerra na hora, e todos ficam sabendo
export function surprise(w, a, b) {
  if (foe(w, a, b)) return;
  // só quem recebeu o aviso pode bater primeiro sem perder honra
  const provoked = w.rel[a][b].warAt !== null && w.rel[a][b].by === b;
  const traitor = breakPact(w, a, b);
  if (!provoked && !traitor) {
    addHonor(w, a, -SURPRISE);
    for (const c of others(w, a)) if (c !== b) like(w, c, a, -12);
    say(w, 'surprise', { a, b });
  }
  startWar(w, a, b);
}

export function sendTribute(w, a, b) {
  if (w.clans[a].silver < TRIBUTE) return tr('Prata insuficiente', 'Not enough silver');
  w.clans[a].silver -= TRIBUTE;
  w.clans[b].silver += TRIBUTE;
  like(w, b, a, 18);
  say(w, 'tribute', { a, b });
  return null;
}

// O Grande Salão pesa em todo acordo. Quem é ameaçado por ele junta forças com os outros ameaçados e não dá trégua ao dono nem ao aliado dele;
// o dono aceita qualquer sossego
const RALLY = { peace: 100, pact: 40 };
const rally = (w, me, from) => {
  const rival = menace(w, me);
  return rival === undefined ? (topHall(w)?.owner === me ? 0.4 : 0) : rival === from || allyOf(w, from) === rival ? -1 : 1;
};

// Vontade do clã `me` de aceitar a proposta de `from`; positivo aceita
export function willing(w, me, from, kind) {
  const op = w.opinion[me][from], honor = w.clans[from].honor;
  const size = (o) => w.towns.filter((t) => t.owner === o).length;
  const shared = wars(w, me).some((c) => c !== from && wars(w, from).includes(c));
  if (kind === 'peace') {
    const tired = (w.time - w.rel[me][from].since) / 6;
    // no Ragnarök o cansaço pouco pesa: a paz custa tributo e fica mais cara conforme a honra cai
    return op * 0.5 + (w.doom ? Math.min(tired, 10) - 40 : tired) - 25 + (honor - 50) * 0.4 + (size(from) - size(me)) * 9 + (wars(w, me).length - 1) * 18 + rally(w, me, from) * RALLY.peace;
  }
  // quem precisa derrubar o Grande Salão não vende trégua ao dono dele nem a compra
  if (kind === 'geld') return rally(w, me, from) < 0 ? -1 : 1;
  if (kind === 'levy') {
    if (rally(w, me, from) < 0) return -1;
    // paga quem está perdendo, quem luta em duas frentes e o dono do Salão, que só quer sossego
    return topHall(w)?.owner === me ? 1 : might(w, from) * (wars(w, me).length > 1 ? 1.5 : 1) - might(w, me) * 1.2;
  }
  if (kind === 'ally') {
    // contra ou a favor de um Grande Salão, até um desonrado serve
    const hall = topHall(w)?.owner;
    if ((honor < DISHONOR + 5 && hall === undefined) || clash(w, me, from)) return -100;
    // aliar-se ao dono do Salão é vencer com ele
    const top = leader(w), threat = top !== undefined && top !== me && (top !== from || hall === from);
    // cada guerra nova pesa, menos a que é contra quem ameaça todo mundo
    const burden = wars(w, from).filter((c) => c !== top && !wars(w, me).includes(c)).length;
    return op + (honor - 50) * 0.6 - 30 + (shared ? 30 : 0) + (threat ? 35 : 0) - burden * 15;
  }
  return honor < DISHONOR + 5 ? -100 : op + (honor - 50) * 0.6 - 18 + (shared ? 30 : 0) + rally(w, me, from) * RALLY.pact;
}

// want: 'ally' pede aliança; 'geld' paga Danegeld e 'levy' cobra; sem ele, paz para quem está em guerra e pacto para os outros
export function propose(w, from, to, human = false, want) {
  const r = relation(w, from, to);
  if (sealed(w)) return tr('No Ragnarök não há acordos', 'No deals during Ragnarök');
  if (want === 'geld' || want === 'levy') {
    const payer = want === 'geld' ? from : to, m = geld(w, payer);
    if (r.state !== 'war') return tr('Danegeld só se paga em guerra', 'Danegeld is only paid during war');
    if (w.doom) return tr('No Ragnarök não há Danegeld', 'No Danegeld during Ragnarök');
    if (w.clans[payer].silver < m) return payer === from ? tr('Prata insuficiente', 'Not enough silver') : tr('Eles não têm essa prata', 'They do not have that much silver');
    // sem espera entre propostas: a resposta de um rival não é sorteada
    if (human) {
      w.offers.push({ from, to, kind: want, m, until: w.time + OFFER_TIME });
      say(w, 'offer', { a: from, b: to, kind: want });
    } else if (willing(w, to, from, want) > 0) payGeld(w, payer, payer === from ? to : from, m);
    else say(w, 'refuse', { a: from, b: to, kind: want });
    return null;
  }
  if (r.state === 'pact' && want !== 'ally') return tr('Vocês já têm um pacto', 'You already have a pact');
  if (want === 'ally') {
    if (r.state === 'war') return tr('Façam as pazes primeiro', 'Make peace first');
    const no = clash(w, from, to);
    if (no) return no;
  }
  if (r.warAt !== null) return tr('A guerra já foi declarada', 'War has already been declared');
  if (w.time < (r.askAt ?? 0)) return tr('Eles ainda pensam na última proposta', 'They are still considering your last offer');
  const kind = want ?? (r.state === 'war' ? 'peace' : 'pact');
  r.askAt = w.time + OFFER_TIME;
  if (human) {
    w.offers.push({ from, to, kind, until: w.time + OFFER_TIME });
    say(w, 'offer', { a: from, b: to, kind });
  } else if (willing(w, to, from, kind) > 0) agree(w, from, to, kind);
  else say(w, 'refuse', { a: from, b: to, kind });
  return null;
}

export function callTruce(w, a, b, secs) {
  set(w, a, b, 'neutral');
  w.rel[a][b].truce = w.time + secs;
}

function payGeld(w, a, b, m) {
  w.clans[a].silver -= m;
  w.clans[b].silver += m;
  w.clans[a].paid = (w.clans[a].paid ?? 0) + 1;
  callTruce(w, a, b, GELD.truce);
  say(w, 'geld', { a, b, m });
}

function agree(w, a, b, kind) {
  set(w, a, b, kind === 'peace' ? 'neutral' : 'pact');
  w.rel[a][b].ally = kind === 'ally';
  like(w, a, b, 15);
  like(w, b, a, 15);
  say(w, kind, { a, b });
  if (kind === 'ally') for (const [x, y] of [[a, b], [b, a]]) for (const c of wars(w, x)) join(w, y, x, c);
}

// Devolve null ou um aviso, se a aliança ficou impossível ou a prata acabou desde a proposta
export function answer(w, offer, yes) {
  if (!w.offers.includes(offer)) return null;
  const { from, to, kind, m } = offer, payer = kind === 'geld' ? from : kind === 'levy' ? to : null;
  // a cobrança continua na tela: ainda dá tempo de juntar a prata
  if (yes && payer === to && w.clans[to].silver < m) return tr('Prata insuficiente', 'Not enough silver');
  w.offers = w.offers.filter((f) => f !== offer);
  if (yes && payer !== null) {
    if (w.clans[payer].silver < m) return tr('Eles não têm mais essa prata', 'They no longer have that silver');
    payGeld(w, payer, payer === from ? to : from, m);
    return null;
  }
  const no = yes && offer.kind === 'ally' ? clash(w, offer.to, offer.from) : null;
  if (no) return no;
  if (yes) agree(w, offer.from, offer.to, offer.kind);
  else { like(w, offer.from, offer.to, -8); say(w, 'refuse', { a: offer.from, b: offer.to, kind: offer.kind }); }
  return null;
}

export function tickDiplomacy(w, dt) {
  // sem Salão, o Ragnarök definitivo desfaz os acordos que ele permitiu
  if (sealed(w)) return allWar(w);
  if (!w.doom && w.time >= w.doomAt) return startDoom(w, true);
  if (w.doom && !w.final) {
    for (const o of CLANS4) addHonor(w, o, -dt / 12);
    if (!unsettled(w).length) {
      // a trégua dura o mesmo que uma partida normal; o próximo Ragnarök é definitivo
      Object.assign(w, { doom: false, doomAt: w.time + RAGNAROK });
      thaw(w);
      say(w, 'truce', {});
    }
  }
  w.offers = w.offers.filter((f) => f.until > w.time && w.clans[f.from].alive);
  for (const a of CLANS4) for (const b of CLANS4) {
    if (a >= b || !w.clans[a].alive || !w.clans[b].alive) continue;
    const r = w.rel[a][b];
    if (r.warAt !== null && w.time >= r.warAt) startWar(w, r.by, r.by === a ? b : a);
    if (r.state === 'pact') for (const [x, y] of [[a, b], [b, a]]) { addHonor(w, x, dt / 40); like(w, x, y, dt / 12); }
    // a opinião volta devagar para o que a honra do outro merece
    if (r.state === 'neutral') for (const [x, y] of [[a, b], [b, a]]) like(w, x, y, Math.sign((w.clans[y].honor - 50) * 0.6 - w.opinion[x][y]) * dt / 10);
  }
}
