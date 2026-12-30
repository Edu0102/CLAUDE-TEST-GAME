// Só para testar o Grande Salão antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { townsOf, damage, maxHp } from './sim.js';
import { HALL, raiseHall, topHall } from './hall.js';

export function testar(game, actions, hud) {
  const box = document.createElement('details'), bar = document.createElement('div');
  box.open = !game.touch; // no celular os botões cobririam as propostas
  box.innerHTML = '<summary style="background:#ff4fa3;color:#2a0718;font-weight:700;padding:3px 6px">Teste</summary>';
  box.id = 'testar';
  box.style.cssText = 'position:fixed;right:6px;bottom:6px;z-index:5';
  bar.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin-top:4px';
  const add = (text, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700;font-size:11px;min-height:0;padding:3px 6px';
    b.onclick = () => {
      b.blur(); // senão a barra de espaço clicaria de novo
      if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
      run(game.w);
    };
    bar.append(b);
  };
  // com obra: a cidade vira Fortaleza e o clã ganha a prata
  const raise = (o) => (w) => {
    const t = townsOf(w, o)[0];
    if (!t) return hud.say('Este clã já caiu');
    t.level = 3;
    t.hp = maxHp(t);
    w.clans[o].silver += HALL.cost.silver;
    const err = raiseHall(w, t);
    if (err) hud.say(err);
    actions.look(t.x, t.y);
  };
  add('Prata e Fortaleza', (w) => { const t = townsOf(w, 0)[0]; t.level = 3; t.hp = maxHp(t); w.clans[0].silver += HALL.cost.silver; actions.select([t]); actions.look(t.x, t.y); });
  add('Meu Salão', raise(0));
  add('Salão de um rival', (w) => raise(w.clans.findIndex((c, o) => o && c.alive))(w));
  const top = (run) => (w) => { const t = topHall(w); if (t) run(w, t); else hud.say('Não há Grande Salão'); };
  add('Terminar a obra', top((w, t) => { if (t.hall.work) t.hall.work = 0.05; actions.look(t.x, t.y); }));
  add('Faltam 10 s', top((w, t) => { if (t.hall.work) return hud.say('Termine a obra antes'); t.hall.hold = 10; }));
  add('Derrubar', top((w, t) => damage(w, t, 1e6, { owner: t.owner ? 0 : w.clans.findIndex((c, o) => o && c.alive) })));
  box.append(bar);
  document.body.append(box);
}
