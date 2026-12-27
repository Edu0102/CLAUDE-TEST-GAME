import { DT, CLANS } from './config.js';
import { damage } from './sim.js';
import { foe } from './diplomacy.js';
import { spots } from './path.js';
import { ALTAR } from './towers.js';
import { setWeather, WEATHER } from './weather.js';

// Fé por clã, até max. altar e town em Fé por segundo; battle por tropa que mata ou morre; food de comida vira offer de Fé
export const FAITH = { max: 100, altar: 12 / 60, town: 2 / 60, battle: 1, food: 20, offer: 10 };
export const WARN = 3; // segundos entre o círculo no chão e o efeito
export const REST = 45; // descanso do clã entre rituais
// radius em tiles; last em segundos. As bênçãos pegam quem está na área quando o ritual cai
export const RITES = {
  odin: { name: 'Olho de Odin', cost: 25, radius: 12, last: 20, color: '#9cc7e6', hint: 'Revela a área por 20 s, inclusive tropas escondidas' },
  freyr: { name: 'Bênção de Freyr', cost: 35, radius: 6, last: 10, heal: 30, color: '#9be07a', hint: 'Cura 30 de vida das suas tropas na área, em 10 s' },
  tyr: { name: 'Fúria de Tyr', cost: 45, radius: 6, last: 20, dmg: 0.25, color: '#ff7a5c', hint: 'Suas tropas na área causam +25% de dano por 20 s' },
  thor: { name: 'Chamado de Thor', cost: 50, radius: 3, last: 60, color: '#ffe08a', hint: 'Chuva ou ventania por 60 s, para todos os clãs' },
  // exclusivos: clan é o dono
  corvo: { clan: 'corvo', name: 'Asas do Corvo', cost: 60, radius: 6, last: 0, max: 10, color: '#a9b4ff', hint: 'Leva até 10 tropas selecionadas, juntas, para uma cidade sua' },
  lobo: { clan: 'lobo', name: 'Uivo de Fenrir', cost: 50, radius: 6, last: 15, slow: 0.3, color: '#7fb4ff', hint: 'Inimigos na área ficam 30% mais lentos por 15 s' },
  urso: { clan: 'urso', name: 'Pele de Urso', cost: 50, radius: 6, last: 15, guard: 0.3, color: '#ffb94a', hint: 'Suas tropas na área sofrem 30% menos dano por 15 s' },
  serpente: { clan: 'serpente', name: 'Sopro de Jörmungandr', cost: 60, radius: 5, last: 12, dmg: 3, color: '#b26be0', hint: 'Névoa venenosa: 3 de dano por segundo nos inimigos dentro dela, por 12 s' },
};
export const ritesOf = (o) => Object.keys(RITES).filter((id) => (RITES[id].clan ?? CLANS[o].id) === CLANS[o].id);

export function initRites(w) {
  Object.assign(w, { rites: [], eyes: [], mists: [] });
  for (const c of w.clans) Object.assign(c, { faith: 0, riteAt: 0 });
  CLANS.forEach((c, o) => { if (c.devout) Object.assign(w.towers.find((t) => t.owner === o), { altar: true, level: 1, hp: ALTAR.hp }); });
}

export const altarOf = (w, o) => w.towers.find((t) => t.altar && t.owner === o && t.hp > 0);
const ready = (w, o) => altarOf(w, o)?.level > 0;
// quanto de fato entra quando o clã `o` ganha n de Fé
export const devotion = (o, n) => n * (CLANS[o].devout ?? 1);
export const faithRate = (w, o) => (ready(w, o) ? devotion(o, FAITH.altar + (w.towns.filter((t) => t.owner === o).length - 1) * FAITH.town) : 0);
export const addFaith = (w, o, n) => { const c = w.clans[o]; if (c) c.faith = Math.min(FAITH.max, c.faith + devotion(o, n)); };

// Troca comida por Fé. Devolve null ou um aviso para o jogador
export function offerFood(w, o) {
  const c = w.clans[o];
  if (!ready(w, o)) return 'Você precisa de um altar pronto';
  if (c.faith >= FAITH.max) return 'A Fé já está no máximo';
  if (c.stock.fertile < FAITH.food) return 'Comida insuficiente';
  c.stock.fertile -= FAITH.food;
  addFaith(w, o, FAITH.offer);
  return null;
}

