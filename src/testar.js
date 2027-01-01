// Só para testar as ilhas antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
import { createWorld } from './sim.js';

const FORMS = { sorteio: 'Sorteio', redonda: 'Redonda', comprida: 'Comprida', cintura: 'Cintura', ferradura: 'Ferradura', fiorde: 'Fiorde', grande: 'Grande' };
export function testar(game, enter, look) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:64px;right:8px;display:flex;flex-direction:column;align-items:flex-end;gap:6px;z-index:5;max-width:70vw';
  const pink = 'background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700;border-image:none';
  const add = (text, run, box = bar) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = pink;
    b.onclick = () => { b.blur(); run(); }; // senão a barra de espaço clicaria de novo
    box.append(b);
  };
  const list = document.createElement('div');
  list.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px';
  list.hidden = true;
  const show = (on) => { list.hidden = !on; list.style.display = on ? 'flex' : 'none'; };
  add('Testar ilhas', () => show(list.hidden));
  bar.append(list);
  show(false);
  for (const [form, name] of Object.entries(FORMS)) add(name, () => {
    if (!game.started || game.paused || game.over) return;
    const { mode } = game.w;
    let w;
    do w = createWorld((Math.random() * 1e9) | 0, form === 'sorteio' || form === 'grande' ? undefined : form);
    while (form === 'grande' && !w.map.islands.some((i) => i.form === 'grande'));
    enter(w, mode);
    const big = form === 'grande' && w.map.islands.find((i) => i.form === 'grande');
    if (big) look(big.x, big.y);
    show(false);
  }, list);
  document.body.append(bar);
}
