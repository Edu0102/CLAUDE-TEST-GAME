import { CLANS, HOUSES, UNITS, LEVELS, FOCUS, SHIP_MAX, RESOURCES, MODES, STOCKS, GOODS, RESEARCH, techTop, clanOf, sizeOf, HIRES } from './config.js';
import { maxHp, popCap, popUsed, fleetSize, seats, growable, moored, income, costOf, townIncome, growth, trainRate, townsOf, planTraining, train, recruit, cancelRecruit, setFocus } from './sim.js';
import { SLOTS } from './partida.js';
import { wars, relation, declareWar, propose, sendTribute, answer, foe, unsettled, sealed, truced, geld, GELD, TRIBUTE, SURPRISE, BETRAY } from './diplomacy.js';
import { have, yieldOf, research, researchCost, missing, refuses, priceToBuy, priceToSell, buy, sell, answerTrade, locked } from './economy.js';
import { jobs } from './folk.js';
import { settings, SIZES, THEMES } from './settings.js';
import { RANKS, DRILL, drills, ranksOf, nameOf } from './veterans.js';
import { HALL, raiseHall, hallOf } from './hall.js';
import { ALTAR, statsOf, build, towersOf, nextTower } from './towers.js';
import { RITES, devotion, ritesOf, FAITH, altarOf, faithRate, barred, offerFood } from './rituals.js';
import { FIRE, torches } from './fire.js';
import { raiders } from './plunder.js';
import { STEPS } from './guide.js';
import { WEATHER } from './weather.js';
import { iconSprite, townSprite, towerSprite, altarSprite, cityBarSprite } from './sprites.js';
import { CHAPTERS } from './dicionario.js';
import { MascoteViking } from './mascote-viking.js';

