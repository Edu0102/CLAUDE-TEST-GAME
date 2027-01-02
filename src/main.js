import { tr, translatePage, speak } from './lang.js';
import { WEATHER } from './weather.js';
import { settings, change, fitUi } from './settings.js';
import { DT, TILE, W, H, CLANS, playAs, clanOf, UNITS, NEUTRAL, LEVELS, GOODS, RESEARCH, techTop } from './config.js';
import {
  createWorld, setMode, tick, townsOf, orderMove, orderAttack, orderBoard, orderStop, recall, drawable, orderFormation, lengthen, moored, bound } from './sim.js';
import { orderRaid, flee, raiders, PLUNDER } from './plunder.js';
import { lengthOf, lineup } from './formation.js';
import { clearSprites } from './sprites.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { createArena } from './arena.js';
import { wear } from './themes/wear.js';
import { createSound } from './sound.js';
import { onTouch } from './touch.js';
import { wooded, orderBurn, torches } from './fire.js';
import { idx, inside, rareOf } from './map.js';
import { RARE, draw, discover, found } from './especiais.js';
import { HALL } from './hall.js';
import { testar } from './testar.js';
import { visible } from './stealth.js';
import { foe, relation, sealed, GELD } from './diplomacy.js';
import { pitch, campOf, gather, gatherFrom } from './camp.js';
import { RITES, barred, cast, altarOf } from './rituals.js';
import { STEPS, advance } from './guide.js';
import { ICE } from './ice.js';
import { JARL, jarlOf, heirIn, enthrone } from './jarl.js';
import { nameOf } from './veterans.js';
import { write, readAll, unpack, forget, shapeOf } from './partida.js';

const $ = (id) => document.getElementById(id);
translatePage();
const canvas = $('game');
const r = createRenderer(canvas, $('labels'));
const game = { w: null, sel: [], groups: {}, hover: null, clan: null, view: null, fog: null, drag: null, started: false, paused: false, frozen: false, over: false, speed: 1, attack: false, chain: false, touch: matchMedia('(pointer: coarse)').matches, showOrders: false, sound: createSound() };
window.game = game; // para depurar no console
const mouse = { x: 0, y: 0, in: false };
const keys = new Set();
let alerts = [], alertAt = 0, pings = [], lastHurt = {}, battle = -99;

const own = () => game.w.units.filter((u) => u.owner === 0);
const troopsSel = () => game.sel.filter((e) => e.kind === 'unit');

// ---------- ações ----------
const actions = {
  look: (x, y) => r.center(x, y),
  select(list) { game.sel = list; game.clan = null; game.attack = game.chain = game.drawing = false; game.rite = game.path = null; canvas.classList.remove('attack'); },
  attack() { if (!troopsSel().length) return; game.drawing = false; game.attack = true; canvas.classList.add('attack'); },
  // pilhando, o mesmo botão manda fugir; senão, o próximo toque escolhe a cidade
  raid() {
    const ships = raiders(troopsSel());
    if (ships.length) { for (const s of ships) flee(game.w, s); game.sound.play('order'); return hud.update(); }
    if (!troopsSel().some((u) => u.type !== 'ship' || u.cargo.length)) return hud.say(tr('Selecione tropas para pilhar', 'Select troops to plunder'));
    actions.dropRite();
    game.drawing = false;
    game.attack = 'raid';
    canvas.classList.add('attack');
    hud.toast(tr(`Pilhar: ${game.touch ? 'toque' : 'clique'} na cidade inimiga${game.touch ? '' : '. Botão direito cancela'}`, `Plunder: ${game.touch ? 'tap' : 'click'} the enemy town${game.touch ? '' : '. Right-click cancels'}`), { life: 4000 });
  },
  camp() {
    const no = pitch(game.w, troopsSel());
    if (no) return hud.say(no);
    const { x, y } = campOf(game.w, 0);
    r.mark(x, y, '#a9f08a');
    game.sound.play('build');
    hud.update();
  },
  gather() { game.sound.play(gather(game.w, 0) ? 'order' : 'select'); hud.update(); },
  // com uma cidade selecionada, o próximo toque marca o ponto de encontro
  rally() { game.attack = true; canvas.classList.add('attack'); },
  chain() { game.chain = !game.chain; hud.update(); },
  clear() { actions.select([]); },
  army() { actions.select(own().filter((u) => u.type !== 'ship')); game.sound.play('select'); },
  capital() {
    const t = townsOf(game.w, 0).sort((a, b) => b.level - a.level)[0];
    actions.select([t]);
    r.center(t.x, t.y);
  },
  // a bordo, vai até o drakkar que o leva
  jarl() {
    const j = jarlOf(game.w, 0), wait = heirIn(game.w, 0);
    if (!j) return hud.say(tr(`Seu clã está sem jarl${wait ? `: herdeiro em ${wait} s` : ''}`, `Your clan has no jarl${wait ? `: an heir in ${wait} s` : ''}`));
    const at = j.aboard || j;
    actions.select([at]);
    r.center(at.x, at.y);
    game.sound.play('select');
  },
  save(n) {
    const list = troopsSel();
    if (!list.length) return;
    // cada tropa fica em um grupo só: entrar em outro tira do antigo
    for (const g of Object.keys(game.groups)) game.groups[g] = game.groups[g].filter((u) => !list.includes(u));
    game.groups[n] = list;
    hud.toast(tr(`Grupo ${n} criado`, `Group ${n} created`), { life: 1800 });
  },
  group(n) {
    const group = (game.groups[n] ?? []).filter((u) => u.hp > 0 && !u.aboard);
    if (!group.length) return;
    // chamar o mesmo grupo de novo leva a câmera até ele
    if (game.sel.length === group.length && group.every((u) => game.sel.includes(u))) r.center(group[0].x, group[0].y);
    actions.select(group);
  },
  // o próximo arrastar no mapa vira a formação das tropas selecionadas
  draw() {
    if (!drawable(game.w, troopsSel())[1].length) return hud.say(tr('Selecione tropas que estejam em terra', 'Select troops that are on land'));
    actions.dropRite();
    Object.assign(game, { attack: false, drawing: true, view: null });
    canvas.classList.add('attack');
    hud.toast(tr(`Formação: arraste no mapa para traçar${game.touch ? '' : '. Botão direito cancela'}`, `Formation: drag on the map to draw it${game.touch ? '' : '. Right-click cancels'}`), { life: 4000 });
  },
  // liga ou desliga as flechas incendiárias dos arqueiros e da Guarda Skadi selecionados
  torch() {
    const bows = troopsSel().filter(torches);
    if (!bows.length) return hud.say(tr('Selecione arqueiros ou a Guarda Skadi para usar flechas incendiárias', 'Select archers or the Skadi Guard to use fire arrows'));
    const on = bows.some((u) => !u.torch);
    for (const u of bows) u.torch = on;
    game.sound.play('select');
    hud.update();
  },
  lengthen() {
    if (!troopsSel().some((u) => u.type === 'ship' && moored(game.w, u))) return hud.say(tr('Leve o drakkar a um porto seu ou de clã com pacto', 'Take the longship to a port of yours or of a clan you have a pact with'));
    if (!lengthen(game.w, troopsSel())) return hud.say(tr('Falta madeira', 'Not enough timber'));
    game.sound.play('select');
    hud.update();
  },
  stop() { orderStop(troopsSel()); game.sound.play('order'); },
  view(v) { actions.dropRite(); game.view = game.view === v ? null : v; hud.update(); game.sound.play('select'); },
  // Thor sai do altar na hora; os outros esperam o lugar no mapa
  rite(id, sky) {
    const no = barred(game.w, 0, id);
    if (no) return hud.say(no);
    if (id === 'corvo' && !crewAt()) return hud.say(tr('Selecione antes as tropas que vão voar', 'First select the troops that will fly'));
    game.view = null;
    if (sky) { cast(game.w, 0, id, 0, 0, sky); const { x, y } = altarOf(game.w, 0); return r.center(x, y); }
    game.attack = game.drawing = false;
    game.rite = id;
    canvas.classList.add('attack');
    hud.toast(tr(`${RITES[id].name}: ${game.touch ? 'toque' : 'clique'} ${id === 'corvo' ? 'na cidade sua de destino' : 'no lugar'}${game.touch ? '' : '. Botão direito cancela'}`, `${RITES[id].name}: ${game.touch ? 'tap' : 'click'} ${id === 'corvo' ? 'the town of yours they will fly to' : 'the spot'}${game.touch ? '' : '. Right-click cancels'}`), { color: RITES[id].color, life: 4000 });
  },
  rites() { actions.view('rites'); },
  dropRite() { game.rite = null; canvas.classList.toggle('attack', game.attack); },
  recall() {
    // as selecionadas ou, sem seleção de tropas, o exército inteiro
    const { n, stuck } = recall(game.w, troopsSel().length ? troopsSel() : own());
    if (!n) return hud.say(tr('Nenhuma tropa para recolher', 'No troops to recall'));
    if (stuck < n) hud.toast(tr(`${n - stuck} ${n - stuck === 1 ? 'tropa volta' : 'tropas voltam'} para as cidades`, `${n - stuck} ${n - stuck === 1 ? 'troop returns' : 'troops return'} to your towns`), { life: 3500 });
    if (stuck) hud.say(tr(`${stuck} sem drakkar para voltar`, `${stuck} without a longship to return on`));
    game.sound.play('order');
  },
  speed() { game.speed = game.speed === 1 ? 2 : game.speed === 2 ? 3 : 1; },
  mute() { game.sound.toggleMute(); },
  set(key, value) {
    change(key, value);
    if (key === 'ui') scale(); else if (key === 'theme') wear(value).catch(console.error); else if (key !== 'blood') game.sound.mix();
  },
  // as tabelas do jogo nascem em um idioma só: a página recarrega, e a partida fica em Continuar.
  // Sem conseguir salvar, nada muda e devolve false
  async speak(lang) { const ok = await save(); if (ok) speak(lang); return ok; },
  // com as configurações abertas o som toca mesmo na pausa, para ouvir o volume escolhido
  configuring(open) { game.sound.setPaused(!open && game.paused); },
  // o menu da partida, no botão de três barras
  pause() {
    if (!game.started || game.over) return;
    game.paused = !game.paused;
    game.sound.setPaused(game.paused);
    if (!game.paused) return hud.hide();
    save();
    hud.pause(actions.pause);
    showSlots();
  },
  // a pausa do jogador: o mundo para, mas a câmera, a seleção e as ordens seguem valendo
  freeze(on = !game.frozen) {
    if (on && !live()) return;
    game.frozen = on;
    document.body.classList.toggle('frozen', on);
    $('freeze').classList.toggle('on', on);
    $('freeze').setAttribute('aria-pressed', on);
  },
  // guarda à mão no espaço n
  store(n) { save(n).then(showSlots); },
  menu() {
    save();
    Object.assign(game, { started: false, paused: false, over: false, view: null });
    game.sound.setPaused(false);
    game.sound.setMood('calm');
    newWorld(anySeed());
    title();
  },
  idleTroops: () => own().filter((u) => u.type !== 'ship' && !u.order && !u.target && ![...townsOf(game.w, 0), campOf(game.w, 0)].some((t) => t && Math.hypot(t.x - u.x, t.y - u.y) < 12)),
  idle() {
    const list = actions.idleTroops();
    if (!list.length) return;
    // passa para o próximo bando, não para o próximo homem
    const from = game.sel[0]?.id ?? 0;
    const lead = list.find((u) => u.id > from && !game.sel.includes(u)) ?? list[0];
    actions.select(list.filter((u) => Math.hypot(u.x - lead.x, u.y - lead.y) < 9));
    r.center(lead.x, lead.y);
  },
};
const hud = createHud(game, actions), arena = createArena(game);

