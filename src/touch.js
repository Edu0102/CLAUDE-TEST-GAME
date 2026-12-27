// Gestos de toque sobre o mapa: toque, arrastar (câmera ou traço), segurar e arrastar (caixa) e pinça (zoom)
const HOLD = 350; // ms parado até virar caixa de seleção
const SLOP = 10; // px que o dedo pode tremer sem deixar de ser um toque

export function onTouch(el, on) {
  const at = new Map();
  let mode = null, start = null, timer = 0, gap = 0;
  const mid = () => { const p = [...at.values()]; return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length }; };
  const spread = () => { const [a, b] = at.values(); return Math.hypot(a.x - b.x, a.y - b.y); };

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !on.ready()) return;
    at.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearTimeout(timer);
    if (at.size === 1) {
      start = { x: e.clientX, y: e.clientY };
      if (on.drawing()) { mode = 'draw'; on.drawStart(start.x, start.y); return; }
      mode = 'tap';
      timer = setTimeout(() => { mode = 'box'; on.boxStart(start.x, start.y); }, HOLD);
      return;
    }
    if (mode === 'box') on.boxCancel();
    if (mode === 'draw') on.drawCancel();
    mode = 'pinch';
    gap = spread();
  });
  el.addEventListener('pointermove', (e) => {
    const p = at.get(e.pointerId);
    if (!p) return;
    const from = mid();
    Object.assign(p, { x: e.clientX, y: e.clientY });
    if (mode === 'tap' && Math.hypot(p.x - start.x, p.y - start.y) > SLOP) { clearTimeout(timer); mode = 'pan'; }
    if (mode !== 'pan' && mode !== 'pinch') return;
    const to = mid();
    on.pan(to.x - from.x, to.y - from.y);
    if (mode === 'pan') return;
    const k = spread() / gap;
    if (k > 1.25 || k < 0.8) { on.zoom(k > 1 ? 1 : -1, to.x, to.y); gap = spread(); }
  });
  const end = (e) => {
    if (!at.delete(e.pointerId)) return;
    clearTimeout(timer);
    // tirar um dedo da pinça continua movendo a câmera, sem virar toque
    if (at.size) { mode = at.size > 1 ? 'pinch' : 'pan'; if (at.size > 1) gap = spread(); return; }
    if (mode === 'box') { if (e.type === 'pointerup') on.boxEnd(e.clientX, e.clientY); else on.boxCancel(); }
    if (mode === 'draw') { if (e.type === 'pointerup') on.drawEnd(); else on.drawCancel(); }
    if (mode === 'tap' && e.type === 'pointerup') on.tap(e.clientX, e.clientY, e.timeStamp);
    mode = null;
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
