import { DT } from './config.js';
import { missing, pay } from './economy.js';
import { allyOf } from './diplomacy.js';
import { tr } from './lang.js';

// Grande Salão: obra de uma Fortaleza, à vista de todos. Pronto e de pé por `hold` segundos sem fogo, dá a vitória ao dono e ao aliado dele.
// town.hall: null ou { work, hold }, os segundos que faltam na obra e, depois dela, na contagem
export const HALL = { cost: { silver: 1200 }, time: 60, hold: 300, sight: 5 };

const left = (t) => t.hall.work + t.hall.hold;
// a cidade com o Grande Salão mais perto de vencer: é contra o dono dela que os outros se juntam
export const topHall = (w) => w.towns.filter((t) => t.hall).sort((a, b) => left(a) - left(b))[0];
export const hallOf = (w, o) => w.towns.find((t) => t.hall && t.owner === o);
// o dono do Salão que ameaça o clã, ou undefined: nem o próprio nem o aliado, que vence junto
export function menace(w, me) {
  const o = topHall(w)?.owner;
  return o === me || o === undefined || allyOf(w, me) === o ? undefined : o;
}
// quem ganhou a partida: o vencedor e, no Grande Salão, o aliado dele
export const victors = (w) => (w.winner === null ? [] : [w.winner, allyOf(w, w.winner)].filter((o) => o !== undefined));

// Devolve null ou um aviso para o jogador
export function raiseHall(w, t) {
  if (t.level < 3) return tr('O Grande Salão pede uma Fortaleza', 'The Great Hall needs a Fortress');
  if (hallOf(w, t.owner)) return tr('Seu clã já tem um Grande Salão', 'Your clan already has a Great Hall');
  if (missing(w, t.owner, HALL.cost).length) return tr('Recursos insuficientes', 'Not enough resources');
  pay(w, t.owner, HALL.cost);
  t.hall = { work: HALL.time, hold: HALL.hold };
  w.events.push({ type: 'hall', now: 'work', x: t.x, y: t.y, town: t, owner: t.owner });
  return null;
}

export function fellHall(w, t, from, by) {
  if (!t.hall) return;
  t.hall = null;
  w.events.push({ type: 'hall', now: 'fell', x: t.x, y: t.y, town: t, owner: from, by });
}

export function tickHalls(w) {
  for (const t of w.towns) {
    if (!t.hall || w.winner !== null) continue;
    if (t.hall.work > 0) {
      t.hall.work = Math.max(0, t.hall.work - DT);
      if (!t.hall.work) w.events.push({ type: 'hall', now: 'done', x: t.x, y: t.y, town: t, owner: t.owner });
    // em chamas a contagem para, e volta de onde estava
    } else if (!t.fire && (t.hall.hold = Math.max(0, t.hall.hold - DT)) === 0) w.winner = t.owner;
  }
}