function alertAtPlace(text, x, y, color) {
  hud.toast(text, { x, y, color });
  alerts = [[x, y], ...alerts].slice(0, 6);
  alertAt = 0;
  pings.push({ x, y, until: performance.now() + 5000 });
}

// ---------- alvo sob o mouse ----------
function pick(x, y, prefer, folk = false) {
  let best = null, bd = Infinity;
  // cidadão só serve de alvo, e só em guerra
  // dedo é menos preciso que mouse: com o mapa afastado, o alvo nunca fica menor que 44 px
  const reach = game.touch ? Math.max(1, 22 / (0.95 * TILE * r.view.zoom)) : 1;
  let near = false;
  const targets = folk ? game.w.folk.filter((f) => !f.aboard && foe(game.w, 0, f.owner)) : [];
  for (const u of [...game.w.units, ...targets]) {
    if (game.fog ? !game.fog.shows(u) : !visible(0, u)) continue;
    const ship = u.type === 'ship';
    const d = Math.hypot(u.x - x, u.y - (ship ? 0.9 : 0.5) - y) / (ship ? 1.9 : 0.95);
    if (d > reach) continue;
    const score = d / reach + (prefer(u) ? 0 : 2);
    if (score < bd) { bd = score; best = u; near = d <= 1; }
  }
  if (best && near) return best;
  // base vazia só interessa ao dono da cidade
  const tower = game.w.towers.find((t) => { const s = game.fog ? game.fog.look(t) : t; return s && (s.hp > 0 || t.owner === 0) && Math.abs(t.x - x) < 1.2 && y > t.y - (s.hp > 0 ? 3.4 : 1.2) && y < t.y + 1.2; });
  const camp = (game.fog ? game.fog.camps() : game.w.camps).find((c) => Math.abs(c.x - x) < 1.6 && y > c.y - 2 && y < c.y + 1.2);
  return tower ?? camp?.real ?? camp ?? game.w.towns.find((t) => (!game.fog || game.fog.look(t)) && Math.abs(t.x - x) < 1.7 && y > t.y - 2.8 && y < t.y + 1.7) ?? best;
}

