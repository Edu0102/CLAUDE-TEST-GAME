import { CLANS, HOUSES, UNITS, LEVELS, FOCUS, SHIP_MAX, RESOURCES, MODES, STOCKS, GOODS, RESEARCH, techTop, clanOf, shortName, sizeOf, HIRES } from './config.js';
import { tr, num, LANG, LANGS } from './lang.js';
import { maxHp, popCap, popUsed, fleetSize, seats, growable, moored, income, costOf, townIncome, growth, trainRate, townsOf, planTraining, train, recruit, cancelRecruit, setFocus } from './sim.js';
import { SLOTS } from './partida.js';
import { deposits } from './map.js';
import { wars, others, relation, declareWar, propose, sendTribute, answer, foe, unsettled, sealed, truced, geld, GELD, TRIBUTE, SURPRISE, BETRAY } from './diplomacy.js';
import { have, yieldOf, research, researchCost, missing, refuses, priceToBuy, priceToSell, buy, sell, answerTrade, locked } from './economy.js';
import { barredDuel, challenge, replyDuel } from './holmgang.js';
import { jobs } from './folk.js';
import { settings, SIZES, THEMES } from './settings.js';
import { RANKS, DRILL, drills, ranksOf, nameOf } from './veterans.js';
import { HALL, raiseHall, hallOf } from './hall.js';
import { ALTAR, statsOf, build, towersOf, nextTower } from './towers.js';
import { RITES, devotion, ritesOf, FAITH, altarOf, faithRate, barred, offerFood } from './rituals.js';
import { FIRE, torches } from './fire.js';
import { raiders } from './plunder.js';
import { STEPS } from './guide.js';
import { CAMP, campPlan, campOf, islet, gathers } from './camp.js';
import { WEATHER } from './weather.js';
import { iconSprite, townSprite, towerSprite, altarSprite, campSprite, cityBarSprite, isleSprite } from './sprites.js';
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
    // no toque não se vê o balão antes de apertar: o primeiro toque mostra o que o Grande Salão custa, o segundo o ergue
    if (d.raise && game.touch && !d.sure && !b.classList.contains('off')) { d.sure = '1'; b.blur(); hint(b); return; }
    if (d.deal) say({ war: declareWar, talk: propose, ally: (w, a, b) => propose(w, a, b, false, 'ally'), geld: (w, a, b) => propose(w, a, b, false, 'geld'), levy: (w, a, b) => propose(w, a, b, false, 'levy'), duel: challenge, gift: sendTribute }[d.deal](game.w, 0, game.clan));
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
    el.innerHTML = `<b>${b.ariaLabel}</b>${b.dataset.hint && `<span>${b.dataset.hint}</span>`}${b.dataset.sure ? `<b>${tr('Toque de novo para erguer', 'Tap again to raise it')}</b>` : ''}`;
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
    const b = e.pointerType === 'touch' && hinted(e), sure = $('panel').querySelector('[data-sure]');
    const unsure = () => { if (sure) delete sure.dataset.sure; };
    if (b !== sure) unsure(); // tocou em outro lugar: desistiu
    if (b) hint(); // um balão já aberto cancelaria a espera do toque longo
    if (b) holding = setTimeout(() => { held = true; unsure(); hint(b); }, HOLD);
  });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, (e) => { if (e.pointerType === 'touch') hint(); });
  document.addEventListener('contextmenu', (e) => { if (hinted(e)) e.preventDefault(); });
  document.addEventListener('click', (e) => { if (held) { held = false; e.stopImmediatePropagation(); } }, true);
  // minimapa minimizado: vale para as próximas partidas neste aparelho
  const fold = (on) => {
    $('map').classList.toggle('folded', on);
    $('fold').ariaLabel = on ? tr('Abrir o mapa', 'Open the map') : tr('Minimizar o mapa', 'Minimize the map');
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
      if (p.n) game.sound.play('build'); else say(tr(`Nada treinado: ${p.why}`, `Nothing trained: ${p.why}`));
    }
    b.blur();
    update();
  });
  $('halls').onclick = (e) => { const b = e.target.closest('button'), t = b && game.w.towns.find((o) => o.id === +b.dataset.seat); if (t) { actions.look(t.x, t.y); b.blur(); } };
  $('offers').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const f = game.w.offers.find((x) => x.from === +b.dataset.from && x.kind === b.dataset.kind && x.to === 0), yes = b.dataset.yes === '1';
    if (f?.kind === 'trade') say(answerTrade(game.w, f, yes)); else if (f?.kind === 'holmgang') replyDuel(game.w, f, yes); else if (f) say(answer(game.w, f, yes));
  });

  const honorName = (h) => (h >= 75 ? tr('Honrado', 'Honorable') : h >= 40 ? tr('Respeitado', 'Respected') : h >= 25 ? tr('Suspeito', 'Suspect') : tr('Desonrado', 'Dishonored'));
  const moodName = (o) => (o >= 40 ? tr('gosta de você', 'likes you') : o >= 10 ? tr('simpatiza com você', 'is friendly to you') : o > -10 ? tr('é indiferente a você', 'is indifferent to you') : o > -40 ? tr('desconfia de você', 'distrusts you') : tr('odeia você', 'hates you'));
  const stateOf = (r) => (r.state === 'war' ? tr('Em guerra', 'At war') : r.warAt !== null ? tr('Guerra a caminho', 'War is coming') : r.ally ? tr('Aliança', 'Alliance') : r.state === 'pact' ? tr('Pacto', 'Pact') : game.w.time < r.truce ? tr('Trégua', 'Truce') : tr('Neutro', 'Neutral'));
  const stateIcon = (r) => (r.state === 'war' || r.warAt !== null ? 'war' : r.ally ? 'ally' : r.state === 'neutral' && game.w.time < r.truce ? 'truce' : r.state);

  // contra quem o jogador entraria em guerra ao aceitar
  const allyWars = (o) => { const list = wars(game.w, o).filter((c) => c && relation(game.w, 0, c).state === 'neutral'); return list.length ? tr(`. Você entra contra ${list.map((c) => `o ${clanOf(c).name}`).join(' e ')}`, `. You join against ${list.map((c) => `the ${clanOf(c).name}`).join(' and ')}`) : ''; };

  function clanPanel(i) {
    const { w } = game, c = w.clans[i], r = relation(w, 0, i);
    const deals = CLANS.map((_, j) => j).filter((j) => j && j !== i && w.clans[j].alive).map((j) => `${clanOf(j).name}: ${stateOf(relation(w, i, j)).toLowerCase()}`).join(' · ');
    const war = r.state === 'war', soon = r.warAt !== null;
    return `<div class="row head"><h2><span class="clan" style="--c:${clanOf(i).color}">${clanOf(i).name}</span></h2><span class="row">${img(stateIcon(r))}<b>${stateOf(r)}</b><small data-soon></small></span></div>
      <p>${img('honor')} ${honorName(c.honor)} (${Math.round(c.honor)}) · ${moodName(w.opinion[i][0])}${deals ? ' · ' + deals : ''}</p>
      ${sealed(w) || hallOf(w, i) || hallOf(w, 0) ? `<p>${sealed(w) ? tr('Ragnarök: acabou o tempo dos acordos.', 'Ragnarök: the time for deals is over.') : tr('Quem ergue o Grande Salão não faz acordos.', 'Whoever raises the Great Hall makes no deals.')}</p><div class="row hire">${duelButton(i)}</div>` : `<div class="row hire">
        ${war ? '' : `<button class="cmd" data-deal="war" ${soon ? 'disabled' : ''} title="${tr('A guerra começa em 20 segundos', 'The war starts in 20 seconds')}">${img('war')}<span>${tr('Declarar guerra', 'Declare war')}<small>${r.state === 'pact' ? tr(`rompe ${r.ally ? 'a aliança' : 'o pacto'}: -${BETRAY} de honra`, `breaks the ${r.ally ? 'alliance' : 'pact'}: -${BETRAY} honor`) : truced(w, 0, i) ? tr(`rompe a trégua: -${BETRAY} de honra`, `breaks the truce: -${BETRAY} honor`) : tr('aviso de 20 s', '20 s warning')}</small></span></button>`}
        <button class="cmd" data-deal="talk" ${r.state === 'pact' || soon ? 'disabled' : ''} title="${war ? tr('Encerra a guerra', 'Ends the war') : tr('Comércio e não agressão', 'Trade and non-aggression')}">${img('pact')}<span>${war ? tr('Propor paz', 'Offer peace') : tr('Propor pacto', 'Offer pact')}<small>${war ? tr('volta a neutro', 'back to neutral') : tr('abre o comércio', 'opens trade')}</small></span></button>
        ${war ? duelButton(i) : ''}${war ? w.doom ? '' : geldButton('geld', tr('Pagar Danegeld', 'Pay Danegeld'), 0) + geldButton('levy', tr('Cobrar Danegeld', 'Demand Danegeld'), i) : `<button class="cmd" data-deal="ally" ${r.ally || soon ? 'disabled' : ''} title="${tr('Cada um entra nas guerras do outro, 20 segundos depois. Só um aliado por clã', 'Each joins the wars of the other, 20 seconds later. Only one ally per clan')}">${img('ally')}<span>${tr('Propor aliança', 'Offer alliance')}<small>${tr('um na guerra do outro', 'share each other\'s wars')}</small></span></button>`}
        <button class="cmd" data-deal="gift" title="${tr('Melhora a opinião do clã sobre você', 'Improves the opinion the clan has of you')}">${img('tribute')}<span>${tr('Enviar tributo', 'Send tribute')}<small>${TRIBUTE} ${tr('prata', 'silver')}</small></span></button></div>`}`;
  }

  const duelButton = (i) => `<button class="cmd ${barredDuel(game.w, 0, i) ? 'off' : ''}" data-deal="duel" title="${tr('Desafiar para um duelo entre os jarls', 'Challenge to a duel between jarls')}">${img('holmgang')}<span>Holmgang<small>${tr('desafiar o jarl', 'challenge the jarl')}</small></span></button>`;
  const geldButton = (deal, name, payer) => `<button class="cmd ${game.w.clans[payer].silver < geld(game.w, payer) ? 'off' : ''}" data-deal="${deal}" title="${tr(`Trégua de ${GELD.truce / 60} minutos. Cada pagamento encarece o próximo`, `A ${GELD.truce / 60}-minute truce. Each payment makes the next one dearer`)}">${img('danegeld')}<span>${name}<small>${geld(game.w, payer)} ${tr('prata', 'silver')}</small></span></button>`;

  const sheetHead = (t) => `<div class="row head"><h2>${t}</h2><button data-close="1" aria-label="${tr('Fechar', 'Close')}" title="${tr('Fechar (Esc)', 'Close (Esc)')}">✕</button></div>`;

  function trainSheet() {
    const { w } = game, isles = Map.groupBy(townsOf(w, 0), (t) => t.region);
    return `${sheetHead(tr('Treinar o clã', 'Train the clan'))}
      <div class="row pick" role="group" aria-label="${tr('Tropa', 'Troop')}">${HIRES.map(([k, u]) => `<button class="cmd ${order.type === k ? 'on' : ''}" data-type="${k}" aria-pressed="${order.type === k}">${img(k)}${u.name}</button>`).join('')}</div>
      <div class="row pick"><button data-step="-1" aria-label="${tr('Menos uma', 'One fewer')}">−</button><b data-count></b><button data-step="1" aria-label="${tr('Mais uma', 'One more')}">+</button>${[5, 10, 20, 40].map((n) => `<button data-n="${n}">${n}</button>`).join('')}<button class="on go" data-go="1" title="${tr('Divide 3:2:1 entre cidades com foco Militar, Defesa e Economia', 'Split 3:2:1 between towns with Military, Defense and Economy focus')}"></button></div>
      <p data-why></p>
      ${[...isles].map(([region, towns]) => {
        const is = w.map.isles[region];
        return `<h3>${deposits(is).map(({ kind, rich }) => `${img(RESOURCES[kind].icon)}${tr(`Ilha de ${RESOURCES[kind].name}`, `${RESOURCES[kind].name} island`)} ${stars(rich)}`).join(' ')}</h3>${towns.map((t) => `<div class="line"><button class="cmd" data-town="${t.id}" title="${FOCUS[t.focus].name}${tr('. Clique para ir até lá', '. Click to go there')}">${img(t.focus)}${t.name}</button><span class="queue">${t.queue.map((q, i) => `<button data-town="${t.id}" data-drop="${i}" title="${tr(`Cancelar ${UNITS[q.type].name} e receber a prata de volta`, `Cancel the ${UNITS[q.type].name} and get the silver back`)}">${img(q.type)}</button>`).join('')}</span><b data-share="${t.id}"></b></div>`).join('')}`;
      }).join('')}`;
  }

  const TONE = { war: 'var(--bad)', pact: '#6fb4ff', ally: 'var(--gold)', truce: 'var(--bone)', neutral: 'var(--dim)' };
  function clansSheet() {
    const { w } = game, up = (i) => w.clans[i].alive;
    const short = (i) => (i ? shortName(CLANS[i]) : tr('Você', 'You'));
    const cell = (i, j) => {
      if (i === j || !up(i) || !up(j)) return '<td>–</td>';
      const r = relation(w, i, j);
      return `<td style="color:${TONE[stateIcon(r)]}" title="${short(i)} ${tr('e', 'and')} ${short(j)}: ${stateOf(r).toLowerCase()}">${img(stateIcon(r))}<span>${{ war: tr('Guerra', 'War'), pact: tr('Pacto', 'Pact'), ally: tr('Aliança', 'Alliance') }[stateIcon(r)] ?? stateOf(r)}</span><small data-pair="${i}${j}"></small></td>`;
    };
    return `${sheetHead(tr('Relações entre os clãs', 'Relations between the clans'))}
      <table><thead><tr><th>${tr('Clã', 'Clan')}</th>${CLANS.map((c, j) => `<th><span class="clan ${up(j) ? '' : 'dead'}" style="--c:${c.color}">${short(j)}</span></th>`).join('')}<th>${tr('Honra', 'Honor')}</th><th>${tr('O que acha de você', 'Opinion of you')}</th></tr></thead><tbody>${CLANS.map((c, i) => `<tr class="${up(i) ? '' : 'dead'}"><th>${i ? `<button class="clan" data-clan="${i}" style="--c:${c.color}" ${up(i) ? `title="${tr('Abrir o painel do clã', 'Open the clan panel')}"` : 'disabled'}>${short(i)}</button>` : `<span class="clan" style="--c:${c.color}">${tr('Você', 'You')}</span>`}</th>${CLANS.map((_, j) => cell(i, j)).join('')}<td title="${honorName(w.clans[i].honor)}">${Math.round(w.clans[i].honor)}</td><td>${!i ? '–' : up(i) ? moodName(w.opinion[i][0]).replace(/( de| com| a| to)? (você|you)$/, '') : tr('caiu', 'fallen')}</td></tr>`).join('')}</tbody></table>
      <p>${sealed(w) ? tr('Ragnarök: acabou o tempo dos acordos.', 'Ragnarök: the time for deals is over.') : w.final ? tr('Ragnarök: só há acordos enquanto existir um Grande Salão.', 'Ragnarök: deals exist only while a Great Hall stands.') : w.doom ? tr(`Ragnarök: a honra de todos cai e as muralhas enfraquecem. Para encerrá-lo, falta fazer as pazes com ${unsettled(w).map(short).join(', ')}. Tributos ajudam.`, `Ragnarök: the honor of all clans drops and walls weaken. To end it, you still need peace with ${unsettled(w).map(short).join(', ')}. Tributes help.`) : ''}</p>`;
  }

  const good = (k) => img(k === 'silver' ? 'silver' : RESOURCES[k].icon);
  const shortage = (lack) => lack.map(([k, n]) => tr(`${Math.ceil(n)} de ${GOODS[k].toLowerCase()}`, `${Math.ceil(n)} ${GOODS[k].toLowerCase()}`)).join(tr(' e ', ' and '));
  const price = (cost) => Object.entries(cost).map(([k, n]) => `${good(k)}${n}`).join(' ');
  function goodsSheet() {
    const { w } = game, pick = (f, v, html, off = '') => `<button class="cmd ${shop[f] === v ? 'on' : ''}" data-${f}="${v}" aria-pressed="${shop[f] === v}" ${off}>${html}</button>`;
    const buying = shop.mode === 'buy';
    return `${sheetHead(tr('Recursos e pesquisas', 'Resources and research'))}
      <div class="row stock">${STOCKS.map((k) => `<span title="${GOODS[k]}">${good(k)}<b data-stock="${k}"></b><small>${GOODS[k]} +${(yieldOf(w, 0, k) * 60).toFixed(1)}/min</small></span>`).join('')}</div>
      <h3>${tr('Pesquisas', 'Research')}</h3>
      ${Object.entries(RESEARCH).map(([id, r]) => {
        const level = w.clans[0].tech[id], top = techTop(id), cost = researchCost(w, 0, id), lack = cost && missing(w, 0, cost);
        return `<div class="study"><b>${r.name} <span class="pips" aria-label="${tr(`nível ${level} de ${top}`, `level ${level} of ${top}`)}">${'●'.repeat(level)}${'○'.repeat(top - level)}</span></b>${cost ? `<button class="cmd ${lack.length ? 'off' : 'on'}" data-study="${id}" title="${lack.length ? tr('Falta: ', 'Missing: ') + shortage(lack) : tr('Pesquisar', 'Research')}">${price(cost)}</button>` : `<span>${tr('completa', 'complete')}</span>`}<small>${r.hint(r.gain * Math.min(top, level + 1))}</small></div>`;
      }).join('')}
      <h3>${tr('Trocas', 'Trade')}</h3>
      <div class="row pick">${CLANS.map((c, i) => (i ? `<button class="clan ${shop.clan === i ? 'on' : ''}" data-who="${i}" style="--c:${c.color}" ${w.clans[i].alive ? '' : 'disabled'}>${shortName(c)}</button>` : '')).join('')}</div>
      <div class="row pick">${pick('mode', 'buy', tr('Comprar', 'Buy'))}${pick('mode', 'sell', tr('Vender', 'Sell'))}${STOCKS.map((k) => pick('good', k, good(k) + GOODS[k])).join('')}</div>
      <div class="row pick">${[10, 20, 40].map((n) => pick('lot', n, n)).join('')}${buying ? `<small>${tr('pagando com', 'paying with')}</small>${['silver', ...STOCKS].map((k) => pick('pay', k, good(k), `title="${GOODS[k]}" ${k === shop.good ? 'disabled' : ''}`)).join('')}` : ''}</div>
      <div class="row pick"><button class="on go" data-swap="1"></button></div><p data-why></p>`;
  }
  function ritesSheet() {
    const { w } = game, altar = altarOf(w, 0), c = w.clans[0];
    const pad = altar ?? townsOf(w, 0).flatMap((t) => towersOf(w, t)).find((o) => o.hp <= 0);
    return `${sheetHead(tr('Rituais', 'Rituals'))}
      ${altar?.level ? `<div class="row pick" title="${tr(`Matar ou perder uma tropa rende ${num(devotion(0, FAITH.battle))} de Fé`, `Killing or losing a troop yields ${num(devotion(0, FAITH.battle))} Faith`)}">${img("altar")}<span>${tr('Fé', 'Faith')}</span><div class="meter faith" style="--fill:#f0c463"><div data-faith></div></div><b data-faitht></b></div>
        <div class="study"><b>${tr('Oferenda', 'Offering')}</b><button class="cmd ${c.stock.fertile >= FAITH.food && c.faith < FAITH.max ? 'on' : 'off'}" data-offer="1">${good('fertile')}${FAITH.food}</button><small>+${devotion(0, FAITH.offer)} ${tr('de Fé', 'Faith')}</small></div>`
      : `<p>${altar ? tr('Altar em obra.', 'Altar being built.') : tr('Rituais pedem um altar, erguido em um dos lugares de torre das suas cidades.', 'Rituals need an altar, raised on one of the tower spots of your towns.')}</p>${pad ? `<div class="row pick"><button class="cmd on" data-pad="${pad.id}">${img('altar')}${altar ? tr('Ver o altar', 'Show the altar') : tr('Escolher o lugar', 'Choose the spot')}</button></div>` : tr('<p>Todos os lugares estão ocupados por torres.</p>', '<p>Every spot is taken by a tower.</p>')}`}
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
    text(el.querySelector('[data-rest]'), bar && w.time < c.riteAt ? tr(`Os deuses descansam por mais ${Math.ceil(c.riteAt - w.time)} s.`, `The gods rest for another ${Math.ceil(c.riteAt - w.time)} s.`) : '');
  }

  function updateGoods(el, text) {
    const { w } = game, { clan, mode, good: k, lot, pay } = shop;
    for (const s of STOCKS) text(el.querySelector(`[data-stock="${s}"]`), String(Math.floor(have(w, 0, s))));
    const name = clanOf(clan).name, buying = mode === 'buy', of = GOODS[k].toLowerCase();
    const cost = buying ? priceToBuy(w, clan, 0, k, lot, pay) : priceToSell(w, clan, 0, k, lot);
    const no = refuses(w, clan, 0), theirs = Math.floor(have(w, clan, buying ? k : 'silver')), mine = have(w, 0, buying ? pay : k);
    const why = !w.clans[clan].alive ? tr(`O ${name} caiu`, `The ${name} has fallen`) : no ? tr(`Sem comércio: o ${name} está ${no}`, `No trade: the ${name} is ${no}`).replace(/(está|is) (odeia|hates)/, '$2')
      : buying && theirs < lot ? tr(`O ${name} só tem ${theirs} de ${of}`, `The ${name} only has ${theirs} ${of}`) : !buying && theirs < cost ? tr(`O ${name} só tem ${theirs} de prata`, `The ${name} only has ${theirs} silver`)
        : mine < (buying ? cost : lot) ? tr(`Você não tem ${(buying ? GOODS[pay].toLowerCase() : of)} suficiente`, `You do not have enough ${(buying ? GOODS[pay].toLowerCase() : of)}`) : '';
    const go = el.querySelector('[data-swap]');
    text(go, buying ? tr(`Comprar ${lot} de ${of} por ${cost} de ${GOODS[pay].toLowerCase()}`, `Buy ${lot} ${of} for ${cost} ${GOODS[pay].toLowerCase()}`) : tr(`Vender ${lot} de ${of} por ${cost} de prata`, `Sell ${lot} ${of} for ${cost} silver`));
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
        text(n, warAt !== null ? tr(`em ${Math.max(0, Math.ceil(warAt - w.time))} s`, `in ${Math.max(0, Math.ceil(warAt - w.time))} s`) : '');
      }
      return;
    }
    const p = planTraining(w, 0, order.type, order.n), out = order.n - p.n;
    text(el.querySelector('[data-count]'), String(order.n));
    text(el.querySelector('[data-go]'), tr(`Treinar ${p.n} · ${Math.round(p.cost)} prata`, `Train ${p.n} · ${Math.round(p.cost)} silver`));
    el.querySelector('[data-go]').classList.toggle('off', !p.n);
    text(el.querySelector('[data-why]'), out ? tr(`${out} de fora: ${p.why}`, `${out} left out: ${p.why}`) : '');
    for (const { town, n } of p.plan) text(el.querySelector(`[data-share="${town.id}"]`), n ? `+${n}` : '');
  }

  const stars = (n) => '★'.repeat(n);
  function islePart(t) {
    const here = game.w.towns.filter((v) => v.region === t.region);
    const have = here.filter((v) => v.owner === 0).length;
    return deposits(game.w.map.isles[t.region]).map(({ kind, rich }) => {
      const r = RESOURCES[kind];
      return `<span class="isle" aria-label="${r.name}" data-hint="${r.hint(rich)} ${tr('com todas as cidades da ilha', 'when you hold every town on the island')}">${img(r.icon)}${r.name} ${stars(rich)} <small>${have}/${here.length} ${tr('suas', 'yours')}</small></span>`;
    }).join('');
  }

  function townPanel(t) {
    const mine = t.owner === 0, L = LEVELS[t.level];
    const next = LEVELS[t.level + 1];
    const gauge = (kind, name) => `<canvas data-bar="${kind}" width="128" height="16" role="img" aria-label="${name}" data-hint=""></canvas>`;
    const hire = ([k, u]) => {
      const needs = locked(game.w, 0, k) && tr(`Falta a pesquisa ${RESEARCH[u.needs].name}, em Recursos`, `Needs the ${RESEARCH[u.needs].name} research, in Resources`);
      const about = [needs, u.beats ? tr(`Vence ${UNITS[u.beats].name}`, `Beats the ${UNITS[u.beats].name}`) : u.hint ?? tr(`Leva tropas entre ilhas: ${u.cap} espaços`, `Carries troops between islands: ${u.cap} spaces`), sizeOf(k) > 1 && tr(`Ocupa ${sizeOf(k)} espaços`, `Takes up ${sizeOf(k)} spaces`)].filter(Boolean).join('. ');
      return `<button class="cmd" data-hire="${k}" aria-label="${u.name}" data-hint="${about}">${img(k)}${costOf(game.w, t, k)}${img('silver')}<kbd>${KEYS[k]}</kbd></button>`;
    };
    // no toque fica na fileira do foco, onde o painel já é da altura do mapa
    const queue = mine && t.queue.length ? `<div class="row queue">${[...Map.groupBy(t.queue.keys(), (i) => t.queue[i].type)].map(([k, at]) => `<button data-cancel="${at.at(-1)}" aria-label="${tr(`Cancelar ${UNITS[k].name}`, `Cancel the ${UNITS[k].name}`)}" data-hint="${tr('A prata volta', 'The silver comes back')}">${img(k)}${at.length}</button>`).join('')}${gauge('train', tr(`Treinando ${UNITS[t.queue[0].type].name}`, `Training a ${UNITS[t.queue[0].type].name}`))}</div>` : '';
    return `<div class="town"><div><div class="name"><h2>${t.name}</h2><small>${L.name}${mine ? '' : ` · ${clanOf(t.owner).name}`}</small>${mine ? `<span class="purse" data-folk aria-label="${tr('Prata por segundo', 'Silver per second')}" data-hint="">${img('silver')}<b></b></span>` : ''}</div>${islePart(t)}</div>
      <div class="gauges">${gauge('life', tr('Vida', 'Health'))}${mine ? gauge('grow', next ? tr(`Rumo a ${next.name}`, `Growing into a ${next.name}`) : tr('Nível máximo', 'Maximum level')) : ''}${forUser(queue, '')}</div></div>
      ${mine ? `<div class="row civic"><div class="row" role="group" aria-label="${tr('Foco da cidade', 'Town focus')}">${Object.entries(FOCUS).map(([k, f]) => `<button class="cmd ${t.focus === k ? 'on' : ''}" data-focus="${k}" aria-label="${f.name}" data-hint="${f.hint}" aria-pressed="${t.focus === k}">${img(k)}<span>${f.name}</span></button>`).join('')}</div>
      ${tool('data-act="rally"', 'rally', tr('Ponto de encontro', 'Rally point'), { hint: forUser(tr('Clique aqui e depois no mapa, ou use o botão direito: as novas tropas vão para lá', 'Click here and then on the map, or right-click: new troops will go there'), tr('Toque aqui e depois no mapa: as novas tropas vão para lá', 'Tap here and then on the map: new troops will go there')) })}<i class="split"></i>${towerButton(t)}${hallButton(t)}${forUser('', queue)}</div>
      <div class="row hire">${HIRES.map(hire).join('')}</div>`
      : `<p>${t.real ? tr('Fora de vista: dados da última visita. ', 'Out of sight: details from your last visit. ') : ''}${foe(game.w, 0, t.owner) ? '' : tr(`Sem guerra declarada. ${forUser('A e clique', 'Avançar e toque')}: ataque sem aviso (-${relation(game.w, 0, t.owner).state === 'pact' || truced(game.w, 0, t.owner) ? BETRAY : SURPRISE} de honra).`, `No war declared. ${forUser('A and click', 'Advance and tap')}: attack without warning (-${relation(game.w, 0, t.owner).state === 'pact' || truced(game.w, 0, t.owner) ? BETRAY : SURPRISE} honor).`)}</p>`}`;
  }

  // acordos que o clã romperia ao erguer o Grande Salão
  const bonds = () => others(game.w, 0).filter((c) => relation(game.w, 0, c).state === 'pact' || truced(game.w, 0, c)).length;
  function hallButton(t) {
    if (t.level < 3 || hallOf(game.w, 0)) return '';
    const lack = missing(game.w, 0, HALL.cost);
    const broken = bonds();
    return `<button class="cmd ${lack.length ? 'off' : 'on'}" data-raise="1" aria-label="${tr('Grande Salão', 'Great Hall')}" data-hint="${tr(`${HALL.time} s de obra, e todos a veem. Pronta e de pé por ${HALL.hold / 60} minutos, dá a vitória só a você. Se a cidade cair, ela se perde. Todos os clãs entram em guerra com você, sem acordo possível${broken ? `: rompe ${broken > 1 ? `${broken} acordos` : 'um acordo'}, -${broken * BETRAY} de honra` : ''}`, `Takes ${HALL.time} s to build, and everyone sees it. If it stands for ${HALL.hold / 60} minutes once finished, you alone win. If the town falls, it is lost. Every clan goes to war with you, with no deals possible${broken ? `: breaks ${broken > 1 ? `${broken} deals` : 'a deal'}, -${broken * BETRAY} honor` : ''}`)}">${img('hall')}${price(HALL.cost)}</button>`;
  }
  // leva ao lugar livre ou, sem nenhum, à torre mais baixa
  function towerButton(t) {
    const own = towersOf(game.w, t), to = own.toSorted((a, b) => a.level - b.level || a.work - b.work)[0];
    return `<button class="cmd" data-tower="${to.id}" aria-label="${tr('Torres', 'Towers')}" data-hint="${tr('Ver os lugares de torre e altar desta cidade', 'Show the tower and altar spots of this town')}">${img('tower')}<span>${tr('Torres', 'Towers')}</span> ${own.filter((o) => o.level).length}/${own.length}</button>`;
  }
  function towerPanel(t) {
    const mine = t.owner === 0, now = statsOf(t), next = nextTower(t), other = towersOf(game.w, t.town).find((o) => o !== (t.real ?? t));
    const stat = (k, name) => `${name} <b>${now ? now[k] : next[k]}</b>${now && next ? ` → ${next[k]}` : ''}`;
    const lack = mine && next && missing(game.w, 0, next.cost), poor = missing(game.w, 0, ALTAR.cost).length, name = (o) => (o.altar ? 'Altar' : o.level ? tr(`Outra torre (${o.level})`, `Other tower (${o.level})`) : tr('Outro lugar', 'Other spot'));
    return `<div class="town"><div><h2>${t.level ? t.altar ? 'Altar' : tr(`Torre arqueira ${t.level}`, `Archer tower ${t.level}`) : t.altar ? tr('Altar em obra', 'Altar being built') : tr('Lugar para torre', 'Tower spot')}</h2><small>${t.town.name} · ${clanOf(t.owner).name}</small></div>
      <div class="meters">${t.hp ? `<span>${tr('Vida', 'Health')}</span><div class="meter" style="--fill:#7ddc6a"><div data-hp></div></div><span data-hpt></span>` : ''}${t.work ? `<span>${tr('Em obra', 'Building')}</span><div class="meter" style="--fill:#f0c463"><div data-work></div></div><span data-workt></span>` : ''}</div></div>
      <p>${t.altar ? `${mine ? tr(`+${Math.round(faithRate(game.w, 0) * 60)} de Fé por minuto. `, `+${Math.round(faithRate(game.w, 0) * 60)} Faith per minute. `) : ''}${tr('Se cair, metade da Fé se perde.', 'If it falls, half of the Faith is lost.')}` : [['dmg', tr('Dano', 'Damage')], ['range', tr('Alcance', 'Range')], ['sight', tr('Visão', 'Sight')], ['hp', tr('Vida', 'Health')]].map(([k, n]) => stat(k, n).replaceAll('.', tr(',', '.'))).join(' · ')}</p>
      ${mine ? `<div class="row">${next && !t.work ? `<button class="cmd ${lack.length ? 'off' : 'on'}" data-build="1" title="${lack.length ? tr('Falta: ', 'Missing: ') + shortage(lack) : tr('Atira sozinha nos inimigos e enxerga longe na névoa', 'Shoots enemies on its own and sees far into the fog')}">${img('tower')}${t.level ? tr('Melhorar', 'Upgrade') : tr('Construir', 'Build')} ${price(next.cost)}<small>${next.time} s</small></button>` : t.work || t.altar ? '' : `<small>${tr('Nível máximo', 'Maximum level')}</small>`}${!t.hp && !altarOf(game.w, 0) ? `<button class="cmd ${poor ? 'off' : 'on'}" data-build="altar" title="${tr('Rende Fé para os rituais. Um por clã', 'Yields Faith for rituals. One per clan')}">${img('altar')}Altar ${price(ALTAR.cost)}<small>${ALTAR.time} s</small></button>` : ''}${t.altar && t.level ? `<button class="cmd on" data-act="rites">${img('altar')}${tr('Rituais', 'Rituals')}<kbd>B</kbd></button>` : ''}
        <button class="cmd" data-tower="${other.id}">${name(other)}</button><button class="cmd" data-home="1">${img('town')}${t.town.name}</button></div>
        ${lack?.length && !t.work ? `<p>${tr('Falta', 'Missing')} ${shortage(lack)}.${lack.some(([k]) => k === 'timber') ? tr(' Madeira também se compra em Recursos.', ' Timber can also be bought in Resources.') : ''}</p>` : ''}`
      : `<p>${t.real ? tr('Fora de vista: dados da última visita. ', 'Out of sight: details from your last visit. ') : ''}${tr(`Tomar ${t.town.name} dá as torres a você, um nível abaixo.`, `Capturing ${t.town.name} gives you its towers, one level lower.`)}</p>`}`;
  }

  // experiência: o caminho de uma tropa sozinha ou a contagem do grupo
  function career(sel) {
    const [u] = sel;
    if (sel.length > 1) return ranksOf(sel) && ` · ${ranksOf(sel)}`;
    if (u.type === 'ship') return '';
    if (u.type === 'jarl') return ` · ${UNITS.jarl.name}, ${u.kills} ${u.kills === 1 ? tr('abate', 'kill') : tr('abates', 'kills')}`;
    const next = RANKS[u.rank + 1];
    return ` · ${RANKS[u.rank].name}, ${next ? tr(`${u.kills} de ${next.kills} abates para ${next.name}`, `${u.kills} of ${next.kills} kills to ${next.name}`) : tr(`${u.kills} abates`, `${u.kills} kills`)}${drills(game.w, u) ? tr(` · treinando ${Math.floor((u.drill / DRILL) * 100)}%`, ` · drilling ${Math.floor((u.drill / DRILL) * 100)}%`) : ''}`;
  }

  // em ilha sem cidade sua dá para acampar
  const homeless = (sel) => { const u = sel.find((o) => o.type !== 'ship' && o.region > 0); return !!u && !townsOf(game.w, 0).some((t) => t.region === u.region); };
  const campTool = (sel) => {
    const { no } = campPlan(game.w, sel), old = campOf(game.w, 0), { silver, timber } = CAMP.cost;
    return tool('data-act="camp"', 'camp', tr('Acampar', 'Make camp'), { key: 'K', off: !!no, hint: no ?? tr(`${silver} de prata e ${timber} de madeira, ${CAMP.time} s de obra. Cura as tropas em volta${old ? '. O acampamento atual é desmontado' : ''}`, `${silver} silver and ${timber} timber, ${CAMP.time} s to build. Heals the troops around it${old ? '. Your current camp is taken down' : ''}`) });
  };
  function campPanel(c) {
    const mine = c.owner === 0, { w } = game, on = gathers(w, 0);
    const goods = islet(w, c.region) ? deposits(w.map.isles[c.region]).map(({ kind, rich }) => { const r = RESOURCES[kind]; return `<span class="isle" aria-label="${r.name}" data-hint="${r.hint(rich)}">${img(r.icon)}${r.name} ${stars(rich)}</span>`; }).join('') : '';
    return `<div class="town"><div><div class="name"><h2>${tr('Acampamento de guerra', 'War camp')}</h2><small>${mine ? '' : clanOf(c.owner).name}</small></div>${goods}</div>
      <div class="meters"><span>${tr('Vida', 'Health')}</span><div class="meter" style="--fill:#7ddc6a"><div data-hp></div></div><span data-hpt></span>${c.work ? `<span>${tr('Em obra', 'Building')}</span><div class="meter" style="--fill:#f0c463"><div data-work></div></div><span data-workt></span>` : ''}</div></div>
      <p>${c.real ? tr('Fora de vista: dados da última visita.', 'Out of sight: details from your last visit.') : !mine ? '' : c.work ? tr(`Deixe tropas que somem ${CAMP.crew} espaços paradas ao lado até a obra acabar.`, `Keep troops worth ${CAMP.crew} spaces standing next to it until it is built.`) : tr(`Cura ${Math.round(CAMP.heal * 100)}% da vida por segundo a até ${CAMP.reach} tiles.`, `Heals ${Math.round(CAMP.heal * 100)}% of health per second within ${CAMP.reach} tiles.`)}</p>
      ${mine ? `<div class="row">${tool('data-act="gather"', 'rally', tr('Reunir recrutas aqui', 'Gather recruits here'), { on, n: `<span>${tr('Reunir aqui', 'Gather here')}</span>`, hint: tr('As novas tropas de todas as cidades vêm para cá, de drakkar se preciso', 'New troops from every town come here, by longship if needed') })}</div>` : ''}`;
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
    const units = [...by].map(([k, us]) => tool(`data-only="${k}"`, k, `${us.length} ${us.length > 1 ? UNITS[k].plural : UNITS[k].name}`, { n: us.length, hint: tr('Selecionar só este tipo', 'Select only this type') }));
    if (veterans && veterans < sel.length) units.push(tool('data-only="rank"', 'honor', tr(`${veterans} com experiência`, `${veterans} experienced`), { n: veterans, hint: tr('Selecionar só calejados e veteranos', 'Select only hardened troops and veterans') }));
    const orders = [
      tool('data-act="attack"', 'attack', tr('Avançar', 'Advance'), { key: 'A', hint: tr('Ir atacando pelo caminho', 'Attack along the way') }),
      sel.some((u) => u.type !== 'ship') && tool('data-act="draw"', 'formation', tr('Formação', 'Formation'), { key: 'D', on: game.drawing, hint: tr('Arraste no mapa para traçar onde as tropas se posicionam', 'Drag on the map to draw where the troops stand') }),
      (off || sel.some((u) => u.type !== 'ship' || u.cargo.length)) && tool('data-act="raid"', off ? 'ship' : 'tribute', off ? tr('Fugir', 'Flee') : tr('Pilhar', 'Plunder'), { key: 'L', on: off || game.attack === 'raid', hint: off ? tr('Embarcar todos e voltar para a sua cidade mais próxima', 'Board everyone and return to your nearest town') : tr('Derrubar casas de uma cidade inimiga e levar a prata de drakkar', 'Tear down houses of an enemy town and carry the silver off by longship') }),
      homeless(sel) && campTool(sel),
      tool('data-act="stop"', 'stop', tr('Parar', 'Stop'), { key: 'S' }),
      short.length && tool('data-act="lengthen"', 'timber', docked ? tr(`Alongar: ${wood * docked} de madeira`, `Lengthen: ${wood * docked} timber`) : tr('Alongar: só no porto', 'Lengthen: only at a port'), { off: !docked || missing(game.w, 0, UNITS.ship.longer).length, hint: tr(`+${RESEARCH.hull.gain} espaços em cada drakkar parado em um porto seu ou de clã com pacto, por ${wood} de madeira cada`, `+${RESEARCH.hull.gain} spaces for each longship docked at a port of yours or of a clan you have a pact with, for ${wood} timber each`) }),
      sel.some(torches) && tool('data-act="torch"', 'fire', tr('Flechas incendiárias', 'Fire arrows'), { key: 'I', on: lit(sel), hint: `${[by.has('bow') && tr(`Arqueiros: ${FIRE.cost.timber} de madeira por flecha em construções e árvores (Avançar em uma árvore)`, `Archers: ${FIRE.cost.timber} timber per arrow at buildings and trees (Advance on a tree)`), by.has('skadi') && tr(`Guarda Skadi: ${FIRE.ship.cost.timber} de madeira por flecha em barcos`, `Skadi Guard: ${FIRE.ship.cost.timber} timber per arrow at ships`)].filter(Boolean).join('. ')}${tr('. A chuva apaga', '. Rain puts it out')}${by.has('bow') ? tr(', a ventania espalha', ', a gale spreads it') : ''}` }),
      forUser(tool('data-act="recall"', 'home', tr('Recolher', 'Recall'), { key: 'G', hint: tr('Voltar para as cidades: 3 para Defesa, 2 para Economia, 1 para Militar', 'Return to your towns: 3 to Defense, 2 to Economy, 1 to Military') }), tool('data-act="chain"', 'chain', tr('Encadear', 'Queue'), { on: game.chain, hint: tr('A próxima ordem entra na fila, sem trocar a atual', 'The next order joins the queue without replacing the current one') })),
    ];
    return `<div class="row head"><h2>${sel.length === 1 ? nameOf(game.w, sel[0]) ?? only.name : only ? `${sel.length} ${only.plural}` : tr(`${sel.length} tropas`, `${sel.length} troops`)}</h2><small data-army></small>${forUser('', `<span class="row">${[1, 2, 3].map((n) => `<button data-save="${n}" aria-label="${tr(`Guardar no grupo ${n}`, `Save to group ${n}`)}" data-hint="">+${n}</button>`).join('')}<button data-act="clear" aria-label="${tr('Limpar seleção', 'Clear selection')}" data-hint="">✕</button></span>`)}</div>
      <div class="kit"><div class="row units" role="group" aria-label="${tr('Unidades', 'Units')}">${units.join('')}</div><div class="row" role="group" aria-label="${tr('Comandos de batalha', 'Battle commands')}">${orders.filter(Boolean).join('')}</div></div>
      <p>${cargo ? tr(`${cargo} a bordo. ${forUser('Botão direito', 'Toque')} em uma ilha para desembarcar.`, `${cargo} aboard. ${forUser('Right-click', 'Tap')} an island to land them.`) : sel.length === 1 && only === UNITS.ship ? tr(`${seats(sel[0])} espaços a bordo.`, `${seats(sel[0])} spaces aboard.`) : only?.beats || only?.hint ? `${only.hint ?? tr(`Vence ${UNITS[only.beats].name}`, `Beats the ${UNITS[only.beats].name}`)}.` : ''}</p>`;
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
      return `<button class="clan ${up ? '' : 'dead'} ${game.clan === i ? 'open' : ''}" ${up ? '' : 'disabled'} data-clan="${i}" style="--c:${c.color}" title="${i ? `${c.name}: ${up ? stateOf(r) : tr('caiu', 'fallen')}, ${tr(`honra ${Math.round(w.clans[i].honor)}. Clique para negociar`, `honor ${Math.round(w.clans[i].honor)}. Click to negotiate`)}` : `${tr('Sua honra', 'Your honor')}: ${honorName(w.clans[0].honor)}`}"><span>${i ? shortName(c) : tr('Você', 'You')}</span><b${i && game.fog ? ` title="${tr('Cidades que você conhece', 'Towns you know of')}"` : ''}>${known(i) || (up && i ? '?' : 0)}</b>${i ? (up ? img(stateIcon(r)) : '') : `${img('honor')}<b>${Math.round(w.clans[0].honor)}</b>`}</button>`;
    }).join('');
    if (chips !== clansKey) { clansKey = chips; $('clans').innerHTML = chips; }

    const offers = w.offers.filter((f) => f.to === 0);
    const ok = offers.map((f) => f.from + f.kind).join();
    if (ok !== offerKey) {
      offerKey = ok;
      $('offers').innerHTML = offers.map((f) => `<div class="plate offer" style="--c:${clanOf(f.from).color}"><p>${f.kind === 'trade' ? good(f.k) : img(f.kind === 'peace' ? 'neutral' : f.m ? 'danegeld' : f.kind)}<b>${clanOf(f.from).name}</b> ${f.kind === 'trade' ? tr(`quer comprar ${f.n} de ${GOODS[f.k].toLowerCase()} por ${f.m} de prata`, `wants to buy ${f.n} ${GOODS[f.k].toLowerCase()} for ${f.m} silver`) : f.kind === 'holmgang' ? tr('desafia o seu jarl para o holmgang', 'challenges your jarl to holmgang') : f.kind === 'peace' ? tr('pede paz', 'asks for peace') : f.m ? tr(`${f.kind === 'geld' ? 'oferece' : 'cobra'} ${f.m} de prata por uma trégua de ${GELD.truce / 60} minutos`, `${f.kind === 'geld' ? 'offers' : 'demands'} ${f.m} silver for a ${GELD.truce / 60}-minute truce`) : f.kind === 'ally' ? `${tr('propõe uma aliança: cada um entra nas guerras do outro', 'offers an alliance: each joins the wars of the other')}${allyWars(f.from)}` : tr('propõe um pacto: comércio e não agressão', 'offers a pact: trade and non-aggression')}</p><div class="row"><button class="on" data-yes="1" data-kind="${f.kind}" data-from="${f.from}">${tr('Aceitar', 'Accept')}</button><button data-yes="0" data-kind="${f.kind}" data-from="${f.from}">${tr('Recusar', 'Refuse')}</button><small data-left></small></div></div>`).join('');
    }
    $('offers').querySelectorAll('[data-left]').forEach((el, i) => { el.textContent = `${Math.ceil(offers[i].until - w.time)} s`; });
    const seats = w.towns.filter((o) => o.hall), sk = seats.map((o) => o.id + ':' + o.owner + !!o.hall.work + (o.fire > 0)).join();
    if (sk !== hallKey) {
      hallKey = sk;
      $('halls').innerHTML = seats.map((o) => `<button class="plate" data-seat="${o.id}" style="--c:${clanOf(o.owner).color}" title="${tr('Ir até o Grande Salão', 'Go to the Great Hall')}">${img('hall')}<span><b>${tr('Grande Salão', 'Great Hall')}</b><small>${o.owner ? clanOf(o.owner).name : tr('Seu', 'Yours')}${o.hall.work ? tr(' · em obra', ' · being built') : ''}</small></span>${o.fire > 0 ? img('fire') : ''}<b data-left></b></button>`).join('');
    }
    $('halls').querySelectorAll('[data-left]').forEach((el, i) => { const s = clock(Math.ceil(seats[i].hall.work || seats[i].hall.hold)); if (el.textContent !== s) el.textContent = s; });
    const idle = actions.idleTroops().length;
    $('idle').hidden = !idle;
    $('idle').innerHTML = `${img('pop')}${idle} ${idle === 1 ? tr('parada', 'idle') : tr('paradas', 'idle')} <kbd>.</kbd>`;

    const groups = Object.entries(game.groups).map(([n, g]) => [n, g.filter((u) => u.hp > 0).length]).filter(([, n]) => n);
    const chipsG = groups.map(([n, c]) => `<button data-group="${n}" title="${tr(`Chamar o grupo ${n}`, `Call group ${n}`)}">${n}<small>${c}</small></button>`).join('');
    if ($('groups').innerHTML !== chipsG) $('groups').innerHTML = chipsG;

    updateSheet();
    const tw = sel[0]?.kind === 'tower' ? look(sel[0]) : null;
    const t = sel[0]?.kind === 'town' ? look(sel[0]) : null;
    const cp = sel[0]?.kind === 'camp' ? look(sel[0]) : null;
    // só recria o painel quando algo estrutural muda, para não engolir cliques
    const cl = !t && !sel.length && game.clan;
    const k = game.touch + '' + game.chain + game.drawing + (cp ? ['m', cp.id, !!cp.real, !!cp.work, gathers(w, 0)].join() : tw ? ['w', tw.id, !!tw.real, tw.owner, tw.level, tw.altar, !!altarOf(w, 0), tw.altar && faithRate(w, 0), w.clans[0].silver >= ALTAR.cost.silver, !!tw.work, !!tw.hp, towersOf(w, tw.town).map((o) => o.level), tw.owner === 0 && nextTower(tw) && missing(w, 0, nextTower(tw).cost).map(([r, n]) => r + Math.ceil(n))].join() : cl ? ['c', cl, Math.round(w.clans[cl].honor), moodName(w.opinion[cl][0]), sealed(w), !!barredDuel(w, 0, cl), !!hallOf(w, cl), !!hallOf(w, 0), ...[0, cl].flatMap((o) => [geld(w, o), w.clans[o].silver >= geld(w, o)]), w.doom, ...w.rel[cl].map((r) => r && stateOf(r))].join() : t ? ['t', t.id, !!t.real, locked(w, 0, 'dane'), locked(w, 0, 'shield'), locked(w, 0, 'skadi'), t.owner, t.level, t.focus, !hallOf(w, 0) && !missing(w, 0, HALL.cost).length, bonds(), !!hallOf(w, t.owner), townsOf(w, 0).length, t.owner > 0 && stateOf(relation(w, 0, t.owner)), t.queue.map((q) => q.type), towersOf(w, t).map((o) => o.level + ':' + !!o.work)].join() : 'u' + sel.map((u) => u.id + ':' + (u.cargo?.length ?? 0) + u.rank + !!u.torch + u.hull).join() + growable(w, sel).map((s) => moored(w, s)).join() + !missing(w, 0, UNITS.ship.longer).length + raiders(sel).length + (game.attack === 'raid') + (homeless(sel) ? campPlan(w, sel).no ?? 'k' + !!campOf(w, 0) : ''));
    $('panel').hidden = !cl && !sel.length && localStorage.getItem('semDica') === '1';
    if (k !== key) {
      key = k;
      hint(); // o botão do balão vai sumir
      $('panel').innerHTML = cp ? campPanel(cp) : tw ? towerPanel(tw) : cl ? clanPanel(cl) : t ? townPanel(t) : sel.length ? armyPanel(sel) : `<div class="row head"><h2>${clanOf(0).name}</h2><button data-tip="1" aria-label="${tr('Fechar dica', 'Close tip')}" title="${tr('Fechar dica', 'Close tip')}">✕</button></div><p>${forUser(tr('Clique em uma cidade para escolher o foco e recrutar, ou arraste uma caixa sobre suas tropas. <kbd>F</kbd> seleciona o exército inteiro.', 'Click a town to choose its focus and recruit, or drag a box over your troops. <kbd>F</kbd> selects the whole army.'), tr('Toque em uma cidade para escolher o foco e recrutar. Para selecionar tropas, toque nelas ou segure o dedo e arraste.', 'Tap a town to choose its focus and recruit. To select troops, tap them or hold your finger down and drag.'))}</p>`;
    }
    const set = (q, frac) => { const el = $('panel').querySelector(q); if (el) el.style.width = Math.min(100, frac * 100) + '%'; };
    if (cp) {
      set('[data-hp]', cp.hp / cp.maxHp);
      $('panel').querySelector('[data-hpt]').textContent = `${Math.ceil(cp.hp)}/${cp.maxHp}${cp.fire ? tr(' · em chamas', ' · on fire') : ''}`;
      if (cp.work) { set('[data-work]', 1 - cp.work / CAMP.time); $('panel').querySelector('[data-workt]').textContent = `${Math.ceil(cp.work)} s`; }
    } else if (tw) {
      if (tw.hp) { set('[data-hp]', tw.hp / maxHp(tw)); $('panel').querySelector('[data-hpt]').textContent = `${Math.ceil(tw.hp)}/${maxHp(tw)}${tw.fire ? tr(' · em chamas', ' · on fire') : ''}`; }
      if (tw.work) { set('[data-work]', 1 - tw.work / nextTower(tw).time); $('panel').querySelector('[data-workt]').textContent = `${Math.ceil(tw.work)} s`; }
    } else if (cl) {
      const r = relation(w, 0, cl);
      $('panel').querySelector('[data-soon]').textContent = r.warAt !== null ? tr(`em ${Math.max(0, Math.ceil(r.warAt - w.time))} s`, `in ${Math.max(0, Math.ceil(r.warAt - w.time))} s`) : truced(w, 0, cl) ? clock(r.truce - w.time) : '';
    } else if (t) {
      const gauge = (kind, frac, text) => {
        const c = $('panel').querySelector(`[data-bar=${kind}]`), g = c.getContext('2d');
        c.dataset.hint = text;
        g.clearRect(0, 0, 128, 16);
        g.drawImage(cityBarSprite(kind, t.level, frac).canvas, 0, 0);
      };
      gauge('life', t.hp / maxHp(t), `${Math.ceil(t.hp)}/${Math.round(maxHp(t))}${t.fire ? tr(' · em chamas', ' · on fire') : ''}`);
      if (t.owner === 0) {
        const f = $('panel').querySelector('[data-folk]');
        f.querySelector('b').textContent = `+${townIncome(t).toFixed(1)}`;
        f.dataset.hint = tr(`${t.folk} de ${jobs(t)} cidadãos trabalhando. Sem eles, a cidade rende só um quarto`, `${t.folk} of ${jobs(t)} citizens working. Without them, the town yields only a quarter`);
        const L = LEVELS[t.level], left = (L.grow - t.grow) / growth(w, t);
        gauge('grow', t.level < 3 ? t.grow / L.grow : 1, t.level < 3 ? (w.time - t.lastHit < 8 && t.lastHit > 0 ? tr('Parada: sob ataque', 'Halted: under attack') : tr(`Faltam ${clock(left)}`, `${clock(left)} left`)) : '');
        if (t.queue.length) gauge('train', t.progress, tr(`Falta ${clock(Math.ceil((1 - t.progress) / trainRate(w, t)))}`, `${clock(Math.ceil((1 - t.progress) / trainRate(w, t)))} left`));
        for (const b of $('panel').querySelectorAll('[data-hire]')) b.classList.toggle('off', locked(w, 0, b.dataset.hire) || w.clans[0].silver < costOf(w, t, b.dataset.hire) || (b.dataset.hire === 'ship' ? fleetSize(w, 0) >= SHIP_MAX : used + sizeOf(b.dataset.hire) > cap));
      }
    } else if (sel.length) {
      const hp = sel.reduce((s, u) => s + u.hp, 0) / sel.reduce((s, u) => s + u.maxHp, 0);
      const hid = sel.filter((u) => u.hidden).length;
      const ablaze = sel.filter((u) => u.blaze > 0).length, afire = sel.filter((u) => u.type === 'ship' && u.fire > 0).length;
      $('panel').querySelector('[data-army]').textContent = `${Math.round(hp * 100)}% ${tr('de vida', 'health')}${hid ? tr(` · ${hid} escondida${hid > 1 ? 's' : ''}`, ` · ${hid} hidden`) : ''}${ablaze ? tr(` · ${ablaze} em pânico`, ` · ${ablaze} panicking`) : ''}${afire ? tr(` · ${afire} em chamas`, ` · ${afire} on fire`) : ''}${career(sel)}`;
    }
    if (hinting) hint(hinting); // os números do balão andam com o jogo
    updateGuide();
  }

  const HELP = () => forUser(HELP_MOUSE, HELP_TOUCH);
  const HELP_TOUCH = tr(`<dl><dt>Tocar em tropa, cidade ou torre</dt><dd>Selecionar (duas vezes: todas do tipo)</dd><dt>Tocar no mapa ou no inimigo</dt><dd>Mover ou atacar com as tropas selecionadas. Em outra ilha, chama um drakkar; no navio, embarca</dd>
    <dt>Arrastar</dt><dd>Mover a câmera</dd><dt>Segurar e arrastar</dt><dd>Caixa de seleção</dd><dt>Pinça</dt><dd>Zoom</dd><dt>Avançar e tocar</dt><dd>Ir atacando pelo caminho</dd><dt>Formação e arrastar</dt><dd>Traçar onde as tropas ficam</dd>
    <dt>Pilhar e tocar</dt><dd>Roubar prata de uma cidade inimiga. Fugir: embarcar e voltar</dd><dt>Acampar</dt><dd>Em ilha sem cidade sua: cura as tropas em volta</dd>
    <dt>+1 +2 +3</dt><dd>Guardar as tropas em um grupo</dd></dl>`, `<dl><dt>Tap a troop, town or tower</dt><dd>Select it (twice: all of that type)</dd><dt>Tap the map or an enemy</dt><dd>Move or attack with the selected troops. On another island, calls a longship; on a ship, boards it</dd>
    <dt>Drag</dt><dd>Move the camera</dd><dt>Hold and drag</dt><dd>Selection box</dd><dt>Pinch</dt><dd>Zoom</dd><dt>Advance and tap</dt><dd>Attack along the way</dd><dt>Formation and drag</dt><dd>Draw where the troops stand</dd>
    <dt>Plunder and tap</dt><dd>Steal silver from an enemy town. Flee: board and return</dd><dt>Make camp</dt><dd>On an island with no town of yours: heals the troops around it</dd>
    <dt>+1 +2 +3</dt><dd>Save the troops to a group</dd></dl>`);
  const HELP_MOUSE = tr(`<dl><dt>Arrastar</dt><dd>Selecionar tropas</dd><dt>Botão direito</dt><dd>Mover, atacar, embarcar. Em outra ilha, chama um drakkar</dd>
    <dt>A + clique</dt><dd>Avançar atacando</dd><dt>D + arrastar</dt><dd>Traçar a formação</dd><dt>Shift</dt><dd>Encadear ordens</dd>
    <dt>P</dt><dd>Pausar o jogo e dar ordens</dd>
    <dt>I</dt><dd>Flechas incendiárias dos arqueiros e da Guarda Skadi</dd><dt>L + clique</dt><dd>Pilhar uma cidade inimiga. L de novo: fugir</dd>
    <dt>K</dt><dd>Acampar em ilha sem cidade sua</dd>
    <dt>Q W E Z N U R</dt><dd>Recrutar na cidade</dd><dt>T · C · X · B</dt><dd>Treinar · relações · recursos · rituais</dd><dt>Shift + 1-9</dt><dd>Criar grupo (1-9 chama)</dd>
    <dt>F · H · J · .</dt><dd>Exército · capital · jarl · paradas</dd><dt>G</dt><dd>Recolher às cidades</dd><dt>Espaço</dt><dd>Ir ao último alerta</dd>
    <dt>Setas ou borda</dt><dd>Mover a câmera</dd><dt>Roda</dt><dd>Zoom</dd></dl>`, `<dl><dt>Drag</dt><dd>Select troops</dd><dt>Right-click</dt><dd>Move, attack, board. On another island, calls a longship</dd>
    <dt>A + click</dt><dd>Advance attacking</dd><dt>D + drag</dt><dd>Draw the formation</dd><dt>Shift</dt><dd>Queue orders</dd>
    <dt>P</dt><dd>Pause the game and give orders</dd>
    <dt>I</dt><dd>Fire arrows for archers and the Skadi Guard</dd><dt>L + click</dt><dd>Plunder an enemy town. L again: flee</dd>
    <dt>K</dt><dd>Make camp on an island with no town of yours</dd>
    <dt>Q W E Z N U R</dt><dd>Recruit in the town</dd><dt>T · C · X · B</dt><dd>Train · relations · resources · rituals</dd><dt>Shift + 1-9</dt><dd>Create group (1-9 calls it)</dd>
    <dt>F · H · J · .</dt><dd>Army · capital · jarl · idle troops</dd><dt>G</dt><dd>Recall to towns</dd><dt>Space</dt><dd>Go to the last alert</dd>
    <dt>Arrows or edge</dt><dd>Move the camera</dd><dt>Wheel</dt><dd>Zoom</dd></dl>`);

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
  const CONFIG = `<button class="cmd" data-config="1">${img('config')}${tr('Configurações', 'Settings')}</button>`;
  // janela por cima do menu: fechar não perde o que já foi escolhido nele
  const box = $('config');
  function config() {
    const slider = (key, name) => `<label class="slide"><span>${name}</span><input type="range" data-set="${key}" min="0" max="100" step="5" value="${Math.round(settings[key] * 100)}"><output>${Math.round(settings[key] * 100)}%</output></label>`;
    box.innerHTML = `<h1>${tr('Configurações', 'Settings')}</h1>
      <div class="slide" role="group" aria-label="${tr('Tamanho da interface', 'Interface size')}"><span>Interface</span><div class="row">${SIZES.map(([k, n]) => `<button data-ui="${k}">${n}</button>`).join('')}</div></div>
      <p data-fit></p>
      <div class="slide" role="group" aria-label="${tr('Idioma', 'Language')}"><span>${tr('Idioma', 'Language')}</span><div class="row">${Object.entries(LANGS).map(([k, n]) => `<button class="${k === LANG ? 'on' : ''}" data-speak="${k}" lang="${k}" aria-pressed="${k === LANG}">${n}</button>`).join('')}</div></div>
      <p data-kept role="status"></p>
      ${slider('fx', tr('Sons', 'Sounds'))}${slider('music', tr('Música', 'Music'))}
      <p data-muted></p>
      <label class="check"><input type="checkbox" data-blood ${settings.blood ? 'checked' : ''}><span><b>${tr('Sangue', 'Blood')}</b></span></label>
      <div class="row"><button class="big">${tr('Fechar', 'Close')}</button></div>`;
    box.querySelector('.big').onclick = () => box.close();
    const sync = () => {
      for (const b of box.querySelectorAll('[data-ui]')) { const on = +b.dataset.ui === settings.ui; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
      box.querySelector('[data-fit]').textContent = game.ui < settings.ui ? tr('Nesta tela a interface não cabe maior que isso.', 'The interface cannot get any bigger on this screen.') : '';
      box.querySelector('[data-muted]').innerHTML = game.sound.muted ? `${tr('O jogo está mudo.', 'The game is muted.')} <button data-unmute="1">${tr('Ligar o som', 'Turn sound on')}</button>` : '';
    };
    box.onclick = (e) => {
      const { ui, unmute, speak } = e.target.dataset;
      if (ui) actions.set('ui', +ui);
      if (unmute) actions.mute();
      if (speak && speak !== LANG) actions.speak(speak).then((ok) => { if (!ok) box.querySelector('[data-kept]').textContent = tr('Não deu para salvar a partida, então o idioma não mudou.', 'The match could not be saved, so the language did not change.'); });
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
    if (e.isle === '') return '<b class="unseen">?</b>';
    if (e.isle) return `<img class="chart" alt="" src="${isleSprite(e.isle).toDataURL()}">`;
    const s = e.town !== undefined ? townSprite(e.town, 0) : e.tower ? towerSprite(e.tower, 0) : e.altar ? altarSprite(0) : e.camp ? campSprite(0) : null;
    return s ? `<img alt="" src="${s.canvas.toDataURL()}">` : img(e.icon);
  };
  function dictionary(at = 0) {
    const el = $('dict');
    el.innerHTML = `<div class="row head"><h1>${tr('Dicionário', 'Dictionary')}</h1><button data-close="1" aria-label="${tr('Fechar', 'Close')}" title="${tr('Fechar (Esc)', 'Close (Esc)')}">✕</button></div>
      <div class="row tabs" role="group" aria-label="${tr('Assunto', 'Topic')}">${CHAPTERS.map((c, i) => `<button class="cmd ${i === at ? 'on' : ''}" data-at="${i}" aria-pressed="${i === at}">${img(c.icon)}${c.name}</button>`).join('')}</div>
      <div class="entries" tabindex="0" role="region" aria-label="${CHAPTERS[at].name}">${CHAPTERS[at].entries.map((e) => `<article>${portrait(e)}<div><h2>${e.name}</h2><p>${e.text}</p>${e.stats ? `<dl>${e.stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}</div></article>`).join('')}</div>`;
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.close) el.close();
      if (b?.dataset.at) { dictionary(+b.dataset.at); el.querySelector('.tabs .on').focus(); }
    };
    if (!el.open) el.showModal();
  }
  const MENU = `<button data-menu="1">${tr('Menu principal', 'Main menu')}</button>`;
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
      if (auto && !sure) { sure = true; b.textContent = tr('Apagar a partida salva e zarpar', 'Delete the saved match and set sail'); return; }
      // o tutorial só vem marcado na primeira vez
      localStorage.setItem('modo', mode() !== 'guia' ? mode() : last ?? 'normal');
      const house = $('card').querySelector('[name=cla]:checked').value;
      localStorage.setItem('cla', house);
      go(mode(), fog.checked, house);
    };
    show(`${auto ? `<div class="row resume"><button class="big">${tr('Continuar', 'Continue')}</button><span>${about(auto)}</span></div>` : ''}
      ${kept.length ? `<div class="row resume" role="group" aria-label="${tr('Partidas salvas', 'Saved matches')}">${kept.map((n) => `<button class="cmd" data-load="${n}"><b>${n}</b>${about(saves[n])}</button>`).join('')}</div>` : ''}<fieldset class="modes houses"><legend>${tr('Seu clã', 'Your clan')}</legend>${HOUSES.map((c) => `<label style="--c:${c.color}" aria-label="${c.name}" data-hint="${c.about}"><input type="radio" name="cla" value="${c.id}" ${c.id === clan ? 'checked' : ''}><span>${img(c.id)}<b>${shortName(c)}</b></span></label>`).join('')}</fieldset>
      <fieldset class="modes"><legend>${tr('Dificuldade', 'Difficulty')}</legend>${Object.entries(MODES).map(([k, m]) => `<label><input type="radio" name="modo" value="${k}" ${k === now ? 'checked' : ''}><span>${img(m.icon)}<b>${m.name}</b></span></label>`).join('')}</fieldset>
      <fieldset class="modes themes"><legend>${tr('Tema', 'Theme')}</legend>${Object.entries(THEMES).map(([k, n]) => `<label><input type="radio" name="tema" value="${k}" ${k === settings.theme ? 'checked' : ''}><span>${img(k)}<b>${n}</b></span></label>`).join('')}</fieldset>
      <label class="check"><input type="checkbox" name="nevoa"><span><b>${tr('Névoa de guerra', 'Fog of war')}</b><small data-fog></small></span></label>
      <div class="row"><button class="big" data-new="1">${tr('Zarpar', 'Set sail')}</button><button class="cmd" data-dict="1">${img('book')}${tr('Dicionário', 'Dictionary')}</button>${CONFIG}</div>
      <details><summary>${tr('Como jogar', 'How to play')}</summary><p>${tr(`Suas cidades crescem sozinhas; você escolhe o foco delas, recruta e comanda cada tropa. Vence o último clã de pé, ou quem mantiver um Grande Salão por ${HALL.hold / 60} minutos contra todos os outros.`, `Your towns grow on their own; you choose their focus, recruit and command every troop. The last clan standing wins, or whoever holds a Great Hall for ${HALL.hold / 60} minutes against all the others.`)}</p><p>${['axe', 'bow', 'spear', 'axe'].map(img).join(tr(' vence ', ' beats '))}</p>${['dane', 'shield', 'skadi'].map((k) => `<p>${img(k)} ${UNITS[k].hint}.</p>`).join('')}${HELP()}</details>`, auto ? () => onResume(auto) : launch);
    $('card').querySelector('[data-new]').onclick = launch;
    for (const b of $('card').querySelectorAll('[data-load]')) b.onclick = () => onResume(saves[b.dataset.load]);
    const mode = () => $('card').querySelector('[name=modo]:checked').value;
    const fog = $('card').querySelector('[name=nevoa]');
    const sync = () => {
      const viking = mode() === 'viking', guided = mode() === 'guia';
      fog.disabled = viking || guided;
      fog.checked = viking || !guided && localStorage.getItem('nevoa') === '1';
      $('card').querySelector('[data-fog]').textContent = viking ? tr('Sempre ligada no Viking.', 'Always on in Viking.') : guided ? tr('Desligada no Tutorial.', 'Off in the Tutorial.') : tr('Cada clã, inclusive os rivais, só vê o que está perto das suas tropas e cidades.', 'Each clan, rivals included, only sees what is near its own troops and towns.');
    };
    $('card').querySelector('.modes:not(.houses, .themes)').onchange = sync;
    $('card').querySelector('.themes').onchange = (e) => actions.set('theme', e.target.value);
    fog.onchange = () => localStorage.setItem('nevoa', fog.checked ? '1' : '');
    sync();
  };
  const pause = (go) => show(`<h1>Menu</h1>${HELP()}<div class="row resume" id="slots" role="group" aria-label="${tr('Salvar', 'Save')}"></div><div class="row"><button class="big">${tr('Continuar', 'Continue')}</button>${CONFIG}${MENU}</div>`, go);
  // os três espaços do menu; trocar uma partida já salva pede um segundo toque
  const slots = (saves) => {
    $('slots').innerHTML = `<span>${tr('Salvar em', 'Save to')}</span>${SLOTS.map((n) => `<button class="cmd" data-slot="${n}"><b>${n}</b>${saves[n] ? about(saves[n]) : tr('vazio', 'empty')}</button>`).join('')}`;
    for (const b of $('slots').querySelectorAll('button')) b.onclick = () => {
      if (saves[b.dataset.slot] && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = tr('Trocar por esta?', 'Replace with this one?'); return; }
      actions.store(b.dataset.slot);
    };
  };
  const end = (won, go) => {
    const { w } = game, o = w.clans[0].alive && w.winner !== null && hallOf(w, w.winner)?.hall.hold === 0 ? w.winner : null, at = clock(w.time);
    const how = o === null ? (won ? tr(`Todos os clãs caíram em ${at}`, `Every clan fell in ${at}`) : tr(`Você resistiu por ${at}`, `You held out for ${at}`)) : o === 0 ? tr(`Seu Grande Salão resistiu e venceu em ${at}`, `Your Great Hall held and won in ${at}`) : tr(`O Grande Salão do ${clanOf(o).name} venceu em ${at}`, `The Great Hall of the ${clanOf(o).name} won in ${at}`);
    show(`${won ? '<div id="mascote"></div>' : ''}<h1>${won ? tr('O arquipélago é seu', 'The archipelago is yours') : o === null ? tr('Seu clã caiu', 'Your clan has fallen') : tr('O arquipélago tem outro dono', 'The archipelago has another ruler')}</h1><p>${how}${tr(`, na dificuldade ${MODES[game.w.mode].name}.`, `, on ${MODES[game.w.mode].name} difficulty.`)}</p>
    <table><thead><tr><th>${tr('Clã', 'Clan')}</th><th>${tr('Cidades', 'Towns')}</th><th>${tr('Conquistas', 'Captures')}</th><th>${tr('Inimigos mortos', 'Enemies killed')}</th><th>${tr('Perdas', 'Losses')}</th></tr></thead><tbody>${CLANS.map((c, i) => {
      const s = game.w.clans[i].stats;
      return `<tr><td><span class="clan" style="--c:${c.color}">${i ? c.name : tr('Você', 'You')}</span></td><td>${townsOf(game.w, i).length}</td><td>${s.captured}</td><td>${s.kills}</td><td>${s.lost}</td></tr>`;
    }).join('')}</tbody></table><div class="row"><button class="big">${tr('Jogar de novo', 'Play again')}</button>${MENU}</div>`, go);
    if (won) mascote = MascoteViking.montarMascote($('mascote'), { tamanho: 112, pose: 'Vitória' });
  };
  const hide = () => { semMascote(); $('screen').hidden = true; $('logo').hidden = true; $('top').hidden = $('nav').hidden = $('bottom').hidden = $('side').hidden = false; };

  return { paint, toast, say, hire, update, title, pause, slots, end, hide, reset: () => { document.body.classList.remove('ragnarok'); key = offerKey = clansKey = sheetKey = hallKey = ''; $('offers').innerHTML = $('halls').innerHTML = ''; $('toasts').innerHTML = ''; } };
}
