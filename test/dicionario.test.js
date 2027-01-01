import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../src/dicionario.js';
import { HOUSES, UNITS, LEVELS, RESEARCH } from '../src/config.js';
import { RITES } from '../src/rituals.js';

const all = CHAPTERS.flatMap((c) => c.entries);

test('o dicionário traz toda tropa, cidade, ritual e pesquisa do jogo', () => {
  const names = new Set(all.map((e) => e.name));
  for (const x of [{ name: 'Grande Salão' }, ...HOUSES, ...Object.values(UNITS), ...LEVELS, ...Object.values(RITES)]) assert.ok(names.has(x.name), x.name);
  for (const r of Object.values(RESEARCH)) assert.ok(names.has(`Pesquisa: ${r.name}`), r.name);
});

test('nenhum verbete sai com valor faltando', () => {
  for (const e of all) assert.doesNotMatch(JSON.stringify([e.name, e.text, e.stats ?? []]), /undefined|NaN|null|Infinity|\.\./, e.name);
});

test('o dicionário explica o fogo em cada lugar e a pausa do Grande Salão', () => {
  const text = (name) => all.find((e) => e.name === name).text;
  for (const name of ['Floresta em chamas', 'Barcos em chamas']) assert.match(text(name), /Fogo ligado/);
  assert.match(text('Grande Salão'), /pausa a contagem/);
});

test('cada verbete do fogo tem o próprio ícone', () => {
  const icons = ['Fogo', 'Floresta em chamas', 'Barcos em chamas', 'Pânico'].map((name) => all.find((e) => e.name === name).icon);
  assert.equal(new Set(icons).size, 4);
});