const BOUND = tr('Tropas que vão embarcar não recebem outro passo', 'Troops about to board cannot take another step');
function command(x, y, queue, attack) {
  const { w, sound } = game;
  const town = game.sel[0]?.kind === 'town' ? game.sel[0] : null;
  if (town) {
    if (town.owner !== 0) return;
    const camp = pick(x, y, () => false);
    if (camp?.kind === 'camp' && camp.owner === 0) gatherFrom(town, camp); else town.rally = { x, y };
    r.mark(x, y, '#fff0b8');
    sound.play('order');
    return;
  }
  const units = troopsSel();
  if (!units.length) return;
  if (queue && bound(units)) return hud.say(BOUND);
  if (game.attack === 'raid') {
    // tocar em uma casa ou torre também vale: fica a cidade mais próxima que o jogador conhece
    const far = (t) => Math.hypot(t.x - x, t.y - y);
    const prey = w.towns.filter((t) => far(t) < 8 && (!game.fog || game.fog.look(t))).sort((a, b) => far(a) - far(b))[0];
    const no = prey ? orderRaid(w, units, prey, queue) : tr('Escolha uma cidade inimiga', 'Choose an enemy town');
    if (prey) r.mark(prey.x, prey.y, '#ffd36b');
    if (no) hud.say(no); else sound.play('order');
    return;
  }
  const t = pick(x, y, (u) => u.owner !== 0 || u.type === 'ship', true);
  // Avançar em uma árvore com o fogo ligado: os arqueiros a acendem, e as outras tropas ficam longe das chamas
  const tree = attack && !t && inside(x, y) && units.some((u) => u.type === 'bow' && u.torch) ? r.treeAt(x, y) ?? idx(x | 0, y | 0) : -1;
  if (tree >= 0 && wooded(w, tree)) {
    const no = orderBurn(w, units, tree % W, tree / W, queue);
    if (no) return hud.say(no);
    r.mark(x, y, '#ff9a3d');
    sound.play('order');
    return;
  }
  let err, color = '#a9f08a';
  if (t && t.owner > 0 && !foe(w, 0, t.owner) && !attack) {
    // clique distraído não pode começar uma guerra
    return hud.say(tr(`${relation(w, 0, t.owner).ally ? 'Vocês são aliados' : relation(w, 0, t.owner).state === 'pact' ? 'Vocês têm um pacto' : 'Vocês não estão em guerra'} com o ${clanOf(t.owner).name}. ${game.touch ? 'Use Avançar e toque' : 'Use A e clique'} para atacar sem aviso`, `${relation(w, 0, t.owner).ally ? 'You are allied' : relation(w, 0, t.owner).state === 'pact' ? 'You have a pact' : 'You are not at war'} with the ${clanOf(t.owner).name}. ${game.touch ? 'Use Advance and tap' : 'Press A and click'} to attack without warning`));
  }
  if (t && t.owner !== 0 && t.hp > 0) { err = orderAttack(w, units, t, queue); color = '#ff7a5c'; }
  else if (t?.type === 'ship' && units.some((u) => u.type !== 'ship')) err = orderBoard(w, units, t, null, queue);
  else { err = orderMove(w, units, ...(t?.type === 'ship' ? [t.x, t.y] : [x, y]), { attack, queue }); if (attack) color = '#ff7a5c'; }
  r.mark(t ? t.x : x, t ? t.y : y, color);
  if (err) hud.say(err); else sound.play('order');
}

// centro das Asas do Corvo: a tropa selecionada com mais companheiras selecionadas em volta
function crewAt() {
  const list = troopsSel().filter((u) => u.type !== 'ship' && u.hp > 0), { radius } = RITES.corvo;
  const pals = (u) => list.filter((v) => Math.hypot(u.x - v.x, u.y - v.y) <= radius).length;
  return list.length ? list.reduce((a, b) => (pals(b) > pals(a) ? b : a)) : null;
}
function castAt(x, y) {
  let to;
  if (game.rite === 'corvo') {
    // folga grande: no minimapa do celular 4 tiles são poucos pixels
    const far = (t) => Math.hypot(t.x - x, t.y - y);
    to = townsOf(game.w, 0).filter((t) => far(t) < 10).sort((a, b) => far(a) - far(b))[0];
    if (!to) return hud.say(tr('Escolha uma cidade sua como destino', 'Choose one of your towns as the destination'));
    const from = crewAt();
    if (!from) { actions.dropRite(); return hud.say(tr('Selecione antes as tropas que vão voar', 'First select the troops that will fly')); }
    ({ x, y } = from);
  }
  const err = cast(game.w, 0, game.rite, x, y, to);
  actions.dropRite();
  if (err) hud.say(err);
}

// ---------- formação desenhada ----------
const drawStart = (sx, sy) => { game.path = [r.toTile(sx, sy)]; };
function drawMove(sx, sy) {
  const p = r.toTile(sx, sy), last = game.path.at(-1);
  if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.4) game.path.push(p);
}
const drawCancel = () => { game.path = null; };
function drawEnd(queue) {
  const { path } = game;
  game.path = null;
  if (!path) return;
  const err = queue && bound(troopsSel()) ? BOUND : orderFormation(game.w, troopsSel(), path, queue);
  if (err) hud.say(err); else game.sound.play('order');
  // só um toque, sem arrastar, ou encadeando: continua no modo de desenho
  if (lengthOf(path) >= 1 && !queue) actions.select(game.sel);
}

// ---------- mouse ----------
const tileAt = (e) => r.toTile(e.clientX, e.clientY);
let pan = null, glide = null, lastClick = { t: 0, id: 0 };

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// tamanho da interface; as classes trocam o topo para a versão compacta conforme o espaço que sobra
function scale() {
  game.ui = fitUi(settings.ui, innerWidth, innerHeight);
  const root = document.documentElement, room = innerWidth / game.ui;
  root.style.setProperty('--ui', game.ui);
  root.classList.toggle('slim', room <= 1180);
  root.classList.toggle('tiny', room <= 900);
}
addEventListener('resize', scale);
scale();
const live = () => game.started && !game.paused && !game.over;
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' || !live()) return;
  canvas.setPointerCapture(e.pointerId);
  const [x, y] = tileAt(e);
  if (e.button === 1) { e.preventDefault(); pan = { x: e.clientX, y: e.clientY }; }
  if (game.rite && e.button !== 1) { if (e.button) actions.dropRite(); else castAt(x, y); return; }
  if (game.drawing && e.button !== 1) { if (e.button) actions.select(game.sel); else drawStart(e.clientX, e.clientY); return; }
  if (e.button === 2) { if (game.attack) actions.select(game.sel); else command(x, y, e.shiftKey, false); }
  if (e.button === 0) {
    if (game.attack) { command(x, y, e.shiftKey, true); if (!e.shiftKey) actions.select(game.sel); } else game.drag = { x0: x, y0: y, x1: x, y1: y, sx: e.clientX, sy: e.clientY, live: false };
  }
});
addEventListener('pointermove', (e) => {
  Object.assign(mouse, { x: e.clientX, y: e.clientY, in: e.pointerType !== 'touch', over: e.target === canvas });
  if (pan) {
    r.view.x -= (e.clientX - pan.x) / r.view.zoom;
    r.view.y -= (e.clientY - pan.y) / r.view.zoom;
    pan = { x: e.clientX, y: e.clientY };
    r.clamp();
  }
  if (game.path) drawMove(e.clientX, e.clientY);
  if (game.drag && Math.hypot(e.clientX - game.drag.sx, e.clientY - game.drag.sy) > 5) game.drag.live = true;
});
document.documentElement.addEventListener('pointerleave', () => { mouse.in = false; });
addEventListener('pointercancel', () => { pan = null; game.drag = null; game.path = null; });
// seleciona o que está na caixa que começou em d e terminou em x, y
function boxSelect(d, x, y, keep = []) {
  const [x0, x1] = [Math.min(d.x0, x), Math.max(d.x0, x)], [y0, y1] = [Math.min(d.y0, y), Math.max(d.y0, y)];
  const hit = own().filter((u) => u.x > x0 - 0.3 && u.x < x1 + 0.3 && u.y > y0 && u.y - 0.9 < y1);
  // drakkar é apoio: na caixa, só entra quando não há tropas
  const men = hit.filter((u) => u.type !== 'ship');
  actions.select([...new Set([...keep, ...(men.length ? men : hit)])]);
}
// clique ou toque em t; duas vezes seleciona todas do mesmo tipo na tela
function pickSelect(t, stamp, keep = [], add = false) {
  const twice = t && t.id === lastClick.id && stamp - lastClick.t < 350;
  lastClick = { t: stamp, id: t?.id };
  if (t?.kind === 'unit' && t.owner === 0) {
    if (twice) actions.select([...new Set([...keep, ...own().filter((u) => u.type === t.type && r.seen(u.x, u.y, 0))])]);
    else actions.select(keep.includes(t) ? keep.filter((u) => u !== t) : [...keep, t]);
  } else if (t?.kind === 'town' || t?.kind === 'tower' || t?.kind === 'camp') actions.select([t]);
  else if (!add) actions.select([]);
}
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') return;
  if (e.button === 1) pan = null;
  if (game.path && e.button === 0) return drawEnd(e.shiftKey);
  if (e.button !== 0 || !game.drag) return;
  const d = game.drag;
  game.drag = null;
  const [x, y] = tileAt(e);
  const keep = e.shiftKey ? troopsSel() : [];
  if (d.live) boxSelect(d, x, y, keep); else pickSelect(pick(x, y, (u) => u.owner === 0), e.timeStamp, keep, e.shiftKey);
  if (game.sel.length) game.sound.play('select');
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); r.zoomTo(Math.round(r.view.zoom) + (e.deltaY < 0 ? 1 : -1), e.clientX, e.clientY); }, { passive: false });