const $ = (id) => document.getElementById(id);
let url = {};
const icon = (n) => (url[n] ??= iconSprite(n).canvas.toDataURL());
const img = (n) => `<i data-icon style="background-image:url(${icon(n)})"></i>`;
const KEYS = { axe: 'Q', spear: 'W', bow: 'E', dane: 'Z', shield: 'N', skadi: 'U', ship: 'R' };
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function createHud(game, actions) {
  // alguns ícones levam a cor do clã do jogador
  const paint = () => { url = {}; for (const el of document.querySelectorAll('i[data-icon]')) if (el.dataset.icon) el.style.backgroundImage = `url(${icon(el.dataset.icon)})`; };
  paint();
  $('logo').innerHTML = '<img alt="Skergard">'; // o desenho vem do tema
  let key = '', guideKey = '', offerKey = '', clansKey = '', sheetKey = '', hallKey = '';
  const shop = { clan: 1, mode: 'buy', good: 'iron', lot: 20, pay: 'silver' }; // troca montada no painel de recursos
  const order = { type: 'axe', n: 5 }; // pedido montado no painel de treinamento

  function toast(text, { x, y, color, life = 6500 } = {}) {
    const el = document.createElement('button');
    el.className = 'toast' + (x === undefined ? '' : ' go');
    el.textContent = text;
    el.tabIndex = -1;
    if (color) el.style.setProperty('--c', color);
    if (x !== undefined) el.onclick = () => actions.look(x, y);
    // avisos repetidos não empilham
    for (const old of $('toasts').children) if (old.textContent === text) old.remove();
    $('toasts').append(el);
    while ($('toasts').children.length > 6) $('toasts').firstChild.remove();
    setTimeout(() => el.remove(), life);
  }

  const say = (err) => { if (err) { toast(err, { color: '#ff8a72', life: 3500 }); game.sound.play('error'); } };
  const hire = (type) => {
    const t = game.sel[0];
    if (t?.kind !== 'town' || t.owner !== 0) return;
    const err = recruit(game.w, t, type);
    if (err) say(err); else game.sound.play('select');
  };

  $('panel').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const t = game.sel[0], d = b.dataset;
    if (d.deal) say({ war: declareWar, talk: propose, ally: (w, a, b) => propose(w, a, b, false, 'ally'), geld: (w, a, b) => propose(w, a, b, false, 'geld'), levy: (w, a, b) => propose(w, a, b, false, 'levy'), gift: sendTribute }[d.deal](game.w, 0, game.clan));
    if (d.hire) hire(d.hire);
    if (d.focus) { setFocus(t, d.focus); game.sound.play('build'); }
    if (d.cancel && t.owner === 0) cancelRecruit(game.w, t, +d.cancel);
    if (d.only) actions.select(game.sel.filter((u) => (d.only === 'rank' ? u.rank : u.type === d.only)));
    if (d.act) actions[d.act]();
    if (d.save) actions.save(d.save);
    if (d.build) { const err = build(game.w, t, d.build === 'altar' || t.altar); if (err) say(err); else game.sound.play('build'); update(); }
    if (d.raise) { const err = raiseHall(game.w, t); if (err) say(err); else game.sound.play('build'); update(); }
    if (d.tower) { const to = game.w.towers.find((o) => o.id === +d.tower); actions.select([to]); actions.look(to.x, to.y); game.sound.play('select'); }
    if (d.home) { actions.select([t.town]); actions.look(t.town.x, t.town.y); game.sound.play('select'); }
    if (d.tip) { localStorage.setItem('semDica', '1'); update(); }
    b.blur(); // devolve o teclado ao jogo
  });
  // balão dos botões só com ícone. No toque, segurar mostra o balão em vez de apertar o botão
  const HOLD = 350;
  let holding = 0, held = false;
  let hinting = null; // de quem é o balão aberto
  const hint = (b) => {
    clearTimeout(holding);
    const el = $('hint');
    el.hidden = !b?.isConnected;
    hinting = el.hidden ? null : b;
    if (el.hidden) return;
    el.innerHTML = `<b>${b.ariaLabel}</b>${b.dataset.hint && `<span>${b.dataset.hint}</span>`}`;
    const r = b.getBoundingClientRect(), { width, height } = el.getBoundingClientRect();
    const aside = b.closest('#nav'); // na barra lateral, o balão abre ao lado para não cobrir os vizinhos
    el.style.left = `${(aside ? r.right + 6 : Math.max(4, Math.min(innerWidth - width - 4, r.left + r.width / 2 - width / 2))) / game.ui}px`;
    el.style.top = `${(aside ? r.top + r.height / 2 - height / 2 : (b.closest('.gauges') ?? b).getBoundingClientRect().top - height - 6) / game.ui}px`; // sem cobrir a barra de cima
  };
  const hinted = (e) => e.target.closest?.('[data-hint]');
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') hint(hinted(e)); });
  document.documentElement.addEventListener('pointerleave', () => hint());
  document.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) hint(hinted(e)); });
  document.addEventListener('focusout', () => hint());
  document.addEventListener('pointerdown', (e) => {
    held = false;
    const b = e.pointerType === 'touch' && hinted(e);
    if (b) holding = setTimeout(() => { held = true; hint(b); }, HOLD);
  });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, (e) => { if (e.pointerType === 'touch') hint(); });
  document.addEventListener('contextmenu', (e) => { if (hinted(e)) e.preventDefault(); });
  document.addEventListener('click', (e) => { if (held) { held = false; e.stopImmediatePropagation(); } }, true);
  // minimapa minimizado: vale para as próximas partidas neste aparelho
  const fold = (on) => {
    $('map').classList.toggle('folded', on);
    $('fold').ariaLabel = on ? 'Abrir o mapa' : 'Minimizar o mapa';
    $('fold').ariaExpanded = !on;
  };
  fold(localStorage.getItem('mapa') === 'fechado');
  $('fold').onclick = () => { const on = !$('map').classList.contains('folded'); localStorage.setItem('mapa', on ? 'fechado' : ''); fold(on); hint(); $('fold').blur(); };
  for (const id of ['speed', 'mute', 'freeze', 'pause', 'idle', 'recall', 'army', 'capital', 'jarl']) $(id).onclick = () => { actions[id](); $(id).blur(); };

  $('groups').onclick = (e) => { const b = e.target.closest('button'); if (b) actions.group(b.dataset.group); };
  const forUser = (mouse, touch) => (game.touch ? touch : mouse); // texto para quem usa mouse ou toque

  const openClan = (b) => {
    if (!b) return;
    actions.select([]);
    if (+b.dataset.clan) game.clan = +b.dataset.clan;
    game.sound.play('select');
    b.blur();
  };
  $('clans').addEventListener('click', (e) => openClan(e.target.closest('[data-clan]')));
  for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => { actions.view(b.dataset.view); b.blur(); };

  $('sheet').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset, town = game.w.towns.find((t) => t.id === +d.town);
    if (d.clan) return openClan(b);
    if (d.close) actions.view(null);
    if (d.type) order.type = d.type;
    if (d.n) order.n = +d.n;
    if (d.step) order.n = Math.max(1, Math.min(99, order.n + +d.step));
    if (d.study) say(research(game.w, 0, d.study));
    if (d.offer) { const err = offerFood(game.w, 0); if (err) say(err); else game.sound.play('build'); }
    if (d.rite) actions.rite(d.rite, d.sky);
    if (d.pad) { const to = game.w.towers.find((o) => o.id === +d.pad); actions.view(null); actions.select([to]); actions.look(to.x, to.y); }
    for (const f of ['mode', 'good', 'pay']) if (d[f]) shop[f] = d[f];
    if (d.lot) shop.lot = +d.lot;
    if (d.who) shop.clan = +d.who;
    if (d.swap) say(shop.mode === 'buy' ? buy(game.w, 0, shop.clan, shop.good, shop.lot, shop.pay) : sell(game.w, 0, shop.clan, shop.good, shop.lot));
    if (d.drop) cancelRecruit(game.w, town, +d.drop);
    else if (town) { actions.select([town]); actions.look(town.x, town.y); }
    if (d.go) {
      const p = train(game.w, 0, order.type, order.n);
      if (p.n) game.sound.play('build'); else say(`Nada treinado: ${p.why}`);
    }
    b.blur();
    update();
  });
  $('halls').onclick = (e) => { const b = e.target.closest('button'), t = b && game.w.towns.find((o) => o.id === +b.dataset.seat); if (t) { actions.look(t.x, t.y); b.blur(); } };
  $('offers').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const f = game.w.offers.find((x) => x.from === +b.dataset.from && x.kind === b.dataset.kind && x.to === 0), yes = b.dataset.yes === '1';
    if (f?.kind === 'trade') say(answerTrade(game.w, f, yes)); else if (f) say(answer(game.w, f, yes));
  });

  const honorName = (h) => (h >= 75 ? 'Honrado' : h >= 40 ? 'Respeitado' : h >= 25 ? 'Suspeito' : 'Desonrado');
  const moodName = (o) => (o >= 40 ? 'gosta de você' : o >= 10 ? 'simpatiza com você' : o > -10 ? 'é indiferente a você' : o > -40 ? 'desconfia de você' : 'odeia você');
  const stateOf = (r) => (r.state === 'war' ? 'Em guerra' : r.warAt !== null ? 'Guerra a caminho' : r.ally ? 'Aliança' : r.state === 'pact' ? 'Pacto' : game.w.time < r.truce ? 'Trégua' : 'Neutro');
  const stateIcon = (r) => (r.state === 'war' || r.warAt !== null ? 'war' : r.ally ? 'ally' : r.state);

  // contra quem o jogador entraria em guerra ao aceitar
  const allyWars = (o) => { const list = wars(game.w, o).filter((c) => c && relation(game.w, 0, c).state === 'neutral'); return list.length ? `. Você entra contra ${list.map((c) => `o ${clanOf(c).name}`).join(' e ')}` : ''; };

  function clanPanel(i) {
    const { w } = game, c = w.clans[i], r = relation(w, 0, i);
    const deals = CLANS.map((_, j) => j).filter((j) => j && j !== i && w.clans[j].alive).map((j) => `${clanOf(j).name}: ${stateOf(relation(w, i, j)).toLowerCase()}`).join(' · ');
    const war = r.state === 'war', soon = r.warAt !== null;
    return `<div class="row head"><h2><span class="clan" style="--c:${clanOf(i).color}">${clanOf(i).name}</span></h2><span class="row">${img(stateIcon(r))}<b>${stateOf(r)}</b><small data-soon></small></span></div>
      <p>${img('honor')} ${honorName(c.honor)} (${Math.round(c.honor)}) · ${moodName(w.opinion[i][0])}${deals ? ' · ' + deals : ''}</p>
      ${sealed(w) ? '<p>Ragnarök: acabou o tempo dos acordos.</p>' : `<div class="row hire">
        ${war ? '' : `<button class="cmd" data-deal="war" ${soon ? 'disabled' : ''} title="A guerra começa em 20 segundos">${img('war')}<span>Declarar guerra<small>${r.state === 'pact' ? r.ally || !hallOf(w, i) ? `rompe ${r.ally ? 'a aliança' : 'o pacto'}: -${BETRAY} de honra` : 'rompe o pacto, sem perder honra' : truced(w, 0, i) && !hallOf(w, i) ? `rompe a trégua: -${BETRAY} de honra` : 'aviso de 20 s'}</small></span></button>`}
        <button class="cmd" data-deal="talk" ${r.state === 'pact' || soon ? 'disabled' : ''} title="${war ? 'Encerra a guerra' : 'Comércio e não agressão'}">${img('pact')}<span>${war ? 'Propor paz' : 'Propor pacto'}<small>${war ? 'volta a neutro' : 'abre o comércio'}</small></span></button>
        ${war ? w.doom ? '' : geldButton('geld', 'Pagar Danegeld', 0) + geldButton('levy', 'Cobrar Danegeld', i) : `<button class="cmd" data-deal="ally" ${r.ally || soon ? 'disabled' : ''} title="Cada um entra nas guerras do outro, 20 segundos depois. Só um aliado por clã">${img('ally')}<span>Propor aliança<small>${hallOf(w, i) || hallOf(w, 0) ? 'vencem juntos pelo Salão' : 'um na guerra do outro'}</small></span></button>`}
        <button class="cmd" data-deal="gift" title="Melhora a opinião do clã sobre você">${img('tribute')}<span>Enviar tributo<small>${TRIBUTE} prata</small></span></button></div>`}`;
  }

  const geldButton = (deal, name, payer) => `<button class="cmd ${game.w.clans[payer].silver < geld(game.w, payer) ? 'off' : ''}" data-deal="${deal}" title="Trégua de ${GELD.truce / 60} minutos. Cada pagamento encarece o próximo">${img('tribute')}<span>${name}<small>${geld(game.w, payer)} prata</small></span></button>`;

  const sheetHead = (t) => `<div class="row head"><h2>${t}</h2><button data-close="1" aria-label="Fechar" title="Fechar (Esc)">✕</button></div>`;

  function trainSheet() {
    const { w } = game, isles = Map.groupBy(townsOf(w, 0), (t) => t.region);
    return `${sheetHead('Treinar o clã')}
      <div class="row pick" role="group" aria-label="Tropa">${HIRES.map(([k, u]) => `<button class="cmd ${order.type === k ? 'on' : ''}" data-type="${k}" aria-pressed="${order.type === k}">${img(k)}${u.name}</button>`).join('')}</div>
      <div class="row pick"><button data-step="-1" aria-label="Menos uma">−</button><b data-count></b><button data-step="1" aria-label="Mais uma">+</button>${[5, 10, 20, 40].map((n) => `<button data-n="${n}">${n}</button>`).join('')}<button class="on go" data-go="1" title="Divide 3:2:1 entre cidades com foco Militar, Defesa e Economia"></button></div>
      <p data-why></p>
      ${[...isles].map(([region, towns]) => {
        const is = w.map.isles[region];
        return `<h3>${img(RESOURCES[is.kind].icon)}Ilha de ${RESOURCES[is.kind].name} ${stars(is.rich)}</h3>${towns.map((t) => `<div class="line"><button class="cmd" data-town="${t.id}" title="${FOCUS[t.focus].name}. Clique para ir até lá">${img(t.focus)}${t.name}</button><span class="queue">${t.queue.map((q, i) => `<button data-town="${t.id}" data-drop="${i}" title="Cancelar ${UNITS[q.type].name} e receber a prata de volta">${img(q.type)}</button>`).join('')}</span><b data-share="${t.id}"></b></div>`).join('')}`;
      }).join('')}`;
  }

  const TONE = { war: 'var(--bad)', pact: '#6fb4ff', ally: 'var(--gold)', neutral: 'var(--dim)' };
  function clansSheet() {
    const { w } = game, up = (i) => w.clans[i].alive;
    const short = (i) => (i ? CLANS[i].name.replace(/^Clã d[oa] /, '') : 'Você');
    const cell = (i, j) => {
      if (i === j || !up(i) || !up(j)) return '<td>–</td>';
      const r = relation(w, i, j);
      return `<td style="color:${TONE[stateIcon(r)]}" title="${short(i)} e ${short(j)}: ${stateOf(r).toLowerCase()}">${img(stateIcon(r))}<span>${{ war: 'Guerra', pact: 'Pacto', ally: 'Aliança', neutral: stateOf(r) }[stateIcon(r)]}</span><small data-pair="${i}${j}"></small></td>`;
    };
    return `${sheetHead('Relações entre os clãs')}
      <table><thead><tr><th>Clã</th>${CLANS.map((c, j) => `<th><span class="clan ${up(j) ? '' : 'dead'}" style="--c:${c.color}">${short(j)}</span></th>`).join('')}<th>Honra</th><th>O que acha de você</th></tr></thead><tbody>${CLANS.map((c, i) => `<tr class="${up(i) ? '' : 'dead'}"><th>${i ? `<button class="clan" data-clan="${i}" style="--c:${c.color}" ${up(i) ? 'title="Abrir o painel do clã"' : 'disabled'}>${short(i)}</button>` : `<span class="clan" style="--c:${c.color}">Você</span>`}</th>${CLANS.map((_, j) => cell(i, j)).join('')}<td title="${honorName(w.clans[i].honor)}">${Math.round(w.clans[i].honor)}</td><td>${!i ? '–' : up(i) ? moodName(w.opinion[i][0]).replace(' você', '').replace(/ (de|com|a)$/, '') : 'caiu'}</td></tr>`).join('')}</tbody></table>
      <p>${sealed(w) ? 'Ragnarök: acabou o tempo dos acordos.' : w.final ? 'Ragnarök: só há acordos enquanto existir um Grande Salão.' : w.doom ? `Ragnarök: a honra de todos cai e as muralhas enfraquecem. Para encerrá-lo, falta fazer as pazes com ${unsettled(w).map(short).join(', ')}. Tributos ajudam.` : ''}</p>`;
  }

  const good = (k) => img(k === 'silver' ? 'silver' : RESOURCES[k].icon);
  const price = (cost) => Object.entries(cost).map(([k, n]) => `${good(k)}${n}`).join(' ');
  function goodsSheet() {
    const { w } = game, pick = (f, v, html, off = '') => `<button class="cmd ${shop[f] === v ? 'on' : ''}" data-${f}="${v}" aria-pressed="${shop[f] === v}" ${off}>${html}</button>`;
    const buying = shop.mode === 'buy';
    return `${sheetHead('Recursos e pesquisas')}
      <div class="row stock">${STOCKS.map((k) => `<span title="${GOODS[k]}">${good(k)}<b data-stock="${k}"></b><small>${GOODS[k]} +${(yieldOf(w, 0, k) * 60).toFixed(1)}/min</small></span>`).join('')}</div>
      <h3>Pesquisas</h3>
      ${Object.entries(RESEARCH).map(([id, r]) => {
        const level = w.clans[0].tech[id], top = techTop(id), cost = researchCost(w, 0, id), lack = cost && missing(w, 0, cost);
        return `<div class="study"><b>${r.name} <span class="pips" aria-label="nível ${level} de ${top}">${'●'.repeat(level)}${'○'.repeat(top - level)}</span></b>${cost ? `<button class="cmd ${lack.length ? 'off' : 'on'}" data-study="${id}" title="${lack.length ? 'Falta: ' + lack.map(([k, n]) => `${Math.ceil(n)} de ${GOODS[k].toLowerCase()}`).join(' e ') : 'Pesquisar'}">${price(cost)}</button>` : '<span>completa</span>'}<small>${r.hint(r.gain * Math.min(top, level + 1))}</small></div>`;
      }).join('')}
      <h3>Trocas</h3>
      <div class="row pick">${CLANS.map((c, i) => (i ? `<button class="clan ${shop.clan === i ? 'on' : ''}" data-who="${i}" style="--c:${c.color}" ${w.clans[i].alive ? '' : 'disabled'}>${c.name.replace(/^Clã d[oa] /, '')}</button>` : '')).join('')}</div>
      <div class="row pick">${pick('mode', 'buy', 'Comprar')}${pick('mode', 'sell', 'Vender')}${STOCKS.map((k) => pick('good', k, good(k) + GOODS[k])).join('')}</div>
      <div class="row pick">${[10, 20, 40].map((n) => pick('lot', n, n)).join('')}${buying ? `<small>pagando com</small>${['silver', ...STOCKS].map((k) => pick('pay', k, good(k), `title="${GOODS[k]}" ${k === shop.good ? 'disabled' : ''}`)).join('')}` : ''}</div>
      <div class="row pick"><button class="on go" data-swap="1"></button></div><p data-why></p>`;
  }
  function ritesSheet() {
    const { w } = game, altar = altarOf(w, 0), c = w.clans[0];
    const pad = altar ?? townsOf(w, 0).flatMap((t) => towersOf(w, t)).find((o) => o.hp <= 0);
    return `${sheetHead('Rituais')}
      ${altar?.level ? `<div class="row pick" title="Matar ou perder uma tropa rende ${devotion(0, FAITH.battle).toLocaleString('pt-BR')} de Fé">${img("altar")}<span>Fé</span><div class="meter faith" style="--fill:#f0c463"><div data-faith></div></div><b data-faitht></b></div>
        <div class="study"><b>Oferenda</b><button class="cmd ${c.stock.fertile >= FAITH.food && c.faith < FAITH.max ? 'on' : 'off'}" data-offer="1">${good('fertile')}${FAITH.food}</button><small>+${devotion(0, FAITH.offer)} de Fé</small></div>`
      : `<p>${altar ? 'Altar em obra.' : 'Rituais pedem um altar, erguido em um dos lugares de torre das suas cidades.'}</p>${pad ? `<div class="row pick"><button class="cmd on" data-pad="${pad.id}">${img('altar')}${altar ? 'Ver o altar' : 'Escolher o lugar'}</button></div>` : '<p>Todos os lugares estão ocupados por torres.</p>'}`}
      ${ritesOf(0).map((id) => {
        const r = RITES[id];
        const button = (sky, html) => `<button class="cmd ${barred(w, 0, id) ? 'off' : 'on'}" data-rite="${id}" ${sky ? `data-sky="${sky}" title="${WEATHER[sky].name}: ${WEATHER[sky].hint}"` : ''}>${html}</button>`;
        return `<div class="study rite"><b>${img(id)}${r.name}</b><span class="row">${id === 'thor' ? button('rain', img('rain') + r.cost) + button('wind', img('wind') + r.cost) : button('', r.cost)}</span><small>${r.hint}</small></div>`;
      }).join('')}
      <p data-rest></p>`;
  }
  function updateRites(el, text) {
    const { w } = game, c = w.clans[0], bar = el.querySelector('[data-faith]');
    if (bar) { bar.style.width = `${c.faith}%`; text(el.querySelector('[data-faitht]'), `${Math.floor(c.faith)}/${FAITH.max} · +${Math.round(faithRate(w, 0) * 60)}/min`); }
    text(el.querySelector('[data-rest]'), bar && w.time < c.riteAt ? `Os deuses descansam por mais ${Math.ceil(c.riteAt - w.time)} s.` : '');
  }

  function updateGoods(el, text) {
    const { w } = game, { clan, mode, good: k, lot, pay } = shop;
    for (const s of STOCKS) text(el.querySelector(`[data-stock="${s}"]`), String(Math.floor(have(w, 0, s))));
    const name = clanOf(clan).name, buying = mode === 'buy', of = GOODS[k].toLowerCase();
    const cost = buying ? priceToBuy(w, clan, 0, k, lot, pay) : priceToSell(w, clan, 0, k, lot);
    const no = refuses(w, clan, 0), theirs = Math.floor(have(w, clan, buying ? k : 'silver')), mine = have(w, 0, buying ? pay : k);
    const why = !w.clans[clan].alive ? `O ${name} caiu` : no ? `Sem comércio: o ${name} está ${no}`.replace('está odeia', 'odeia')
      : buying && theirs < lot ? `O ${name} só tem ${theirs} de ${of}` : !buying && theirs < cost ? `O ${name} só tem ${theirs} de prata`
        : mine < (buying ? cost : lot) ? `Você não tem ${(buying ? GOODS[pay].toLowerCase() : of)} suficiente` : '';
    const go = el.querySelector('[data-swap]');
    text(go, buying ? `Comprar ${lot} de ${of} por ${cost} de ${GOODS[pay].toLowerCase()}` : `Vender ${lot} de ${of} por ${cost} de prata`);
    go.disabled = !!why;
    text(el.querySelector('[data-why]'), why);
  }

  function updateSheet() {
    const { w, view } = game, el = $('sheet');
    el.hidden = !view;
    for (const b of document.querySelectorAll('[data-view]')) { b.classList.toggle('on', b.dataset.view === view); b.setAttribute('aria-pressed', b.dataset.view === view); }
    document.querySelector('[data-view=goods]').classList.toggle('ready', Object.keys(RESEARCH).some((id) => { const c = researchCost(w, 0, id); return c && !missing(w, 0, c).length; }));
    document.querySelector('[data-view=rites]').classList.toggle('ready', ritesOf(0).some((id) => !barred(w, 0, id)));
    if (!view) { sheetKey = ''; return; }
    if (shop.pay === shop.good) shop.pay = 'silver';
    // o painel só é refeito quando a estrutura muda; números mudam no lugar
    const k = view === 'train'
      ? ['t', order.type, ...townsOf(w, 0).map((t) => t.id + t.focus + t.queue.map((q) => q.type))].join()
      : view === 'rites'
        ? ['r', altarOf(w, 0)?.level, towersOf(w, townsOf(w, 0)[0]).map((o) => o.hp > 0), w.clans[0].stock.fertile >= FAITH.food, w.clans[0].faith >= FAITH.max, ...ritesOf(0).map((id) => !barred(w, 0, id))].join()
      : view === 'goods'
        ? ['g', ...Object.values(shop), ...w.clans.map((c) => c.alive), ...STOCKS.map((s) => yieldOf(w, 0, s)), ...Object.keys(RESEARCH).map((id) => { const c = researchCost(w, 0, id); return c && w.clans[0].tech[id] + ':' + missing(w, 0, c).map(([r, n]) => r + Math.ceil(n)); })].join()
      : ['c', w.doom, w.final, sealed(w), ...w.clans.map((c, i) => [c.alive, Math.round(c.honor), moodName(w.opinion[i][0]), ...w.rel[i].map((r) => r && stateOf(r))])].join();
    if (k !== sheetKey) {
      const top = el.scrollTop;
      sheetKey = k;
      el.innerHTML = { train: trainSheet, goods: goodsSheet, rites: ritesSheet, clans: clansSheet }[view]();
      el.scrollTop = top;
    }
    const text = (n, s) => { if (n.textContent !== s) n.textContent = s; };
    if (view === 'goods') return updateGoods(el, text);
    if (view === 'rites') return updateRites(el, text);
    if (view === 'clans') {
      for (const n of el.querySelectorAll('[data-pair]')) {
        const { warAt } = relation(w, +n.dataset.pair[0], +n.dataset.pair[1]);
        text(n, warAt !== null ? `em ${Math.max(0, Math.ceil(warAt - w.time))} s` : '');
      }
      return;
    }
    const p = planTraining(w, 0, order.type, order.n), out = order.n - p.n;
    text(el.querySelector('[data-count]'), String(order.n));
    text(el.querySelector('[data-go]'), `Treinar ${p.n} · ${Math.round(p.cost)} prata`);
    el.querySelector('[data-go]').classList.toggle('off', !p.n);
    text(el.querySelector('[data-why]'), out ? `${out} de fora: ${p.why}` : '');
    for (const { town, n } of p.plan) text(el.querySelector(`[data-share="${town.id}"]`), n ? `+${n}` : '');
  }

  const stars = (n) => '★'.repeat(n);
  function islePart(t) {
    const is = game.w.map.isles[t.region], r = RESOURCES[is.kind], here = game.w.towns.filter((v) => v.region === t.region);
    const have = here.filter((v) => v.owner === 0).length;
    return `<span class="isle" aria-label="${r.name}" data-hint="${r.hint(is.rich)} com todas as cidades da ilha">${img(r.icon)}${r.name} ${stars(is.rich)} <small>${have}/${here.length} suas</small></span>`;
  }

  function townPanel(t) {
    const mine = t.owner === 0, L = LEVELS[t.level];
    const next = LEVELS[t.level + 1];
    const gauge = (kind, name) => `<canvas data-bar="${kind}" width="128" height="16" role="img" aria-label="${name}" data-hint=""></canvas>`;
    const hire = ([k, u]) => {
      const needs = locked(game.w, 0, k) && `Falta a pesquisa ${RESEARCH[u.needs].name}, em Recursos`;
      const about = [needs, u.beats ? `Vence ${UNITS[u.beats].name}` : u.hint ?? `Leva tropas entre ilhas: ${u.cap} espaços`, sizeOf(k) > 1 && `Ocupa ${sizeOf(k)} espaços`].filter(Boolean).join('. ');
      return `<button class="cmd" data-hire="${k}" aria-label="${u.name}" data-hint="${about}">${img(k)}${costOf(game.w, t, k)}${img('silver')}<kbd>${KEYS[k]}</kbd></button>`;
    };
    // no toque fica na fileira do foco, onde o painel já é da altura do mapa
    const queue = mine && t.queue.length ? `<div class="row queue">${[...Map.groupBy(t.queue.keys(), (i) => t.queue[i].type)].map(([k, at]) => `<button data-cancel="${at.at(-1)}" aria-label="Cancelar ${UNITS[k].name}" data-hint="A prata volta">${img(k)}${at.length}</button>`).join('')}${gauge('train', `Treinando ${UNITS[t.queue[0].type].name}`)}</div>` : '';
    return `<div class="town"><div><div class="name"><h2>${t.name}</h2><small>${L.name}${mine ? '' : ` · ${clanOf(t.owner).name}`}</small>${mine ? `<span class="purse" data-folk aria-label="Prata por segundo" data-hint="">${img('silver')}<b></b></span>` : ''}</div>${islePart(t)}</div>
      <div class="gauges">${gauge('life', 'Vida')}${mine ? gauge('grow', next ? `Rumo a ${next.name}` : 'Nível máximo') : ''}${forUser(queue, '')}</div></div>
      ${mine ? `<div class="row civic"><div class="row" role="group" aria-label="Foco da cidade">${Object.entries(FOCUS).map(([k, f]) => `<button class="cmd ${t.focus === k ? 'on' : ''}" data-focus="${k}" aria-label="${f.name}" data-hint="${f.hint}" aria-pressed="${t.focus === k}">${img(k)}<span>${f.name}</span></button>`).join('')}</div>
      ${tool('data-act="rally"', 'rally', 'Ponto de encontro', { hint: forUser('Clique aqui e depois no mapa, ou use o botão direito: as novas tropas vão para lá', 'Toque aqui e depois no mapa: as novas tropas vão para lá') })}<i class="split"></i>${towerButton(t)}${hallButton(t)}${forUser('', queue)}</div>
      <div class="row hire">${HIRES.map(hire).join('')}</div>`
      : `<p>${t.real ? 'Fora de vista: dados da última visita. ' : ''}${foe(game.w, 0, t.owner) ? '' : `Sem guerra declarada. ${forUser('A e clique', 'Avançar e toque')}: ataque sem aviso (-${(relation(game.w, 0, t.owner).state === 'pact' || truced(game.w, 0, t.owner)) && (relation(game.w, 0, t.owner).ally || !hallOf(game.w, t.owner)) ? BETRAY : SURPRISE} de honra).`}</p>`}`;
  }

  function hallButton(t) {
    if (t.level < 3 || hallOf(game.w, 0)) return '';
    const lack = missing(game.w, 0, HALL.cost);
    return `<button class="cmd ${lack.length ? 'off' : 'on'}" data-raise="1" aria-label="Grande Salão" data-hint="${HALL.time} s de obra, e todos a veem. Pronta e de pé por ${HALL.hold / 60} minutos, dá a vitória a você e ao seu aliado. Se a cidade cair, ela se perde">${img('hall')}${price(HALL.cost)}</button>`;
  }
  // leva ao lugar livre ou, sem nenhum, à torre mais baixa
  function towerButton(t) {
    const own = towersOf(game.w, t), to = own.toSorted((a, b) => a.level - b.level || a.work - b.work)[0];
    return `<button class="cmd" data-tower="${to.id}" aria-label="Torres" data-hint="Ver os lugares de torre e altar desta cidade">${img('tower')}<span>Torres</span> ${own.filter((o) => o.level).length}/${own.length}</button>`;
  }
  function towerPanel(t) {
    const mine = t.owner === 0, now = statsOf(t), next = nextTower(t), other = towersOf(game.w, t.town).find((o) => o !== (t.real ?? t));
    const stat = (k, name) => `${name} <b>${now ? now[k] : next[k]}</b>${now && next ? ` → ${next[k]}` : ''}`;
    const lack = mine && next && missing(game.w, 0, next.cost), poor = missing(game.w, 0, ALTAR.cost).length, name = (o) => (o.altar ? 'Altar' : o.level ? `Outra torre (${o.level})` : 'Outro lugar');
    return `<div class="town"><div><h2>${t.level ? t.altar ? 'Altar' : `Torre arqueira ${t.level}` : t.altar ? 'Altar em obra' : 'Lugar para torre'}</h2><small>${t.town.name} · ${clanOf(t.owner).name}</small></div>
      <div class="meters">${t.hp ? '<span>Vida</span><div class="meter" style="--fill:#7ddc6a"><div data-hp></div></div><span data-hpt></span>' : ''}${t.work ? '<span>Em obra</span><div class="meter" style="--fill:#f0c463"><div data-work></div></div><span data-workt></span>' : ''}</div></div>
      <p>${t.altar ? `${mine ? `+${Math.round(faithRate(game.w, 0) * 60)} de Fé por minuto. ` : ''}Se cair, metade da Fé se perde.` : [['dmg', 'Dano'], ['range', 'Alcance'], ['sight', 'Visão'], ['hp', 'Vida']].map(([k, n]) => stat(k, n).replaceAll('.', ',')).join(' · ')}</p>
      ${mine ? `<div class="row">${next && !t.work ? `<button class="cmd ${lack.length ? 'off' : 'on'}" data-build="1" title="${lack.length ? 'Falta: ' + lack.map(([k, n]) => `${Math.ceil(n)} de ${GOODS[k].toLowerCase()}`).join(' e ') : 'Atira sozinha nos inimigos e enxerga longe na névoa'}">${img('tower')}${t.level ? 'Melhorar' : 'Construir'} ${price(next.cost)}<small>${next.time} s</small></button>` : t.work || t.altar ? '' : '<small>Nível máximo</small>'}${!t.hp && !altarOf(game.w, 0) ? `<button class="cmd ${poor ? 'off' : 'on'}" data-build="altar" title="Rende Fé para os rituais. Um por clã">${img('altar')}Altar ${price(ALTAR.cost)}<small>${ALTAR.time} s</small></button>` : ''}${t.altar && t.level ? `<button class="cmd on" data-act="rites">${img('altar')}Rituais<kbd>B</kbd></button>` : ''}
        <button class="cmd" data-tower="${other.id}">${name(other)}</button><button class="cmd" data-home="1">${img('town')}${t.town.name}</button></div>
        ${lack?.length && !t.work ? `<p>Falta ${lack.map(([k, n]) => `${Math.ceil(n)} de ${GOODS[k].toLowerCase()}`).join(' e ')}.${lack.some(([k]) => k === 'timber') ? ' Madeira também se compra em Recursos.' : ''}</p>` : ''}`
      : `<p>${t.real ? 'Fora de vista: dados da última visita. ' : ''}Tomar ${t.town.name} dá as torres a você, um nível abaixo.</p>`}`;
  }

  // experiência: o caminho de uma tropa sozinha ou a contagem do grupo
  function career(sel) {
    const [u] = sel;
    if (sel.length > 1) return ranksOf(sel) && ` · ${ranksOf(sel)}`;
    if (u.type === 'ship') return '';
    if (u.type === 'jarl') return ` · ${UNITS.jarl.name}, ${u.kills} ${u.kills === 1 ? 'abate' : 'abates'}`;
    const next = RANKS[u.rank + 1];
    return ` · ${RANKS[u.rank].name}, ${next ? `${u.kills} de ${next.kills} abates para ${next.name}` : `${u.kills} abates`}${drills(game.w, u) ? ` · treinando ${Math.floor((u.drill / DRILL) * 100)}%` : ''}`;
  }

  const lit = (sel) => sel.every((u) => !torches(u) || u.torch);
  // botão só com ícone: nome e explicação aparecem no balão, ao passar o mouse ou segurar o dedo
  const tool = (data, pic, name, { n = '', key, on, off, hint = '' } = {}) => `<button class="cmd ${on ? 'on' : ''} ${off ? 'off' : ''}" ${data} aria-label="${name}" data-hint="${hint}"${on === undefined ? '' : ` aria-pressed="${!!on}"`}>${img(pic)}${n}${key ? `<kbd>${key}</kbd>` : ''}</button>`;
  function armyPanel(sel) {
    const by = Map.groupBy(sel, (u) => u.type);
    const cargo = sel.reduce((s, u) => s + (u.cargo?.length ?? 0), 0);
    const only = by.size === 1 ? UNITS[sel[0].type] : null;
    const off = raiders(sel).length, short = growable(game.w, sel), docked = short.filter((s) => moored(game.w, s)).length, wood = UNITS.ship.longer.timber;
    const veterans = sel.filter((u) => u.rank).length;
    const units = [...by].map(([k, us]) => tool(`data-only="${k}"`, k, `${us.length} ${us.length > 1 ? UNITS[k].plural : UNITS[k].name}`, { n: us.length, hint: 'Selecionar só este tipo' }));
    if (veterans && veterans < sel.length) units.push(tool('data-only="rank"', 'honor', `${veterans} com experiência`, { n: veterans, hint: 'Selecionar só calejados e veteranos' }));
    const orders = [
      tool('data-act="attack"', 'attack', 'Avançar', { key: 'A', hint: 'Ir atacando pelo caminho' }),
      sel.some((u) => u.type !== 'ship') && tool('data-act="draw"', 'formation', 'Formação', { key: 'D', on: game.drawing, hint: 'Arraste no mapa para traçar onde as tropas se posicionam' }),
      (off || sel.some((u) => u.type !== 'ship' || u.cargo.length)) && tool('data-act="raid"', off ? 'ship' : 'tribute', off ? 'Fugir' : 'Pilhar', { key: 'L', on: off || game.attack === 'raid', hint: off ? 'Embarcar todos e voltar para a sua cidade mais próxima' : 'Derrubar casas de uma cidade inimiga e levar a prata de drakkar' }),
      tool('data-act="stop"', 'stop', 'Parar', { key: 'S' }),
      short.length && tool('data-act="lengthen"', 'timber', docked ? `Alongar: ${wood * docked} de madeira` : 'Alongar: só no porto', { off: !docked || missing(game.w, 0, UNITS.ship.longer).length, hint: `+${RESEARCH.hull.gain} espaços em cada drakkar parado em um porto seu ou de clã com pacto, por ${wood} de madeira cada` }),
      sel.some(torches) && tool('data-act="torch"', 'fire', 'Flechas incendiárias', { key: 'I', on: lit(sel), hint: `${[by.has('bow') && `Arqueiros: ${FIRE.cost.timber} de madeira por flecha em construções e árvores (Avançar em uma árvore)`, by.has('skadi') && `Guarda Skadi: ${FIRE.ship.cost.timber} de madeira por flecha em barcos`].filter(Boolean).join('. ')}. A chuva apaga${by.has('bow') ? ', a ventania espalha' : ''}` }),
      forUser(tool('data-act="recall"', 'home', 'Recolher', { key: 'G', hint: 'Voltar para as cidades: 3 para Defesa, 2 para Economia, 1 para Militar' }), tool('data-act="chain"', 'chain', 'Encadear', { on: game.chain, hint: 'A próxima ordem entra na fila, sem trocar a atual' })),
    ];
    return `<div class="row head"><h2>${sel.length === 1 ? nameOf(game.w, sel[0]) ?? only.name : only ? `${sel.length} ${only.plural}` : `${sel.length} tropas`}</h2><small data-army></small>${forUser('', `<span class="row">${[1, 2, 3].map((n) => `<button data-save="${n}" aria-label="Guardar no grupo ${n}" data-hint="">+${n}</button>`).join('')}<button data-act="clear" aria-label="Limpar seleção" data-hint="">✕</button></span>`)}</div>
      <div class="kit"><div class="row units" role="group" aria-label="Unidades">${units.join('')}</div><div class="row" role="group" aria-label="Comandos de batalha">${orders.filter(Boolean).join('')}</div></div>
      <p>${cargo ? `${cargo} a bordo. ${forUser('Botão direito', 'Toque')} em uma ilha para desembarcar.` : sel.length === 1 && only === UNITS.ship ? `${seats(sel[0])} espaços a bordo.` : only?.beats || only?.hint ? `${only.hint ?? `Vence ${UNITS[only.beats].name}`}.` : ''}</p>`;
  }

  // tutorial: o objetivo atual no topo, e game.tip diz ao mapa o que apontar
  let glow = null;
  function updateGuide() {
    const { w } = game, step = STEPS[w.guide], el = $('guide');
    game.tip = step?.aim(w, game.sel) ?? null;
    el.hidden = !step;
    if (step) {
      const html = `${STEPS.map((s, i) => `<span class="${i < w.guide ? 'done' : i === w.guide ? 'now' : ''}">${img(s.icon)}</span>`).join('')}<b>${step.text(w)}</b>`;
      if (html !== guideKey) { guideKey = html; el.innerHTML = html; }
    }
    const to = game.tip?.button ? document.querySelector(game.tip.button) : null;
    if (to === glow) return;
    glow?.classList.remove('here');
    to?.classList.add('here');
    to?.scrollIntoView({ block: 'nearest', inline: 'center' }); // no celular a fila de tropas rola
    glow = to;
  }
  $('guide').onclick = () => { if (game.tip) actions.look(game.tip.x, game.tip.y); $('guide').blur(); };

  const look = (t) => (game.fog ? game.fog.look(t) : t);
  const known = (i) => game.w.towns.filter((t) => look(t)?.owner === i).length;

  function update() {
    const { w, sel } = game;
    document.body.classList.toggle('ragnarok', w.final);
    const used = popUsed(w, 0), cap = popCap(w, 0);
    $('silver').textContent = Math.floor(w.clans[0].silver);
    $('income').textContent = `+${income(w, 0).toFixed(1)}/s`;
    $('pop').textContent = `${used}/${cap}`;
    $('pop').className = used >= cap ? 'full' : '';
    $('clock').textContent = clock(w.time);
    const sky = WEATHER[w.weather.type];
    if ($('weather').title !== `${sky.name}: ${sky.hint}`) { $('weather').title = `${sky.name}: ${sky.hint}`; $('weather').innerHTML = img(sky.icon); }
    const gains = Object.entries(RESOURCES).filter(([k]) => w.clans[0].bonus[k] > 0 || w.clans[0].stock[k] >= 1);
    $('bonus').innerHTML = gains.map(([k, r]) => `<i title="${r.name}: ${r.hint(w.clans[0].bonus[k])}" data-icon style="background-image:url(${icon(r.icon)})"></i>${k === 'silver' ? '' : `<small>${Math.floor(w.clans[0].stock[k])}</small>`}`).join('');
    $('speed').textContent = game.speed + 'x';
    $('mute').innerHTML = img(game.sound.muted ? 'mute' : 'sound');
    if (game.clan && !w.clans[game.clan].alive) game.clan = null;
    const chips = CLANS.map((c, i) => {
      const r = i && relation(w, 0, i), up = w.clans[i].alive;
      return `<button class="clan ${up ? '' : 'dead'} ${game.clan === i ? 'open' : ''}" ${up ? '' : 'disabled'} data-clan="${i}" style="--c:${c.color}" title="${i ? `${c.name}: ${up ? stateOf(r) : 'caiu'}, honra ${Math.round(w.clans[i].honor)}. Clique para negociar` : `Sua honra: ${honorName(w.clans[0].honor)}`}"><span>${i ? c.name.replace(/^Clã d[oa] /, '') : 'Você'}</span><b${i && game.fog ? ' title="Cidades que você conhece"' : ''}>${known(i) || (up && i ? '?' : 0)}</b>${i ? (up ? img(stateIcon(r)) : '') : `${img('honor')}<b>${Math.round(w.clans[0].honor)}</b>`}</button>`;
    }).join('');
    if (chips !== clansKey) { clansKey = chips; $('clans').innerHTML = chips; }

    const offers = w.offers.filter((f) => f.to === 0);
    const ok = offers.map((f) => f.from + f.kind).join();
    if (ok !== offerKey) {
      offerKey = ok;
      $('offers').innerHTML = offers.map((f) => `<div class="plate offer" style="--c:${clanOf(f.from).color}"><p>${f.kind === 'trade' ? good(f.k) : img(f.kind === 'peace' ? 'neutral' : f.m ? 'tribute' : f.kind)}<b>${clanOf(f.from).name}</b> ${f.kind === 'trade' ? `quer comprar ${f.n} de ${GOODS[f.k].toLowerCase()} por ${f.m} de prata` : f.kind === 'peace' ? 'pede paz' : f.m ? `${f.kind === 'geld' ? 'oferece' : 'cobra'} ${f.m} de prata por uma trégua de ${GELD.truce / 60} minutos` : f.kind === 'ally' ? `propõe uma aliança: cada um entra nas guerras do outro${allyWars(f.from)}${hallOf(w, 0) || hallOf(w, f.from) ? '. Com o Grande Salão, vocês vencem juntos' : ''}` : 'propõe um pacto: comércio e não agressão'}</p><div class="row"><button class="on" data-yes="1" data-kind="${f.kind}" data-from="${f.from}">Aceitar</button><button data-yes="0" data-kind="${f.kind}" data-from="${f.from}">Recusar</button><small data-left></small></div></div>`).join('');
    }
    $('offers').querySelectorAll('[data-left]').forEach((el, i) => { el.textContent = `${Math.ceil(offers[i].until - w.time)} s`; });
    const seats = w.towns.filter((o) => o.hall), sk = seats.map((o) => o.id + ':' + o.owner + !!o.hall.work + (o.fire > 0)).join();
    if (sk !== hallKey) {
      hallKey = sk;
      $('halls').innerHTML = seats.map((o) => `<button class="plate" data-seat="${o.id}" style="--c:${clanOf(o.owner).color}" title="Ir até o Grande Salão">${img('hall')}<span><b>Grande Salão</b><small>${o.owner ? clanOf(o.owner).name : 'Seu'}${o.hall.work ? ' · em obra' : ''}</small></span>${o.fire > 0 ? img('fire') : ''}<b data-left></b></button>`).join('');
    }
    $('halls').querySelectorAll('[data-left]').forEach((el, i) => { const s = clock(Math.ceil(seats[i].hall.work || seats[i].hall.hold)); if (el.textContent !== s) el.textContent = s; });
    const idle = actions.idleTroops().length;
    $('idle').hidden = !idle;
    $('idle').innerHTML = `${img('pop')}${idle} ${idle === 1 ? 'parada' : 'paradas'} <kbd>.</kbd>`;

    const groups = Object.entries(game.groups).map(([n, g]) => [n, g.filter((u) => u.hp > 0).length]).filter(([, n]) => n);
    const chipsG = groups.map(([n, c]) => `<button data-group="${n}" title="Chamar o grupo ${n}">${n}<small>${c}</small></button>`).join('');
    if ($('groups').innerHTML !== chipsG) $('groups').innerHTML = chipsG;

    updateSheet();
    const tw = sel[0]?.kind === 'tower' ? look(sel[0]) : null;
    const t = sel[0]?.kind === 'town' ? look(sel[0]) : null;
    // só recria o painel quando algo estrutural muda, para não engolir cliques
    const cl = !t && !sel.length && game.clan;
    const k = game.touch + '' + game.chain + game.drawing + (tw ? ['w', tw.id, !!tw.real, tw.owner, tw.level, tw.altar, !!altarOf(w, 0), tw.altar && faithRate(w, 0), w.clans[0].silver >= ALTAR.cost.silver, !!tw.work, !!tw.hp, towersOf(w, tw.town).map((o) => o.level), tw.owner === 0 && nextTower(tw) && missing(w, 0, nextTower(tw).cost).map(([r, n]) => r + Math.ceil(n))].join() : cl ? ['c', cl, Math.round(w.clans[cl].honor), moodName(w.opinion[cl][0]), sealed(w), !!hallOf(w, cl), !!hallOf(w, 0), ...[0, cl].flatMap((o) => [geld(w, o), w.clans[o].silver >= geld(w, o)]), w.doom, ...w.rel[cl].map((r) => r && stateOf(r))].join() : t ? ['t', t.id, !!t.real, locked(w, 0, 'dane'), locked(w, 0, 'shield'), locked(w, 0, 'skadi'), t.owner, t.level, t.focus, !hallOf(w, 0) && !missing(w, 0, HALL.cost).length, !!hallOf(w, t.owner), townsOf(w, 0).length, t.owner > 0 && stateOf(relation(w, 0, t.owner)), t.queue.map((q) => q.type), towersOf(w, t).map((o) => o.level + ':' + !!o.work)].join() : 'u' + sel.map((u) => u.id + ':' + (u.cargo?.length ?? 0) + u.rank + !!u.torch + u.hull).join() + growable(w, sel).map((s) => moored(w, s)).join() + !missing(w, 0, UNITS.ship.longer).length + raiders(sel).length + (game.attack === 'raid'));
    $('panel').hidden = !cl && !sel.length && localStorage.getItem('semDica') === '1';
    if (k !== key) {
      key = k;
      hint(); // o botão do balão vai sumir
      $('panel').innerHTML = tw ? towerPanel(tw) : cl ? clanPanel(cl) : t ? townPanel(t) : sel.length ? armyPanel(sel) : `<div class="row head"><h2>${clanOf(0).name}</h2><button data-tip="1" aria-label="Fechar dica" title="Fechar dica">✕</button></div><p>${forUser('Clique em uma cidade para escolher o foco e recrutar, ou arraste uma caixa sobre suas tropas. <kbd>F</kbd> seleciona o exército inteiro.', 'Toque em uma cidade para escolher o foco e recrutar. Para selecionar tropas, toque nelas ou segure o dedo e arraste.')}</p>`;
    }
    const set = (q, frac) => { const el = $('panel').querySelector(q); if (el) el.style.width = Math.min(100, frac * 100) + '%'; };
    if (tw) {
      if (tw.hp) { set('[data-hp]', tw.hp / maxHp(tw)); $('panel').querySelector('[data-hpt]').textContent = `${Math.ceil(tw.hp)}/${maxHp(tw)}${tw.fire ? ' · em chamas' : ''}`; }
      if (tw.work) { set('[data-work]', 1 - tw.work / nextTower(tw).time); $('panel').querySelector('[data-workt]').textContent = `${Math.ceil(tw.work)} s`; }
    } else if (cl) {
      const r = relation(w, 0, cl);
      $('panel').querySelector('[data-soon]').textContent = r.warAt !== null ? `em ${Math.max(0, Math.ceil(r.warAt - w.time))} s` : truced(w, 0, cl) ? clock(r.truce - w.time) : '';
    } else if (t) {
      const gauge = (kind, frac, text) => {
        const c = $('panel').querySelector(`[data-bar=${kind}]`), g = c.getContext('2d');
        c.dataset.hint = text;
        g.clearRect(0, 0, 128, 16);
        g.drawImage(cityBarSprite(kind, t.level, frac).canvas, 0, 0);
      };
      gauge('life', t.hp / maxHp(t), `${Math.ceil(t.hp)}/${Math.round(maxHp(t))}${t.fire ? ' · em chamas' : ''}`);
      if (t.owner === 0) {
        const f = $('panel').querySelector('[data-folk]');
        f.querySelector('b').textContent = `+${townIncome(t).toFixed(1)}`;
        f.dataset.hint = `${t.folk} de ${jobs(t)} cidadãos trabalhando. Sem eles, a cidade rende só um quarto`;
        const L = LEVELS[t.level], left = (L.grow - t.grow) / growth(w, t);
        gauge('grow', t.level < 3 ? t.grow / L.grow : 1, t.level < 3 ? (w.time - t.lastHit < 8 && t.lastHit > 0 ? 'Parada: sob ataque' : `Faltam ${clock(left)}`) : '');
        if (t.queue.length) gauge('train', t.progress, `Falta ${clock(Math.ceil((1 - t.progress) / trainRate(w, t)))}`);
        for (const b of $('panel').querySelectorAll('[data-hire]')) b.classList.toggle('off', locked(w, 0, b.dataset.hire) || w.clans[0].silver < costOf(w, t, b.dataset.hire) || (b.dataset.hire === 'ship' ? fleetSize(w, 0) >= SHIP_MAX : used + sizeOf(b.dataset.hire) > cap));
      }
    } else if (sel.length) {
      const hp = sel.reduce((s, u) => s + u.hp, 0) / sel.reduce((s, u) => s + u.maxHp, 0);
      const hid = sel.filter((u) => u.hidden).length;
      const ablaze = sel.filter((u) => u.blaze > 0).length, afire = sel.filter((u) => u.type === 'ship' && u.fire > 0).length;
      $('panel').querySelector('[data-army]').textContent = `${Math.round(hp * 100)}% de vida${hid ? ` · ${hid} escondida${hid > 1 ? 's' : ''}` : ''}${ablaze ? ` · ${ablaze} em pânico` : ''}${afire ? ` · ${afire} em chamas` : ''}${career(sel)}`;
    }
    if (hinting) hint(hinting); // os números do balão andam com o jogo
    updateGuide();
  }

  const HELP = () => forUser(HELP_MOUSE, `<dl><dt>Tocar em tropa, cidade ou torre</dt><dd>Selecionar (duas vezes: todas do tipo)</dd><dt>Tocar no mapa ou no inimigo</dt><dd>Mover ou atacar com as tropas selecionadas. Em outra ilha, chama um drakkar; no navio, embarca</dd>
    <dt>Arrastar</dt><dd>Mover a câmera</dd><dt>Segurar e arrastar</dt><dd>Caixa de seleção</dd><dt>Pinça</dt><dd>Zoom</dd><dt>Avançar e tocar</dt><dd>Ir atacando pelo caminho</dd><dt>Formação e arrastar</dt><dd>Traçar onde as tropas ficam</dd>
    <dt>Pilhar e tocar</dt><dd>Roubar prata de uma cidade inimiga. Fugir: embarcar e voltar</dd>
    <dt>+1 +2 +3</dt><dd>Guardar as tropas em um grupo</dd></dl>`);
  const HELP_MOUSE = `<dl><dt>Arrastar</dt><dd>Selecionar tropas</dd><dt>Botão direito</dt><dd>Mover, atacar, embarcar. Em outra ilha, chama um drakkar</dd>
    <dt>A + clique</dt><dd>Avançar atacando</dd><dt>D + arrastar</dt><dd>Traçar a formação</dd><dt>Shift</dt><dd>Encadear ordens</dd>
    <dt>P</dt><dd>Pausar o jogo e dar ordens</dd>
    <dt>I</dt><dd>Flechas incendiárias dos arqueiros e da Guarda Skadi</dd><dt>L + clique</dt><dd>Pilhar uma cidade inimiga. L de novo: fugir</dd>
    <dt>Q W E Z N R</dt><dd>Recrutar na cidade</dd><dt>T · C · X · B</dt><dd>Treinar · relações · recursos · rituais</dd><dt>Shift + 1-9</dt><dd>Criar grupo (1-9 chama)</dd>
    <dt>F · H · J · .</dt><dd>Exército · capital · jarl · paradas</dd><dt>G</dt><dd>Recolher às cidades</dd><dt>Espaço</dt><dd>Ir ao último alerta</dd>
    <dt>Setas ou borda</dt><dd>Mover a câmera</dd><dt>Roda</dt><dd>Zoom</dd></dl>`;

  let mascote;
  const semMascote = () => { mascote?.destruir(); mascote = null; };
  function show(html, onGo) {
    semMascote();
    $('screen').hidden = false;
    $('card').innerHTML = html;
    const b = $('card').querySelector('.big');
    b.onclick = onGo;
    const menu = $('card').querySelector('[data-menu]');
    if (menu) menu.onclick = actions.menu;
    const conf = $('card').querySelector('[data-config]');
    if (conf) conf.onclick = config;
    const dict = $('card').querySelector('[data-dict]');
    if (dict) dict.onclick = () => dictionary();
    b.focus();
  }
  const CONFIG = `<button class="cmd" data-config="1">${img('config')}Configurações</button>`;
  // janela por cima do menu: fechar não perde o que já foi escolhido nele
  const box = $('config');
  function config() {
    const slider = (key, name) => `<label class="slide"><span>${name}</span><input type="range" data-set="${key}" min="0" max="100" step="5" value="${Math.round(settings[key] * 100)}"><output>${Math.round(settings[key] * 100)}%</output></label>`;
    box.innerHTML = `<h1>Configurações</h1>
      <div class="slide" role="group" aria-label="Tamanho da interface"><span>Interface</span><div class="row">${SIZES.map(([k, n]) => `<button data-ui="${k}">${n}</button>`).join('')}</div></div>
      <p data-fit></p>
      ${slider('fx', 'Sons')}${slider('music', 'Música')}
      <p data-muted></p>
      <label class="check"><input type="checkbox" data-blood ${settings.blood ? 'checked' : ''}><span><b>Sangue</b></span></label>
      <div class="row"><button class="big">Fechar</button></div>`;
    box.querySelector('.big').onclick = () => box.close();
    const sync = () => {
      for (const b of box.querySelectorAll('[data-ui]')) { const on = +b.dataset.ui === settings.ui; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
      box.querySelector('[data-fit]').textContent = game.ui < settings.ui ? 'Nesta tela a interface não cabe maior que isso.' : '';
      box.querySelector('[data-muted]').innerHTML = game.sound.muted ? `O jogo está mudo. <button data-unmute="1">Ligar o som</button>` : '';
    };
    box.onclick = (e) => {
      const { ui, unmute } = e.target.dataset;
      if (ui) actions.set('ui', +ui);
      if (unmute) actions.mute();
      if (ui || unmute) sync();
    };
    box.oninput = (e) => {
      const { set } = e.target.dataset;
      if (!set) return actions.set('blood', e.target.checked);
      e.target.nextElementSibling.textContent = `${e.target.value}%`;
      actions.set(set, e.target.value / 100);
    };
    // ao soltar o controle, um golpe mostra o volume novo
    box.onchange = (e) => { if (e.target.dataset.set === 'fx') game.sound.play('hit'); };
    box.onkeydown = (e) => e.stopPropagation(); // setas e Esc são da janela, não do jogo
    box.onclose = () => actions.configuring(false);
    sync();
    actions.configuring(true);
    box.showModal();
  }
  // construções aparecem como no mapa; o resto, com o ícone dos painéis
  const portrait = (e) => {
    const s = e.town !== undefined ? townSprite(e.town, 0) : e.tower ? towerSprite(e.tower, 0) : e.altar ? altarSprite(0) : null;
    return s ? `<img alt="" src="${s.canvas.toDataURL()}">` : img(e.icon);
  };
  function dictionary(at = 0) {
    const el = $('dict');
    el.innerHTML = `<div class="row head"><h1>Dicionário</h1><button data-close="1" aria-label="Fechar" title="Fechar (Esc)">✕</button></div>
      <div class="row tabs" role="group" aria-label="Assunto">${CHAPTERS.map((c, i) => `<button class="cmd ${i === at ? 'on' : ''}" data-at="${i}" aria-pressed="${i === at}">${img(c.icon)}${c.name}</button>`).join('')}</div>
      <div class="entries" tabindex="0" role="region" aria-label="${CHAPTERS[at].name}">${CHAPTERS[at].entries.map((e) => `<article>${portrait(e)}<div><h2>${e.name}</h2><p>${e.text}</p>${e.stats ? `<dl>${e.stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}</div></article>`).join('')}</div>`;
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.close) el.close();
      if (b?.dataset.at) { dictionary(+b.dataset.at); el.querySelector('.tabs .on').focus(); }
    };
    if (!el.open) el.showModal();
  }
  const MENU = '<button data-menu="1">Menu principal</button>';
  // o que identifica uma partida salva
  const about = (s) => `${img(s.house)}${MODES[s.w.mode].name} · ${clock(s.w.time)}`;
  // saves: partidas salvas por chave, auto e 1 a 3; onResume volta a uma delas
  const title = (go, saves = {}, onResume) => {
    const { auto } = saves, kept = SLOTS.filter((n) => saves[n]);
    $('logo').hidden = false;
    $('top').hidden = $('nav').hidden = $('bottom').hidden = $('side').hidden = true;
    if (auto?.w.final) document.body.classList.add('ragnarok'); // o menu acompanha a partida que espera em Continuar
    const last = localStorage.getItem('modo');
    const now = MODES[last] ? last : 'guia';
    const clan = (HOUSES.find((c) => c.id === localStorage.getItem('cla')) ?? HOUSES[0]).id;
    let sure = false;
    const launch = () => {
      const b = $('card').querySelector('[data-new]');
      if (auto && !sure) { sure = true; b.textContent = 'Apagar a partida salva e zarpar'; return; }
      // o tutorial só vem marcado na primeira vez
      localStorage.setItem('modo', mode() !== 'guia' ? mode() : last ?? 'normal');
      const house = $('card').querySelector('[name=cla]:checked').value;
      localStorage.setItem('cla', house);
      go(mode(), fog.checked, house);
    };
    show(`${auto ? `<div class="row resume"><button class="big">Continuar</button><span>${about(auto)}</span></div>` : ''}
      ${kept.length ? `<div class="row resume" role="group" aria-label="Partidas salvas">${kept.map((n) => `<button class="cmd" data-load="${n}"><b>${n}</b>${about(saves[n])}</button>`).join('')}</div>` : ''}<fieldset class="modes houses"><legend>Seu clã</legend>${HOUSES.map((c) => `<label style="--c:${c.color}" aria-label="${c.name}" data-hint="${c.about}"><input type="radio" name="cla" value="${c.id}" ${c.id === clan ? 'checked' : ''}><span>${img(c.id)}<b>${c.name.replace(/^Clã d[oa] /, '')}</b></span></label>`).join('')}</fieldset>
      <fieldset class="modes"><legend>Dificuldade</legend>${Object.entries(MODES).map(([k, m]) => `<label><input type="radio" name="modo" value="${k}" ${k === now ? 'checked' : ''}><span>${img(m.icon)}<b>${m.name}</b></span></label>`).join('')}</fieldset>
      <fieldset class="modes themes"><legend>Tema</legend>${Object.entries(THEMES).map(([k, n]) => `<label><input type="radio" name="tema" value="${k}" ${k === settings.theme ? 'checked' : ''}><span>${img(k)}<b>${n}</b></span></label>`).join('')}</fieldset>
      <label class="check"><input type="checkbox" name="nevoa"><span><b>Névoa de guerra</b><small data-fog></small></span></label>
      <div class="row"><button class="big" data-new="1">Zarpar</button><button class="cmd" data-dict="1">${img('book')}Dicionário</button>${CONFIG}</div>
      <details><summary>Como jogar</summary><p>Suas cidades crescem sozinhas; você escolhe o foco delas, recruta e comanda cada tropa. Vence o último clã de pé, ou quem mantiver um Grande Salão por ${HALL.hold / 60} minutos, junto com o aliado.</p><p>${img('axe')} vence ${img('bow')} vence ${img('spear')} vence ${img('axe')}</p>${['dane', 'shield', 'skadi'].map((k) => `<p>${img(k)} ${UNITS[k].hint}.</p>`).join('')}${HELP()}</details>`, auto ? () => onResume(auto) : launch);
    $('card').querySelector('[data-new]').onclick = launch;
    for (const b of $('card').querySelectorAll('[data-load]')) b.onclick = () => onResume(saves[b.dataset.load]);
    const mode = () => $('card').querySelector('[name=modo]:checked').value;
    const fog = $('card').querySelector('[name=nevoa]');
    const sync = () => {
      const viking = mode() === 'viking', guided = mode() === 'guia';
      fog.disabled = viking || guided;
      fog.checked = viking || !guided && localStorage.getItem('nevoa') === '1';
      $('card').querySelector('[data-fog]').textContent = viking ? 'Sempre ligada no Viking.' : guided ? 'Desligada no Tutorial.' : 'Cada clã, inclusive os rivais, só vê o que está perto das suas tropas e cidades.';
    };
    $('card').querySelector('.modes:not(.houses, .themes)').onchange = sync;
    $('card').querySelector('.themes').onchange = (e) => actions.set('theme', e.target.value);
    fog.onchange = () => localStorage.setItem('nevoa', fog.checked ? '1' : '');
    sync();
  };
  const pause = (go) => show(`<h1>Menu</h1>${HELP()}<div class="row resume" id="slots" role="group" aria-label="Salvar"></div><div class="row"><button class="big">Continuar</button>${CONFIG}${MENU}</div>`, go);
  // os três espaços do menu; trocar uma partida já salva pede um segundo toque
  const slots = (saves) => {
    $('slots').innerHTML = `<span>Salvar em</span>${SLOTS.map((n) => `<button class="cmd" data-slot="${n}"><b>${n}</b>${saves[n] ? about(saves[n]) : 'vazio'}</button>`).join('')}`;
    for (const b of $('slots').querySelectorAll('button')) b.onclick = () => {
      if (saves[b.dataset.slot] && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Trocar por esta?'; return; }
      actions.store(b.dataset.slot);
    };
  };
  const end = (won, go) => {
    const { w } = game, o = w.clans[0].alive && w.winner !== null && hallOf(w, w.winner)?.hall.hold === 0 ? w.winner : null, at = clock(w.time);
    const how = o === null ? (won ? `Todos os clãs caíram em ${at}` : `Você resistiu por ${at}`) : o === 0 ? `Seu Grande Salão resistiu e venceu em ${at}` : `O Grande Salão do ${clanOf(o).name}${won ? ', seu aliado,' : ''} venceu em ${at}`;
    show(`${won ? '<div id="mascote"></div>' : ''}<h1>${won ? 'O arquipélago é seu' : o === null ? 'Seu clã caiu' : 'O arquipélago tem outro dono'}</h1><p>${how}, na dificuldade ${MODES[game.w.mode].name}.</p>
    <table><thead><tr><th>Clã</th><th>Cidades</th><th>Conquistas</th><th>Inimigos mortos</th><th>Perdas</th></tr></thead><tbody>${CLANS.map((c, i) => {
      const s = game.w.clans[i].stats;
      return `<tr><td><span class="clan" style="--c:${c.color}">${i ? c.name : 'Você'}</span></td><td>${townsOf(game.w, i).length}</td><td>${s.captured}</td><td>${s.kills}</td><td>${s.lost}</td></tr>`;
    }).join('')}</tbody></table><div class="row"><button class="big">Jogar de novo</button>${MENU}</div>`, go);
    if (won) mascote = MascoteViking.montarMascote($('mascote'), { tamanho: 112, pose: 'Vitória' });
  };
  const hide = () => { semMascote(); $('screen').hidden = true; $('logo').hidden = true; $('top').hidden = $('nav').hidden = $('bottom').hidden = $('side').hidden = false; };

  return { paint, toast, say, hire, update, title, pause, slots, end, hide, reset: () => { document.body.classList.remove('ragnarok'); key = offerKey = clansKey = sheetKey = hallKey = ''; $('offers').innerHTML = $('halls').innerHTML = ''; $('toasts').innerHTML = ''; } };
}
