// Gestos de toque sobre o mapa: toque, arrastar (câmera ou traço, com embalo ao soltar), segurar e arrastar (caixa) e pinça (zoom)
const HOLD = 350; // ms parado até virar caixa de seleção
const SLOP = 10; // px que o dedo pode tremer sem deixar de ser um toque
const FLICK = 80; // ms finais do arrasto que dão a velocidade do embalo

export function onTouch(el, on) {
  const at = new Map();
  let mode = null, start = null, timer = 0, gap = 0, trail = [];
  const mid = () => { const p = [...at.values()]; return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length }; };
  const spread = () => { const [a, b] = at.values(); return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)); };

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !on.ready()) return;
    at.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearTimeout(timer);
    trail = [];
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
    if (mode === 'pan') { trail.push({ ...to, t: e.timeStamp }); return; }
    const now = spread();
    on.zoom(now / gap, to.x, to.y);
    gap = now;
  });
  const end = (e) => {
    if (!at.has(e.pointerId)) return;
    const { x, y } = mid();
    at.delete(e.pointerId);
    clearTimeout(timer);
    if (mode === 'pinch' && at.size < 2) on.zoomEnd(x, y);
    // tirar um dedo da pinça continua movendo a câmera, sem virar toque
    if (at.size) { mode = at.size > 1 ? 'pinch' : 'pan'; if (at.size > 1) gap = spread(); return; }
    if (mode === 'box') { if (e.type === 'pointerup') on.boxEnd(e.clientX, e.clientY); else on.boxCancel(); }
    if (mode === 'draw') { if (e.type === 'pointerup') on.drawEnd(); else on.drawCancel(); }
    if (mode === 'tap' && e.type === 'pointerup') on.tap(e.clientX, e.clientY, e.timeStamp);
    if (mode === 'pan' && e.type === 'pointerup') {
      const [a, b] = [trail.find((p) => e.timeStamp - p.t < FLICK), trail.at(-1)];
      if (a && b.t > a.t) on.fling((b.x - a.x) / (b.t - a.t), (b.y - a.y) / (b.t - a.t));
    }
    mode = null;
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