// ---------- toque ----------
// a interface segue o último aparelho usado: dedo ou mouse
const setTouch = (on) => { game.touch = on; document.body.classList.toggle('touch', on); };
setTouch(game.touch);
addEventListener('pointerdown', (e) => { glide = null; setTouch(e.pointerType === 'touch'); }, true);
onTouch(canvas, {
  ready: live,
  drawing: () => game.drawing,
  drawStart,
  drawCancel,
  drawEnd: () => drawEnd(game.chain),
  pan(dx, dy) { r.view.x -= dx / r.view.zoom; r.view.y -= dy / r.view.zoom; r.clamp(); },
  zoom: (k, x, y) => r.zoomTo(r.view.zoom * k, x, y),
  // ao soltar a pinça perto de um zoom que cabe certo nos pixels da tela, encaixa nele: o desenho fica mais nítido
  zoomEnd(x, y) {
    const z = r.view.zoom, crisp = Math.round(z * devicePixelRatio) / devicePixelRatio;
    if (Math.abs(crisp - z) < z * 0.05) r.zoomTo(crisp, x, y);
  },
  fling(vx, vy) { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) glide = { vx, vy }; },
  boxStart(sx, sy) {
    const [x, y] = r.toTile(sx, sy);
    Object.assign(mouse, { x: sx, y: sy });
    game.drag = { x0: x, y0: y, x1: x, y1: y, sx, sy, live: true };
    navigator.vibrate?.(15);
  },
  boxCancel() { game.drag = null; },
  boxEnd(sx, sy) {
    if (!game.drag) return;
    boxSelect(game.drag, ...r.toTile(sx, sy));
    game.drag = null;
    if (game.sel.length) game.sound.play('select');
  },
  tap(sx, sy, stamp) {
    const [x, y] = r.toTile(sx, sy), troops = troopsSel();
    if (game.rite) return castAt(x, y);
    if (game.attack) { command(x, y, game.chain, true); if (!game.chain) actions.select(game.sel); return; }
    if (troops.length) {
      const t = pick(x, y, (u) => u.owner !== 0, true);
      if (!t || t.owner !== 0 || (t.type === 'ship' && troops.some((u) => u.type !== 'ship'))) return command(x, y, game.chain, false);
    }
    pickSelect(pick(x, y, (u) => u.owner === 0), stamp);
    if (game.sel.length) game.sound.play('select');
  },
});

const mini = $('mini');
const miniAt = (e) => { const b = mini.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H]; };
mini.addEventListener('contextmenu', (e) => e.preventDefault());
mini.addEventListener('pointerdown', (e) => {
  const [x, y] = miniAt(e);
  mini.setPointerCapture(e.pointerId);
  if (game.rite && !e.button) return castAt(x, y);
  if (e.button === 2) command(x, y, e.shiftKey, false);
  else if (game.attack) { command(x, y, e.shiftKey, true); actions.select(game.sel); } else r.center(x, y);
});
mini.addEventListener('pointermove', (e) => { if (e.buttons & 1) r.center(...miniAt(e)); });

