import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, fitUi } from '../src/settings.js';

test('configuração ausente ou estragada volta ao padrão, campo a campo', () => {
  const base = { ui: 1, fx: 1, music: 1, blood: true, theme: 'salao' };
  for (const bad of [null, '', '{', 'null', '7', '[]']) assert.deepEqual(parse(bad), base);
  assert.deepEqual(parse('{"ui":9,"fx":"alto","music":0,"blood":false,"x":1}'), { ...base, music: 0, blood: false });
  assert.deepEqual(parse('{"ui":1.15,"fx":0.35,"music":-1}'), { ...base, ui: 1.15, fx: 0.35 });
  assert.equal(parse('{"theme":"legacy"}').theme, 'legacy');
  for (const bad of ['"azul"', '"toString"', '7', 'null']) assert.equal(parse(`{"theme":${bad}}`).theme, 'salao');
});

test('interface grande para no que cabe; pequena sempre vale', () => {
  assert.equal(fitUi(1.3, 1920, 1080), 1.3);
  assert.equal(fitUi(1.3, 740, 330), 1);
  assert.equal(fitUi(0.85, 740, 330), 0.85);
  assert.ok(Math.abs(fitUi(1.3, 1080, 700) - 1.2) < 1e-9);
});
