import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFlames, burn, still } from '../src/flames.js';
import { makeRng } from '../src/map.js';

const FEET = [[-12, 2], [11, -4], [0, -12]];
const run = (f, n, part, wind, wet, rnd) => { for (let i = 0; i < n; i++) burn(f, 1 / 24 + 1e-6, part, wind, wet, rnd); };
// média de vários quadros: altura da ponta e centro do calor
function look(part, wind, wet) {
  const f = makeFlames(FEET), rnd = makeRng(3);
  run(f, 60, part, wind, wet, rnd);
  let top = 0, sum = 0, cx = 0;
  for (let n = 0; n < 60; n++) {
    run(f, 1, part, wind, wet, rnd);
    const first = f.heat.findIndex((v) => v >= 3);
    top += f.ay - Math.floor(first / f.w);
    f.heat.forEach((v, i) => { sum += v; cx += v * ((i % f.w) - f.ax); });
  }
  return { top: top / 60, cx: cx / sum, sum };
}

test('labaredas: crescem com o fogo, inclinam no vento e baixam na chuva', () => {
  const full = look(1, 0, 0), low = look(0.3, 0, 0), wind = look(1, 1, 0), rain = look(1, 0, 1);
  assert.ok(low.sum < full.sum / 2);
  assert.ok(wind.cx > full.cx + 3);
  assert.ok(rain.top < full.top - 2);
});

test('labaredas: ficam dentro da tela e somem depois que o fogo apaga', () => {
  const f = makeFlames(FEET), rnd = makeRng(5);
  let edge = 0;
  for (let n = 0; n < 200; n++) {
    run(f, 1, 1, 1, 0, rnd);
    for (let y = 0; y < f.h; y++) edge = Math.max(edge, f.heat[y * f.w], f.heat[y * f.w + f.w - 1]);
    for (let x = 0; x < f.w; x++) edge = Math.max(edge, f.heat[x]);
  }
  assert.ok(edge < 3, `calor cortado na borda: ${edge}`);
  assert.equal(f.live, true);
  run(f, 60, 0, 0, 0, rnd);
  assert.equal(f.live, false);
});

test('labaredas: a versão parada já nasce acesa', () => {
  const f = makeFlames(FEET);
  still(f, 1);
  assert.ok(f.live && f.heat.some((v) => v > 20));
});