// ---------- teclado ----------
addEventListener('keydown', (e) => {
  if (e.key === 'Shift') game.showOrders = true;
  if (!game.started || game.over || game.w.duel || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyO' && !e.repeat) return actions.pause();
  if (e.code === 'KeyM' && !e.repeat) return actions.mute();
  if (game.paused) { if (e.key === 'Escape') actions.pause(); return; }
  if (e.code.startsWith('Arrow')) { keys.add(e.code); e.preventDefault(); return; }
  if (e.repeat) return;
  const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
  if (digit) {
    if (e.shiftKey) actions.save(digit); else actions.group(digit);
    return;
  }
  const hire = { KeyQ: 'axe', KeyW: 'spear', KeyE: 'bow', KeyZ: 'dane', KeyN: 'shield', KeyU: 'skadi', KeyR: 'ship' }[e.code];
  if (hire) return hud.hire(hire);
  if (e.code === 'KeyP') actions.freeze();
  else if (e.code === 'KeyA') actions.attack();
  else if (e.code === 'KeyD') actions.draw();
  else if (e.code === 'KeyS') actions.stop();
  else if (e.code === 'KeyI') actions.torch();
  else if (e.code === 'KeyL') actions.raid();
  else if (e.code === 'KeyK') actions.camp();
  else if (e.code === 'KeyG') actions.recall();
  else if (e.code === 'KeyT') actions.view('train');
  else if (e.code === 'KeyC') actions.view('clans');
  else if (e.code === 'KeyX') actions.view('goods');
  else if (e.code === 'KeyB') actions.view('rites');
  else if (e.code === 'KeyV') actions.speed();
  else if (e.code === 'KeyF') actions.army();
  else if (e.code === 'KeyH') actions.capital();
  else if (e.code === 'KeyJ') actions.jarl();
  else if (e.code === 'Period') actions.idle();
  else if (e.code === 'Space') {
    e.preventDefault();
    if (alerts.length) r.center(...alerts[alertAt++ % alerts.length]);
  } else if (e.key === 'Escape' && game.rite) actions.dropRite();
  else if (e.key === 'Escape' && game.view && !game.attack && !game.drawing) actions.view(null);
  else if (e.key === 'Escape') actions.select(game.attack || game.drawing ? game.sel : []);
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.key === 'Shift') game.showOrders = false; });
addEventListener('blur', () => { keys.clear(); mouse.in = false; game.showOrders = false; });
addEventListener('resize', r.resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
document.addEventListener('visibilitychange', () => game.sound.setPaused(document.hidden || game.paused));
addEventListener('pointerdown', () => game.sound.unlock());
addEventListener('keydown', () => game.sound.unlock());

// ---------- eventos da simulação ----------
const TAUNTS = {
  agressivo: (t) => tr(`"${t} vai queimar hoje!"`, `"${t} burns today!"`),
  expansionista: (t) => tr(`"${t} ficará melhor sob nossa bandeira."`, `"${t} will do better under our banner."`),
  defensivo: (t) => tr(`"Cansamos de esperar. ${t} é nossa."`, `"We are tired of waiting. ${t} is ours."`),
};
const who = (i) => (i === 0 ? tr('Você', 'You') : clanOf(i).name);
const pair = (e) => (e.a === 0 || e.b === 0 ? tr(`Você e o ${clanOf(e.a || e.b).name}`, `You and the ${clanOf(e.a || e.b).name}`) : tr(`${who(e.a)} e ${who(e.b)}`, `${who(e.a)} and ${who(e.b)}`));
const NEWS = {
  declare: (e) => (e.b === 0 ? tr(`${who(e.a)} declarou guerra a você: 20 segundos para se preparar`, `${who(e.a)} declared war on you: 20 seconds to get ready`) : tr(`${who(e.a)} declarou guerra ao ${who(e.b)}`, `${who(e.a)} declared war on the ${who(e.b)}`)),
  surprise: (e) => (e.b === 0 ? tr(`${who(e.a)} atacou você sem aviso`, `${who(e.a)} attacked you without warning`) : tr(`${who(e.a)} atacou o ${who(e.b)} sem aviso e perdeu honra`, `${who(e.a)} attacked the ${who(e.b)} without warning and lost honor`)),
  war: (e) => (e.a === 0 || e.b === 0 ? tr(`A guerra com o ${clanOf(e.a || e.b).name} começou`, `The war with the ${clanOf(e.a || e.b).name} has begun`) : null),
  betray: (e) => (e.b === 0 ? tr(`${who(e.a)} rompeu ${e.truce ? 'a trégua' : 'o pacto'} com você`, `${who(e.a)} broke the ${e.truce ? 'truce' : 'pact'} with you`) : tr(`${who(e.a)} rompeu ${e.truce ? 'a trégua' : 'o pacto'} com o ${who(e.b)} e perdeu honra`, `${who(e.a)} broke the ${e.truce ? 'truce' : 'pact'} with the ${who(e.b)} and lost honor`)),
  peace: (e) => tr(`${pair(e)} fizeram as pazes`, `${pair(e)} made peace`),
  pact: (e) => tr(`${pair(e)} firmaram um pacto`, `${pair(e)} made a pact`),
  ally: (e) => tr(`${pair(e)} agora são aliados: a guerra de um é a do outro`, `${pair(e)} are now allies: a war for one is a war for both`),
  join: (e) => (e.a === 0 ? tr(`Você entra na guerra contra o ${who(e.b)} em 20 segundos, ao lado do ${who(e.ally)}`, `You join the war against the ${who(e.b)} in 20 seconds, alongside the ${who(e.ally)}`) : tr(`${who(e.a)} entra na guerra contra ${e.b === 0 ? 'você' : `o ${who(e.b)}`} em 20 segundos, ao lado ${e.ally === 0 ? 'de você' : `do ${who(e.ally)}`}`, `${who(e.a)} joins the war against ${e.b === 0 ? 'you' : `the ${who(e.b)}`} in 20 seconds, alongside ${e.ally === 0 ? 'you' : `the ${who(e.ally)}`}`)),
  refuse: (e) => (e.a === 0 ? tr(`${who(e.b)} recusou sua proposta`, `${who(e.b)} turned down your offer`) : null),
  tribute: (e) => (e.b === 0 ? tr(`${who(e.a)} enviou tributo a você`, `${who(e.a)} sent you tribute`) : e.a === 0 ? tr(`${who(e.b)} recebeu seu tributo`, `${who(e.b)} received your tribute`) : null),
  geld: (e) => tr(`${who(e.a)} pagou ${e.m} de prata ${e.b === 0 ? 'a você' : `ao ${who(e.b)}`} por uma trégua de ${GELD.truce / 60} minutos`, `${who(e.a)} paid ${e.b === 0 ? 'you' : `the ${who(e.b)}`} ${e.m} silver for a ${GELD.truce / 60}-minute truce`),
  // quem recusa entre dois rivais não vira notícia
  holmgang: (e) => (e.now === 'refused' ? (e.a === 0 ? tr(`${who(e.b)} recusou o holmgang`, `${who(e.b)} refused the holmgang`) : e.b === 0 ? tr('Você recusou o holmgang', 'You refused the holmgang') : null)
    : e.now === 'begin' ? null : `${e.a === 0 ? tr(`Seu jarl venceu o do ${who(e.b)} no holmgang`, `Your jarl beat the ${who(e.b)} jarl in holmgang`) : tr(`O jarl do ${who(e.a)} venceu ${e.b === 0 ? 'o seu' : `o do ${who(e.b)}`} no holmgang`, `The ${who(e.a)} jarl beat ${e.b === 0 ? 'yours' : `the ${who(e.b)} jarl`} in holmgang`)}${e.doom ? '' : tr(': trégua', ': truce')}`),
  offer: (e) => (e.b === 0 ? '' : null),
  trade: (e) => {
    if (e.a !== 0 && e.b !== 0) return null;
    const [out, got] = [tr(`${e.n} de ${GOODS[e.give].toLowerCase()}`, `${e.n} ${GOODS[e.give].toLowerCase()}`), tr(`${e.m} de ${GOODS[e.get].toLowerCase()}`, `${e.m} ${GOODS[e.get].toLowerCase()}`)];
    return tr(`Troca com o ${clanOf(e.a || e.b).name}: você entregou ${e.a === 0 ? out : got} e recebeu ${e.a === 0 ? got : out}`, `Trade with the ${clanOf(e.a || e.b).name}: you gave ${e.a === 0 ? out : got} and received ${e.a === 0 ? got : out}`);
  },
};
function onEvent(e) {
  const { sound, w } = game;
  r.onEvent(e);
  const [cx, cy] = [(r.view.x + r.view.w / 2) / TILE, (r.view.y + r.view.h / 2) / TILE];
  const hidden = game.fog && e.x !== undefined && !game.fog.sees(e.x, e.y);
  const near = e.x !== undefined && r.seen(e.x, e.y, 0) && !hidden;
  const local = (name, v = 1) => near && sound.play(name, v, Math.max(-1, Math.min(1, (e.x - cx) / 25)));
  if (e.type === 'arrow') local('arrow', 0.5);
  else if (e.type === 'splash') local('splash', 0.7);
  else if (e.type === 'death') local('death', 0.7);
  else if (e.type === 'slain') local('death', 0.4);
  else if (e.type === 'hit') {
    local('hit', 0.6);
    if (e.from.fire || e.from.ice || (e.target.owner !== 0 && e.from.owner !== 0)) return;
    battle = w.time;
    if (e.target.owner !== 0) return;
    const town = e.target.kind === 'hut' ? e.target.town : ['town', 'tower', 'camp'].includes(e.target.kind) ? e.target : null;
    const slot = town?.id ?? (e.target.kind === 'folk' ? 'folk' : 'troops');
    const quietFor = w.time - (lastHurt[slot] ?? -99);
    lastHurt[slot] = w.time;
    if (quietFor < 15 || (near && !town)) return;
    alertAtPlace(town ? (town.kind === 'camp' ? tr('Seu acampamento de guerra está sob ataque', 'Your war camp is under attack') : town.kind === 'tower' ? tr(`${town.altar ? 'Altar' : 'Torre'} de ${town.town.name} sob ataque`, `${town.town.name} ${town.altar ? 'altar' : 'tower'} under attack`) : tr(`${town.name} está sob ataque`, `${town.name} is under attack`)) : e.target.kind === 'folk' ? tr(`Cidadãos de ${e.target.town.name} sob ataque`, `Citizens of ${e.target.town.name} under attack`) : e.target.type === 'ship' ? tr('Drakkar sob ataque', 'Longship under attack') : tr('Tropas sob ataque', 'Troops under attack'), e.x, e.y, '#ff5b45');
    sound.play('horn');
  } else if (e.type === 'blaze') {
    local('blaze', 0.8);
    const t = e.target, slot = 'fogo' + t.id, quietFor = w.time - (lastHurt[slot] ?? -99);
    if (t.owner !== 0 || quietFor < 15) return;
    lastHurt[slot] = w.time;
    alertAtPlace(t.type === 'ship' ? tr(`Drakkar em chamas: ${t.cargo.length ? 'as tropas a bordo apagam o fogo, mas se queimam' : 'sem tropas a bordo, o fogo dura mais'}`, `Longship on fire: ${t.cargo.length ? 'the troops aboard put it out but get burned' : 'with no troops aboard, it burns longer'}`) : t.kind === 'camp' ? tr('Acampamento de guerra em chamas: leve tropas para apagar', 'War camp on fire: bring troops to put it out') : tr(`${t.kind === 'town' ? t.name : `${t.altar ? 'Altar' : 'Torre'} de ${t.town.name}`} em chamas: leve tropas para apagar`, `${t.kind === 'town' ? t.name : `${t.town.name} ${t.altar ? 'altar' : 'tower'}`} on fire: bring troops to put it out`), e.x, e.y, '#ff9a3d');
  } else if (e.type === 'panic') {
    local('blaze', 0.4);
    if (e.unit.owner !== 0 || w.time - (lastHurt.panic ?? -99) < 15) return;
    lastHurt.panic = w.time;
    alertAtPlace(tr('Tropas em chamas entraram em pânico: afaste as outras do fogo', 'Burning troops are panicking: move the others away from the fire'), e.x, e.y, '#ff9a3d');
  } else if (e.type === 'levelup' && e.town.owner === 0) {
    hud.toast(tr(`${e.town.name} cresceu: agora é ${LEVELS[e.town.level].name}`, `${e.town.name} has grown: it is now a ${LEVELS[e.town.level].name}`), { x: e.x, y: e.y, color: '#f0c463' });
    sound.play('levelup');
  } else if (e.type === 'tower' && e.tower.owner === 0) {
    hud.toast(e.tower.altar ? tr(`Altar de ${e.tower.town.name} pronto: a Fé começa a crescer`, `${e.tower.town.name} altar finished: Faith starts to grow`) : tr(`Torre de ${e.tower.town.name} pronta: nível ${e.tower.level}`, `${e.tower.town.name} tower finished: level ${e.tower.level}`), { x: e.x, y: e.y, color: '#f0c463' });
    sound.play('levelup');
  } else if (e.type === 'camp') {
    const { owner } = e.camp;
    if (owner === 0 && e.now === 'up') { hud.toast(tr('Acampamento de guerra pronto: as tropas se curam em volta dele', 'War camp ready: troops heal around it'), { x: e.x, y: e.y, color: '#f0c463' }); sound.play('levelup'); }
    else if (owner === 0) { alertAtPlace(tr('Seu acampamento de guerra foi destruído', 'Your war camp was destroyed'), e.x, e.y, '#ff5b45'); sound.play('lost'); }
    else if (e.by === 0) { hud.toast(tr(`Acampamento de guerra do ${clanOf(owner).name} destruído`, `${clanOf(owner).name} war camp destroyed`), { x: e.x, y: e.y, color: clanOf(owner).color }); sound.play('capture'); }
    else local(e.now === 'up' ? 'build' : 'death', 0.7);
  } else if (e.type === 'razed') {
    if (e.tower.owner === 0 && e.by !== 0) alertAtPlace(e.altar ? tr(`Altar de ${e.tower.town.name} destruído: metade da Fé se foi`, `${e.tower.town.name} altar destroyed: half of your Faith is gone`) : tr(`Torre de ${e.tower.town.name} destruída`, `${e.tower.town.name} tower destroyed`), e.x, e.y, '#ff5b45');
    local('death', 1);
  } else if (e.type === 'raid') {
    if (e.town.owner !== 0) return;
    alertAtPlace(tr(`${clanOf(e.by).name} veio pilhar ${e.town.name}`, `${clanOf(e.by).name} has come to plunder ${e.town.name}`), e.x, e.y, clanOf(e.by).color);
    sound.play('horn');
  } else if (e.type === 'halt') {
    if (e.owner === 0) alertAtPlace(e.why, e.x, e.y, '#ff8a72');
  } else if (e.type === 'wreck') local('death', 1);
  else if (e.type === 'stow') local('build', 0.5);
  else if (e.type === 'chest') {
    if (e.from === 0) alertAtPlace(tr(`Seu drakkar afundou com ${e.n} de prata: ela boia por ${PLUNDER.float} segundos`, `Your longship sank with ${e.n} silver: it floats for ${PLUNDER.float} seconds`), e.x, e.y, '#ff5b45');
    else if (!hidden) hud.toast(tr(`${e.n} de prata boiando no mar`, `${e.n} silver floating at sea`), { x: e.x, y: e.y, color: '#ffd36b' });
  } else if (e.type === 'spoils') {
    if (e.by === 0) { hud.toast(tr(`+${e.n} de prata ${e.robbed === 0 ? 'recuperada' : 'da pilhagem'}`, `+${e.n} silver ${e.robbed === 0 ? 'recovered' : 'plundered'}`), { x: e.x, y: e.y, color: '#f0c463' }); sound.play('capture'); }
    else if (e.robbed === 0) hud.toast(tr(`${clanOf(e.by).name} levou ${e.n} da sua prata`, `${clanOf(e.by).name} took ${e.n} of your silver`), { color: clanOf(e.by).color });
  } else if (e.type === 'escape') {
    if (e.robbed === 0) alertAtPlace(tr(`O drakkar do ${clanOf(e.by).name} foge com ${e.n} da sua prata: afunde-o`, `A ${clanOf(e.by).name} longship is fleeing with ${e.n} of your silver: sink it`), e.x, e.y, clanOf(e.by).color);
  } else if (e.type === 'rite') {
    const { o, id } = e.rite;
    if (o === 0) sound.play('levelup');
    else if (!hidden && townsOf(w, 0).some((t) => Math.hypot(t.x - e.x, t.y - e.y) < 14)) alertAtPlace(tr(`${clanOf(o).name} invoca ${RITES[id].name}`, `${clanOf(o).name} invokes ${RITES[id].name}`), e.x, e.y, clanOf(o).color);
    else local('horn', 0.5);
  } else if (e.type === 'trained' && e.unit.owner === 0) {
    sound.play('build', 0.6);
    if (e.unit.type === 'ship') hud.toast(tr(`${UNITS.ship.name} pronto em ${e.town.name}`, `${UNITS.ship.name} ready in ${e.town.name}`), { x: e.x, y: e.y });
  } else if (e.type === 'capture') {
    if (e.by === 0) { hud.toast(tr(`${e.town.name} é sua`, `${e.town.name} is yours`), { x: e.x, y: e.y, color: clanOf(0).color }); sound.play('capture'); }
    else if (e.from === 0) { alertAtPlace(tr(`${e.town.name} caiu para o ${clanOf(e.by).name}`, `${e.town.name} fell to the ${clanOf(e.by).name}`), e.x, e.y, clanOf(e.by).color); sound.play('lost'); }
    else if (e.from !== NEUTRAL && !hidden) hud.toast(tr(`${clanOf(e.by).name} tomou ${e.town.name} do ${clanOf(e.from).name}`, `${clanOf(e.by).name} captured ${e.town.name} from the ${clanOf(e.from).name}`), { x: e.x, y: e.y, color: clanOf(e.by).color });
  } else if (e.type === 'warn' && e.town.owner === 0) {
    hud.toast(`${clanOf(e.clan).name}: ${TAUNTS[w.clans[e.clan].style](e.town.name)}`, { x: e.town.x, y: e.town.y, color: clanOf(e.clan).color, life: 9000 });
    sound.play('horn', 0.7);
  } else if (e.type === 'fall' && e.clan !== 0) {
    hud.toast(tr(`${clanOf(e.clan).name} caiu`, `${clanOf(e.clan).name} has fallen`), { color: clanOf(e.clan).color, life: 9000 });
    sound.play('capture');
  } else if (e.type === 'research' && e.clan === 0) {
    const r = RESEARCH[e.id];
    hud.toast(`${r.name}${techTop(e.id) > 1 ? tr(` nível ${e.level}`, ` level ${e.level}`) : ''}: ${r.hint(r.gain * e.level)}`, { color: '#f0c463' });
    sound.play('levelup');
  } else if (NEWS[e.type]) {
    const text = NEWS[e.type](e);
    if (text) hud.toast(text, { color: clanOf(e.a || e.b).color, life: 9000 });
    if (e.type === 'holmgang' && (e.a === 0 || e.b === 0)) sound.play(e.now === 'begin' ? 'horn' : e.now === 'refused' ? (e.a === 0 ? 'error' : 'lost') : e.a === 0 ? 'capture' : 'lost');
    else if (e.a === 0 || e.b === 0) sound.play({ declare: 'horn', war: 'horn', surprise: 'horn', betray: 'lost', refuse: 'error', peace: 'capture', pact: 'capture', ally: 'capture', geld: 'capture', join: 'horn', offer: 'select', tribute: 'build', trade: 'build' }[e.type] ?? 'order');
  } else if (e.type === 'ragnarok') {
    hud.toast(e.final ? tr('Ragnarök: todos os pactos caíram, todos estão em guerra, as muralhas enfraquecem e o limite de tropas encolhe aos poucos', 'Ragnarök: every pact has collapsed, everyone is at war, walls weaken and the troop limit slowly shrinks') : tr('Ragnarök: todos em guerra desde já. Faça as pazes com os três clãs para encerrá-lo', 'Ragnarök: everyone is at war from the start. Make peace with all three clans to end it'), { life: 12000 });
    sound.play('horn');
  } else if (e.type === 'hall') {
    const mine = e.owner === 0, whose = mine ? tr('Seu Grande Salão', 'Your Great Hall') : tr(`O Grande Salão do ${clanOf(e.owner).name}`, `The ${clanOf(e.owner).name} Great Hall`), at = { x: e.x, y: e.y, color: clanOf(e.owner).color, life: 12000 };
    hud.toast({
      work: mine ? tr('Você ergue o Grande Salão: todos os clãs estão em guerra com você e sabem onde ele fica', 'You are raising the Great Hall: every clan is at war with you and knows where it is') : tr(`${clanOf(e.owner).name} ergue um Grande Salão em ${e.town.name} e está em guerra com todos. Pactos e pazes contra ele ficam mais fáceis`, `${clanOf(e.owner).name} is raising a Great Hall in ${e.town.name} and is at war with everyone. Pacts and peace against it become easier`),
      done: tr(`${whose} está pronto: de pé por ${HALL.hold / 60} minutos, ${mine ? 'ele dá a vitória a você' : 'ele dá a vitória ao dono'}`, `${whose} is finished: if it stands for ${HALL.hold / 60} minutes, ${mine ? 'you win' : 'its owner wins'}`),
      fell: tr(`${whose} caiu${sealed(w) ? '. O Ragnarök volta a pôr todos em guerra' : ''}`, `${whose} has fallen${sealed(w) ? '. Ragnarök puts everyone back at war' : ''}`),
    }[e.now], at);
    sound.play(e.now === 'fell' ? (mine ? 'lost' : 'capture') : mine ? 'levelup' : 'horn');
  } else if (e.type === 'jarl') {
    const { owner } = e.unit, name = nameOf(w, e.unit), dead = e.now === 'dead';
    // a morte e o herdeiro de um rival todos sabem, mas não onde
    if (owner) hud.toast(dead ? tr(`O jarl do ${clanOf(owner).name} caiu`, `The jarl of the ${clanOf(owner).name} has fallen`) : tr(`O ${clanOf(owner).name} tem um novo jarl`, `The ${clanOf(owner).name} has a new jarl`), { color: clanOf(owner).color });
    else if (dead) { alertAtPlace(tr(`Seu jarl, ${name}, caiu: o herdeiro assume em ${JARL.heir / 60} minutos`, `Your jarl, ${name}, has fallen: an heir takes over in ${JARL.heir / 60} minutes`), e.x, e.y, '#ff5b45'); sound.play('lost'); }
    else { hud.toast(tr(`${name} é o seu novo jarl`, `${name} is your new jarl`), { x: e.x, y: e.y, color: '#f0c463' }); sound.play('levelup'); }
  } else if (e.type === 'ice') {
    const text = {
      coming: tr('O grande inverno chegou: em 1 minuto os canais estreitos congelam', 'The great winter is here: in 1 minute the narrow channels freeze over'),
      shut: tr('Os canais congelaram: dá para atravessar a pé', 'The channels have frozen: you can cross on foot'),
      cracking: tr(`O gelo está rachando: saia dele em ${ICE.thaw} segundos`, `The ice is cracking: get off it within ${ICE.thaw} seconds`),
    }[e.now];
    if (text) { hud.toast(text, { color: '#cfe6f0', life: 10000 }); sound.play('horn'); }
  } else if (e.type === 'crack') local('crack', 1);
  else if (e.type === 'splash') local('splash', 0.4);
  else if (e.type === 'trapped') {
    if (e.unit.owner === 0) alertAtPlace(tr('Drakkar preso no gelo: leve tropas até ele para soltar', 'Longship stuck in the ice: bring troops to it to free it'), e.x, e.y, '#cfe6f0');
  } else if (e.type === 'weather') {
    hud.toast(e.now === 'clear' ? tr('O tempo abriu', 'The skies have cleared') : `${WEATHER[e.now].name}: ${WEATHER[e.now].hint}`, { color: '#9cc7e6' });
  } else if (e.type === 'truce') {
    hud.toast(tr('O Ragnarök recuou: as muralhas voltam a resistir. Em 15 minutos ele retorna, e aí será definitivo', 'Ragnarök has receded: walls hold firm again. It returns in 15 minutes, and then it will be final'), { color: '#f0c463', life: 12000 });
    sound.play('victory');
  }
}

// ---------- partida ----------
const newWorld = (seed) => enter(createWorld(seed, undefined, draw(seed, new Date())));
// a ilha especial na tela e fora da névoa entra no dicionário
function sight() {
  const rare = rareOf(game.w.map);
  if (!rare || found.has(rare.id)) return;
  const spot = rare.spots.find(([x, y]) => { const [px, py] = r.toScreen(x, y); return px > 0 && py > 0 && px < innerWidth && py < innerHeight && (!game.fog || game.fog.known(x, y)); });
  if (!spot) return;
  discover(rare.id);
  hud.toast(tr(`Ilha descoberta: ${RARE[rare.id].name}`, `Island discovered: ${RARE[rare.id].name}`), { x: spot[0], y: spot[1], color: '#f0c463' });
  game.sound.play('levelup');
}
function enter(w) {
  game.w = w;
  actions.freeze(false);
  Object.assign(game, { sel: [], clan: null, view: null, groups: {}, over: false, paused: false, attack: false, rite: null, drag: null, drawing: false, path: null, tip: null });
  for (const u of [...game.w.units, ...game.w.folk]) { u.px = u.x; u.py = u.y; }
  alerts = [];
  pings = [];
  lastHurt = {};
  battle = -99;
  game.fog = null;
  r.setFog(null);
  hud.reset();
  r.setWorld(game.w);
  const home = townsOf(game.w, 0)[0];
  r.center(home.x, home.y);
}
testar(game, hud); // só para o teste: sai antes da main
// veste o jogador com as cores do clã; true se mudou
function dress(house) {
  if (house === CLANS[0].id) return false;
  playAs(house);
  clearSprites();
  hud.paint();
  return true;
}
function play() {
  if (game.w.fog) r.setFog(game.fog = game.w.fog[0]);
  game.started = true;
  savedAt = -SAVE_EVERY; // salva já no começo
  // no celular, tela cheia e deitada; o navegador pode recusar, e o jogo segue igual
  if (game.touch) document.documentElement.requestFullscreen?.().then(() => screen.orientation.lock?.('landscape')).catch(() => {});
  hud.hide();
}

// ---------- partida salva ----------
// ms entre um salvamento e outro. Curto porque o navegador pode descartar o que se grava com a página já fechando
const SAVE_EVERY = 5000;
let savedAt = 0, shape, warned = false;
// false só quando havia partida e ela não foi gravada
async function save(slot) {
  if (!game.started || game.over) return true;
  savedAt = performance.now();
  const at = [(r.view.x + r.view.w / 2) / TILE, (r.view.y + r.view.h / 2) / TILE];
  try {
    await write({ shape, w: game.w, house: CLANS[0].id, groups: game.groups, speed: game.speed, frozen: game.frozen, at }, slot);
    return true;
  } catch (err) {
    console.error(err);
    // a automática avisa uma vez só; a feita à mão, sempre
    if (slot || !warned) hud.say(tr('Não deu para salvar a partida neste aparelho', 'Could not save the match on this device'));
    warned = true;
    return false;
  }
}
const showSlots = () => readAll(shape).then((saves) => { if (game.paused) hud.slots(saves); }).catch(console.error);
function resume(saved) {
  const { w, house, groups, speed, frozen, at } = unpack(saved);
  enthrone(w);
  dress(house);
  enter(w);
  Object.assign(game, { groups, speed });
  play();
  if (frozen) actions.freeze(true);
  r.center(...at);
}
// o menu abre na hora; as partidas salvas entram quando a leitura termina
function title() {
  hud.title(start);
  readAll(shape).then((saves) => { if (Object.keys(saves).length && !game.started) hud.title(start, saves, resume); }).catch(console.error);
}
const anySeed = () => (Math.random() * 1e9) | 0;
function start(mode, fog, house = CLANS[0].id) {
  if (dress(house)) newWorld(game.w.seed);
  setMode(game.w, mode, fog);
  play();
  const home = townsOf(game.w, 0)[0];
  r.center(home.x, home.y);
  // no tutorial, escolher a cidade já é o primeiro gesto
  if (mode === 'guia') return;
  game.sel = [home];
  hud.toast(tr('Tome a aldeia livre da sua ilha para crescer mais rápido', 'Capture the free village on your island to grow faster'), { life: 10000 });
}
function finish(won) {
  game.over = true;
  forget().catch(console.error);
  game.sound.play(won ? 'victory' : 'defeat');
  game.sound.setMood('calm');
  hud.end(won, () => { const { mode } = game.w, fog = !!game.fog; newWorld(anySeed()); start(mode, fog); });
}

let last = performance.now(), scene = 0, acc = 0, hudT = 0;
function step() {
  for (const u of [...game.w.units, ...game.w.folk]) { u.px = u.x; u.py = u.y; }
  tick(game.w);
  for (const u of [...game.w.units, ...game.w.folk]) if (u.px === undefined || Math.hypot(u.px - u.x, u.py - u.y) > 2) { u.px = u.x; u.py = u.y; }
  tell();
}
function tell() {
  for (const e of game.w.events) onEvent(e);
  game.w.events.length = 0;
}
function frame(now) {
  // aba em segundo plano: não corre atrás do tempo perdido
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!game.frozen) scene += dt; // relógio do cenário: água, nuvens e bandeiras
  const playing = game.started && !game.paused && !game.over;
  if (playing) {
    if (game.frozen) tell(); else acc += dt * game.speed;
    while (acc >= DT && !game.over) {
      acc -= DT;
      step();
      if (!game.w.clans[0].alive) finish(false); else if (game.w.winner !== null) finish(game.w.winner === 0);
    }
    if (now - savedAt > SAVE_EVERY) save();
    // tropa embarcada: a seleção passa para o navio dela
    if (game.sel.some((e) => e.aboard)) game.sel = [...new Set(game.sel.map((e) => e.aboard || e))];
    game.sel = game.sel.filter((e) => e.kind === 'town' || e.kind === 'tower' || e.hp > 0);
    // três minutos antes do Ragnarök definitivo a música dele começa a ser composta; até ficar pronta, segue a da batalha
    const doom = (game.w.final || (!game.w.doom && game.w.time > game.w.doomAt - 180)) && game.sound.brew() && game.w.final;
    game.sound.setMood(game.w.duel ? 'duel' : doom ? 'doom' : game.w.time - battle < 6 ? 'battle' : 'calm');

    const pace = (dt * 900) / r.view.zoom;
    const edge = mouse.in && !pan && !game.path && !game.drag?.live;
    const dx = keys.has('ArrowRight') || (edge && mouse.x > innerWidth - 4) ? 1 : keys.has('ArrowLeft') || (edge && mouse.x < 4) ? -1 : 0;
    const dy = keys.has('ArrowDown') || (edge && mouse.y > innerHeight - 4) ? 1 : keys.has('ArrowUp') || (edge && mouse.y < 4) ? -1 : 0;
    if ((dx || dy) && !game.w.duel) { r.view.x += dx * pace; r.view.y += dy * pace; r.clamp(); }
    // embalo: a câmera desliza depois do arrasto e para em cerca de meio segundo
    if (glide) {
      r.view.x -= (glide.vx * dt * 1000) / r.view.zoom;
      r.view.y -= (glide.vy * dt * 1000) / r.view.zoom;
      r.clamp();
      const k = Math.exp(-dt * 6);
      glide.vx *= k; glide.vy *= k;
      if (Math.hypot(glide.vx, glide.vy) < 0.03) glide = null;
    }
    const [mx, my] = r.toTile(mouse.x, mouse.y);
    if (game.drag) { game.drag.x1 = mx; game.drag.y1 = my; }
    game.hover = mouse.in && mouse.over ? pick(mx, my, () => true, true) : null;
  } else if (!game.started) {
    // passeio de câmera atrás do título
    r.center(W / 2 + Math.cos(now / 24000) * 42, H / 2 + Math.sin(now / 24000) * 30);
  }
  const at = game.rite && mouse.in && mouse.over ? r.toTile(mouse.x, mouse.y) : null;
  const aim = game.rite === 'corvo' ? crewAt() : at && { x: at[0], y: at[1] };
  const [land, men] = game.path ? drawable(game.w, troopsSel()) : [0, []];
  r.draw({ ...game, aim, slots: men.length && game.path.length > 1 ? lineup(game.w.map, land, men, game.path).flat() : [], showOrders: game.showOrders || game.chain || game.frozen, drag: game.drag?.live ? game.drag : null }, playing ? acc / DT : 1, dt, scene);
  arena.draw(dt);
  hudT -= dt;
  if (hudT <= 0 && game.started) {
    hudT = 0.12;
    if (playing && advance(game.w)) {
      game.sound.play('levelup');
      if (!STEPS[game.w.guide]) hud.toast(tr('Agora derrube os três clãs rivais', 'Now bring down the three rival clans'), { color: '#f0c463', life: 10000 });
    }
    if (playing) sight();
    hud.update();
    pings = pings.filter((p) => p.until > now);
    r.drawMini(mini.getContext('2d'), pings, now / 1000);
  }
  requestAnimationFrame(frame);
}

const asked = Number(new URLSearchParams(location.search).get('seed'));
r.resize();
newWorld(asked || anySeed());
shape = shapeOf(game.w);
// o menu só aparece já vestido; se o tema não carregar, fica o visual azul
await wear(settings.theme).catch((err) => { console.error(err); return wear('legacy'); });
title();
requestAnimationFrame(frame);
