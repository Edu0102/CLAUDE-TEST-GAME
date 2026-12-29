import test from 'node:test';
import assert from 'node:assert/strict';
import { MascoteViking } from '../src/mascote-viking.js';

test('mascote: poses com tamanho e cores certos', () => assert.equal(MascoteViking.autoTeste(), true));
