import test from 'node:test';
import assert from 'node:assert/strict';
import { onTouch } from '../src/touch.js';

function pad(t, drawing = false) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const el = new EventTarget(), log = [];
  onTouch(el, {
    ready: () => true,
    drawing: () => drawing,
    ...Object.fromEntries(['tap', 'pan', 'fling', 'zoom', 'zoomEnd', 'boxStart', 'boxEnd', 'boxCancel', 'drawStart', 'drawEnd', 'drawCancel'].map((k) => [k, (...a) => log.push([k, ...a.slice(0, 2)])])),
  });
  const send = (type, id, x, y, pointerType = 'touch', at = 0) => {
    const e = Object.assign(new Event('pointer' + type), { pointerId: id, clientX: x, clientY: y, pointerType });
    Object.defineProperty(e, 'timeStamp', { value: at });
    el.dispatchEvent(e);
  };
  return { log, send, names: () => log.map((l) => l[0]) };
}

test('toque com o dedo tremendo pouco; mouse é ignorado', (t) => {
  const { log, send } = pad(t);
  send('down', 1, 50, 50, 'mouse'); send('up', 1, 50, 50, 'mouse');
  send('down', 1, 50, 50); send('move', 1, 54, 53); send('up', 1, 54, 53);
  assert.deepEqual(log, [['tap', 54, 53]]);
});

test('arrastar move a câmera e não vira toque nem caixa', (t) => {
  const { send, names } = pad(t);
  send('down', 1, 50, 50); send('move', 1, 80, 50); send('move', 1, 90, 50);
  t.mock.timers.tick(1000);
  send('up', 1, 90, 50);
  assert.deepEqual(names(), ['pan', 'pan']);
});

test('segurar e arrastar faz a caixa; interrompida, cancela', (t) => {
  const { log, send, names } = pad(t);
  send('down', 1, 50, 50); t.mock.timers.tick(400); send('move', 1, 120, 90); send('up', 1, 120, 90);
  assert.deepEqual(log, [['boxStart', 50, 50], ['boxEnd', 120, 90]]);
  log.length = 0;
  send('down', 1, 50, 50); t.mock.timers.tick(400); send('cancel', 1, 60, 60);
  assert.deepEqual(names(), ['boxStart', 'boxCancel']);
});

test('pinça dá zoom, e soltar um dedo não vira toque', (t) => {
  const { log, send, names } = pad(t);
  send('down', 1, 100, 100); send('down', 2, 200, 100);
  send('move', 2, 240, 100);
  assert.deepEqual(log.find((l) => l[0] === 'zoom'), ['zoom', 1.4, 170]);
  send('move', 2, 180, 100);
  assert.deepEqual(log.findLast((l) => l[0] === 'zoom').slice(0, 2), ['zoom', 80 / 140]);
  assert.ok(!names().includes('zoomEnd'));
  send('up', 2, 180, 100); send('up', 1, 100, 100);
  t.mock.timers.tick(1000);
  assert.deepEqual(log.filter((l) => l[0] === 'zoomEnd'), [['zoomEnd', 140, 100]]);
  assert.ok(!names().includes('tap') && !names().includes('boxStart'));
});

test('no modo de formação o dedo traça em vez de mover a câmera; o segundo dedo cancela', (t) => {
  const { send, names, log } = pad(t, true);
  send('down', 1, 50, 50); send('move', 1, 90, 50); t.mock.timers.tick(1000); send('up', 1, 90, 50);
  assert.deepEqual(names(), ['drawStart', 'drawEnd']);
  log.length = 0;
  send('down', 1, 50, 50); send('down', 2, 150, 50); send('up', 2, 150, 50); send('up', 1, 50, 50);
  assert.deepEqual(names(), ['drawStart', 'drawCancel', 'zoomEnd']);
});

test('soltar no meio do arrasto dá embalo; parar antes de soltar, não', (t) => {
  const { log, send } = pad(t);
  const drag = (up) => { log.length = 0; send('down', 1, 0, 0, 'touch', 0); send('move', 1, 20, 0, 'touch', 20); send('move', 1, 60, 20, 'touch', 40); send('up', 1, 60, 20, 'touch', up); return log.filter((l) => l[0] === 'fling'); };
  assert.deepEqual(drag(45), [['fling', 2, 1]]);
  assert.deepEqual(drag(400), []);
});
