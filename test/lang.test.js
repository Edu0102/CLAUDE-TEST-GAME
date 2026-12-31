import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// cada arquivo de teste roda no próprio processo: aqui o jogo nasce em inglês
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => (k === 'idioma' ? 'en' : null) } });
const { choose, LANG, num } = await import('../src/lang.js');
const { CHAPTERS } = await import('../src/dicionario.js');
const { CLANS, UNITS, shortName } = await import('../src/config.js');

test('vale o idioma escolhido; sem escolha, o do aparelho', () => {
  assert.equal(choose('en', 'pt-BR'), 'en');
  assert.equal(choose('pt', 'en-US'), 'pt');
  for (const bad of [null, undefined, 'fr', 'toString']) {
    assert.equal(choose(bad, 'pt-PT'), 'pt');
    assert.equal(choose(bad, 'es-ES'), 'en');
  }
});

test('em inglês, tabelas e números saem em inglês', () => {
  assert.equal(LANG, 'en');
  assert.equal(num(1234.5), '1,234.5');
  assert.equal(UNITS.axe.name, 'Warrior');
  assert.deepEqual(CLANS.map(shortName), ['Raven', 'Wolf', 'Bear', 'Serpent']);
});

test('nenhum verbete do dicionário fica em português nem com valor faltando', () => {
  for (const e of CHAPTERS.flatMap((c) => [{ name: c.name }, ...c.entries])) {
    const text = JSON.stringify([e.name, e.text ?? '', e.stats ?? []]);
    assert.doesNotMatch(text, /undefined|NaN|null|Infinity|\.\./, e.name);
    assert.doesNotMatch(text, /[ãõçáéíóúâêô]|\b(de|da|com|para|uma|por|tropas)\b/i, e.name);
  }
});

test('todo texto de atributo do index.html tem a versão em inglês', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const [tag] of html.matchAll(/<[a-z][^>]*>/g)) for (const [, attr, text] of tag.matchAll(/ (title|aria-label|data-hint)="([^"]+)"/g)) {
    // estas se escrevem igual nas duas línguas
    if (!['Capital', 'Menu', 'Menu (O)'].includes(text)) assert.ok(tag.includes(` data-en-${attr}="`), tag);
  }
});
