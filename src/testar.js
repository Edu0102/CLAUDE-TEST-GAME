// Só para testar o Arqueiro de Ull antes de aprovar: apagar este arquivo e as duas linhas dele em main.js antes de juntar na main
import { spawn, townsOf, orderMove, orderStop } from './sim.js';
import { spots } from './path.js';
import { SAND, W, UNITS } from './config.js';

export function testar(game, actions, hud) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:5';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      run(game.w);
    };
    bar.append(b);
  };
  const isSand = (w, x, y) => w.map.tiles[y * W + x] === SAND;
  // só lugares de areia da praia em volta do ponto
  const beach = (w, region, x, y, n) => spots(w.map, region, x, y, 60).filter(([a, b]) => isSand(w, a, b)).slice(0, n);
  const put = (w, type, o, list) => list.map(([x, y]) => spawn(w, type, o, x + 0.5, y + 0.5));
  const war = (w) => { const r = w.rel[0][1]; if (r.state !== 'war') Object.assign(r, { state: 'war', since: w.time, warAt: null }); };
  // o par de praias mais próximo, de preferência saindo da sua ilha
  const channel = (w) => {
    const home = townsOf(w, 0)[0].region, coast = w.map.coast.map((l) => l.filter((c) => isSand(w, c.lx, c.ly)));
    let best = null;
    coast.forEach((from, a) => coast.forEach((to, b) => {
      if (a === b || !a || !b) return;
      for (const p of from) for (const q of to) {
        const d = Math.hypot(p.lx - q.lx, p.ly - q.ly), cost = d + (a === home && d < UNITS.ull.range - 2 ? 0 : 100);
        if (!best || cost < best.cost) best = { cost, a, b, p, q };
      }
    }));
    return best;
  };
  add('Arqueiro: praia a praia', (w) => {
    war(w);
    const { a, b, p, q } = channel(w);
    const men = put(w, 'ull', 0, beach(w, a, p.lx, p.ly, 4));
    orderStop(put(w, 'axe', 1, beach(w, b, q.lx, q.ly, 6)));
    actions.select(men);
    actions.look((p.lx + q.lx) / 2, (p.ly + q.ly) / 2);
  });
  // na mesma ilha acerta na areia e na grama
  add('Arqueiro: desembarque inimigo', (w) => {
    war(w);
    const [t] = townsOf(w, 0), { lx, ly } = t.dock;
    const men = put(w, 'ull', 0, spots(w.map, t.region, t.tx, t.ty + 3, 4));
    orderMove(w, put(w, 'axe', 1, beach(w, t.region, lx, ly, 6)), t.x, t.y + 3, { attack: true });
    actions.select(men);
    actions.look((t.x + lx) / 2, (t.y + ly) / 2);
  });
  add('Liberar e dar recursos', (w) => {
    Object.assign(w.clans[0].tech, { longbows: 1, barns: 3 }); // celeiros: espaço para recrutar
    w.clans[0].silver += 500;
    actions.select([townsOf(w, 0)[0]]);
  });
  document.body.append(bar);
}