// por que o clã não pode lançar o ritual agora, ou null
export function barred(w, o, id) {
  const c = w.clans[o];
  if (!ritesOf(o).includes(id)) return 'Este ritual é de outro clã';
  if (!ready(w, o)) return 'Você precisa de um altar pronto';
  if (w.time < c.riteAt) return `Os deuses descansam por mais ${Math.ceil(c.riteAt - w.time)} s`;
  return c.faith < RITES[id].cost ? 'Fé insuficiente' : null;
}

// arg: 'rain' ou 'wind' no Chamado de Thor, que sai do próprio altar; a cidade de destino nas Asas do Corvo
export function cast(w, o, id, x, y, arg) {
  const no = barred(w, o, id);
  if (no) return no;
  if (id === 'thor') ({ x, y } = altarOf(w, o));
  const c = w.clans[o], rite = { id, o, x, y, arg, at: w.time + WARN };
  c.faith -= RITES[id].cost;
  c.riteAt = w.time + REST;
  w.rites.push(rite);
  w.events.push({ type: 'rite', x, y, rite });
  return null;
}

// a cidade pode ter caído enquanto o círculo se fechava: aí ninguém voa
function fly(w, crew, town, o) {
  if (town?.owner !== o) return;
  const at = spots(w.map, town.region, town.tx, town.ty + 3, crew.length);
  crew.forEach((u, i) => {
    Object.assign(u, { region: town.region, x: at[i][0] + 0.5, y: at[i][1] + 0.5, order: null, queue: [], target: null });
    u.home = { x: u.x, y: u.y };
  });
  w.events.push({ type: 'flown', x: town.x, y: town.y + 3 });
}

function land(w, r) {
  const { radius, last, max } = RITES[r.id], away = (u) => Math.hypot(u.x - r.x, u.y - r.y);
  const here = w.units.filter((u) => u.type !== 'ship' && u.hp > 0 && away(u) <= radius), blessed = here.filter((u) => u.owner === r.o);
  if (r.id === 'odin') w.eyes.push({ o: r.o, x: r.x, y: r.y, radius, until: w.time + last });
  else if (r.id === 'freyr') for (const u of blessed) u.mend = w.time + last;
  else if (r.id === 'tyr') for (const u of blessed) u.fury = w.time + last;
  else if (r.id === 'lobo') { for (const u of here) if (foe(w, r.o, u.owner)) u.slow = w.time + last; }
  else if (r.id === 'urso') for (const u of blessed) u.skin = w.time + last;
  else if (r.id === 'serpente') w.mists.push({ o: r.o, x: r.x, y: r.y, radius, left: last, next: w.time + 1 });
  else if (r.id === 'corvo') fly(w, blessed.sort((a, b) => away(a) - away(b)).slice(0, max), r.arg, r.o);
  else {
    setWeather(w, WEATHER[r.arg] ? r.arg : 'rain');
    w.weather.until = w.time + last;
    w.events.push({ type: 'weather', now: w.weather.type });
  }
  w.events.push({ type: 'landed', x: r.x, y: r.y, rite: r });
}

export function tickRites(w) {
  w.clans.forEach((c, o) => { if (c.alive) c.faith = Math.min(FAITH.max, c.faith + faithRate(w, o) * DT); });
  for (const r of w.rites) if (w.time >= r.at) land(w, r);
  w.rites = w.rites.filter((r) => w.time < r.at);
  w.eyes = w.eyes.filter((e) => w.time < e.until);
  for (const m of w.mists) {
    if (w.time < m.next) continue;
    m.next++;
    m.left--;
    for (const u of w.units) if (u.type !== 'ship' && foe(w, m.o, u.owner) && Math.hypot(u.x - m.x, u.y - m.y) <= m.radius) damage(w, u, RITES.serpente.dmg, { owner: m.o });
  }
  w.mists = w.mists.filter((m) => m.left > 0);
  const { heal, last } = RITES.freyr;
  for (const u of w.units) if (u.mend > w.time && u.hp > 0) u.hp = Math.min(u.maxHp, u.hp + (heal / last) * DT);
}
export const fury = (w, u) => (u.fury > w.time ? 1 + RITES.tyr.dmg : 1);
export const drag = (w, u) => (u.slow > w.time ? 1 - RITES.lobo.slow : 1);
export const hide = (w, u) => (u.skin > w.time ? 1 - RITES.urso.guard : 1);
