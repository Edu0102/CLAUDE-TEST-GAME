// Tela do holmgang: o cenário, os golpes animados e as escolhas do jogador. As regras ficam em holmgang.js
import { clanOf } from './config.js';
import { tr } from './lang.js';
import { strikeDuel, driftDuel, endDuel } from './holmgang.js';
import { settings } from './settings.js';
import { ARENA, arenaSprite, duelist, duelShield, poleSprite, unitSprite } from './sprites.js';

const BLOW = { hit: 0.16, hold: 0.62, end: 0.8 }; // segundos: o golpe chega, a pose se desfaz, a vez passa
const HASTE = 2.5; // com o jarl, os golpes saem mais depressa
const STAND = [58, 84], GROUND = 49; // onde pisam o jogador e o rival
const CROWD = [[9, 30, 'axe'], [21, 25, 'bow'], [33, 23, 'shield'], [46, 21, 'spear'], [59, 20, 'axe']]; // os do rival são o espelho
const SHARDS = 9;

export function createArena(game) {
  const box = document.getElementById('duel');
  let duel = null, clock = 0, swing = null, auto = false, shown = null, bits = [], stains = [];
  box.innerHTML = `<div class="sides"><span data-who="0"></span><h1>Holmgang</h1><span data-who="1"></span></div>
    <canvas width="${ARENA.w}" height="${ARENA.h}" aria-hidden="true"></canvas>
    <p class="ask" aria-live="polite"></p><p class="past"></p>
    <div class="row acts"><button class="cmd" data-side="1"></button><button class="cmd" data-side="0"></button><button class="cmd" data-auto="1">${tr('Deixar com o jarl', 'Leave it to the jarl')}</button></div>`;
  const q = (s) => box.querySelector(s), g = q('canvas').getContext('2d'), acts = [...box.querySelectorAll('.acts button')];
  const me = () => duel.who.indexOf(0), rival = () => duel.who[1 - me()];
  const idle = () => duel && !swing && !auto && duel.won === null;
  const place = (i) => (i === me() ? 0 : 1); // 0 à esquerda, o jogador
  const word = (high) => (high ? tr('alto', 'high') : tr('baixo', 'low'));

  function write() {
    // enquanto o golpe aparece, a tela fica na vez dele
    const mine = (swing ? swing.last.s : duel.turn) === me(), over = duel.won !== null && !swing;
    for (const i of [0, 1]) {
      const left = shown[i], o = duel.who[i], el = q(`[data-who="${place(i)}"]`);
      el.style.setProperty('--c', clanOf(o).color);
      el.innerHTML = `<b>${o ? clanOf(o).name.replace(/^Clã (d[oa]) /, 'Jarl $1 ').replace(/Clan$/, 'jarl') : tr('Seu jarl', 'Your jarl')}</b><span role="img" aria-label="${tr(`${left} escudos`, `${left} shields`)}">${[0, 1, 2].map((n) => `<img alt="" src="${duelShield(o, n >= left).canvas.toDataURL()}">`).join('')}</span>`;
    }
    q('.ask').textContent = over ? (duel.won === me() ? tr('Primeiro sangue: o seu jarl venceu', 'First blood: your jarl has won') : tr('Primeiro sangue: o jarl rival venceu', 'First blood: the rival jarl has won'))
      : mine ? tr('Sua vez. Onde vai o golpe?', 'Your turn. Where do you strike?') : shown[me()] ? tr('O rival vai bater. Onde fica o escudo?', 'The rival strikes. Where does your shield go?') : tr('O rival vai bater, e você não tem mais escudo', 'The rival strikes, and you have no shield left');
    const past = duel.blows[1 - me()].slice(0, swing?.last.s === 1 - me() && !swing.landed ? -1 : undefined);
    q('.past').textContent = past.length ? `${tr('Golpes dele', 'Their strikes')}: ${past.slice(-10).map(word).join(', ')}` : '';
    const ward = shown[me()] > 0;
    acts[0].textContent = over ? tr('Continuar', 'Continue') : mine ? tr('Golpe alto', 'Strike high') : ward ? tr('Escudo no alto', 'Shield high') : tr('Espada no alto', 'Sword high');
    acts[1].textContent = mine ? tr('Golpe baixo', 'Strike low') : ward ? tr('Escudo embaixo', 'Shield low') : tr('Espada embaixo', 'Sword low');
    acts[1].hidden = acts[2].hidden = over;
    for (const b of acts) { b.classList.toggle('off', !over && !idle()); b.setAttribute('aria-disabled', !over && !idle()); }
  }

  function begin() {
    duel = game.w.duel;
    swing = null; auto = false; bits = []; stains = [];
    shown = [...duel.shields];
    write();
  }
  // o duelo já anotou o golpe; aqui ele só aparece
  function play(act) {
    act();
    swing = { last: duel.last, at: 0, landed: false };
    write();
  }
  function land({ s, hit, held, blood }) {
    const at = place(1 - s), dir = at ? 1 : -1, x = STAND[at] - dir * 11, y = GROUND - (hit ? 15 : 5);
    if (!held) shown = [...duel.shields];
    const spray = (n, colors, up) => { for (let i = 0; i < n; i++) bits.push({ x, y, vx: dir * (6 + Math.random() * 34) * (i % 3 ? 1 : -0.6), vy: -up * (0.4 + Math.random()), c: colors[i % colors.length], big: i % 2, life: 0.5 + Math.random() * 0.5 }); };
    if (blood) {
      if (settings.blood) {
        spray(16, ['#9c2f2b', '#c9412f', '#6e1f22'], 34);
        for (let i = 0; i < 60; i++) { const a = Math.random() * 6.3, d = Math.random() ** 0.6; stains.push([STAND[at] - dir * 4 + Math.cos(a) * d * 17, GROUND + 2 + Math.sin(a) * d * 5, i % 3 ? '#9c2f2b' : '#6e1f22']); }
      }
      game.sound.play('death');
    } else if (held) { spray(6, ['#fff0a8', '#ffc24d', '#f2f6f2'], 22); game.sound.play('hit'); }
    else { spray(SHARDS * 2, [clanOf(duel.who[1 - s]).color, '#7a5238', '#4f3326', '#efe5c8'], 46); game.sound.play('split'); }
    write();
  }

  function choose(b) {
    if (!b || !duel) return;
    if (duel.won !== null && !swing) { endDuel(game.w); duel = null; box.close(); return; }
    if (!idle()) return;
    if (b.dataset.auto) { auto = true; write(); } else play(() => strikeDuel(game.w, +b.dataset.side));
  }
  box.onclick = (e) => choose(e.target.closest('button'));
  box.addEventListener('cancel', (e) => e.preventDefault()); // não se foge do holmgang
  box.onkeydown = (e) => {
    e.stopPropagation(); // as teclas são do duelo, não do jogo
    const b = { ArrowUp: acts[0], KeyW: acts[0], ArrowDown: acts[1], KeyS: acts[1] }[e.code];
    if (!b) return;
    e.preventDefault();
    if (!e.repeat && !b.hidden) choose(b);
  };

  function pose(i) {
    if (duel.won !== null && (!swing || swing.landed)) return duel.won === i ? 'won' : 'hurt';
    if (!swing || swing.at > BLOW.hold) return 'ready';
    const { s, hit, guard } = swing.last;
    return s === i ? (swing.landed ? (hit ? 'high' : 'low') : 'won') : guard ? 'up' : 'down'; // antes de bater, a espada sobe
  }
  const put = (s, x, y) => g.drawImage(s.canvas, Math.round(x) - s.ax, Math.round(y) - s.ay);
  const rope = (x0, x1, y, sag) => { for (let x = x0; x <= x1; x++) { const d = Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * sag, h = Math.round(y + d); g.fillStyle = (x + h) % 3 ? '#dccfae' : '#8f8470'; g.fillRect(x, h, 1, 1); } };

  function paint(dt) {
    const { left, right, top, base } = ARENA, [mx, rx] = [left - 19, right + 18], stir = swing?.landed && swing.at < 0.5;
    g.drawImage(arenaSprite(!!game.w.doom).canvas, 0, 0);
    for (const [x, y, c] of stains) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); }
    // os bandos assistem de trás da corda e pulam a cada golpe
    CROWD.forEach(([x, y, type], n) => [0, rival()].forEach((o, side) => {
      const jump = stir && (n + side) % 2 ? Math.round(Math.sin(swing.at * 20 + n) * 1.4) : 0, sway = Math.floor(clock * 1.6 + n * 0.7 + side) % 5 === 0 ? 'walk1' : 'idle';
      put(unitSprite(type, o, sway, !!side), side ? ARENA.w - x : x, y - Math.max(0, jump));
    }));
    put(poleSprite(), mx, top - 7); put(poleSprite(), rx, top - 7);
    rope(mx, rx, top - 18, 3); rope(mx, rx, top - 12, 3);
    const lunge = (i) => (swing?.landed && swing.last.s === i && swing.at < BLOW.hold ? 5 : swing && !swing.landed && swing.last.s === i ? -2 : 0);
    const shove = (i) => (stir && swing.last.s !== i ? Math.round((0.5 - swing.at) * (swing.last.held ? 4 : 8)) : 0);
    // quem bate fica por cima
    for (const i of swing?.last.s === 1 ? [0, 1] : [1, 0]) {
      const at = place(i), dir = at ? -1 : 1;
      put(duelist(duel.who[i], pose(i), shown[i] > 0, !!at), STAND[at] + dir * (lunge(i) - shove(i)), GROUND);
    }
    bits = bits.filter((b) => (b.life -= dt) > 0);
    for (const b of bits) { b.vy += 130 * dt; b.x += b.vx * dt; b.y = Math.min(GROUND + 4, b.y + b.vy * dt); g.fillStyle = b.c; g.fillRect(Math.round(b.x), Math.round(b.y), b.big ? 2 : 1, 1); }
    put(poleSprite(), mx, base + 5); put(poleSprite(), rx, base + 5);
    if (game.w.doom) for (let n = 0; n < 14; n++) { // brasas que sobem
      const k = (clock * (0.12 + (n % 5) * 0.03) + n * 0.37) % 1;
      g.fillStyle = n % 3 ? '#f08a35' : '#ffc24d';
      g.fillRect(Math.round((n * 47 + Math.sin(clock + n) * 4) % ARENA.w), Math.round(ARENA.h * (1 - k)), 1, 1);
    }
  }

  return {
    // a cada quadro: abre quando nasce um duelo, também o de uma partida salva, e anda com a animação
    draw(dt) {
      if (!game.w.duel || !game.started) { if (box.open) box.close(); duel = null; return; }
      if (duel !== game.w.duel) begin();
      if (!box.open) box.showModal();
      clock += dt;
      if (swing) {
        swing.at += dt * (auto ? HASTE : 1);
        if (!swing.landed && swing.at >= BLOW.hit) { swing.landed = true; land(swing.last); }
        if (swing.at >= BLOW.end) { swing = null; write(); }
      } else if (auto && duel.won === null) play(() => driftDuel(game.w));
      paint(dt);
    },
  };
}
