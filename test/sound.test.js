import test from 'node:test';
import assert from 'node:assert/strict';
import { DUEL_LAYERS, DUEL_SONG } from '../src/sound.js';
import { record } from '../src/ragnarok.js';

test('a música do holmgang só usa camadas que existem, todas com dois compassos', () => {
  for (const layer of DUEL_SONG.join('')) assert.ok(DUEL_LAYERS[layer], layer);
  for (const [name, [notes]] of Object.entries(DUEL_LAYERS)) {
    assert.equal(notes.length, 32, name);
    assert.ok(notes.every((n) => n === null || Number.isFinite(n)), name);
  }
});

test('sem como compor aos poucos, não há música do Ragnarök e a da batalha continua', async () => {
  assert.equal(await record(), null);
});
