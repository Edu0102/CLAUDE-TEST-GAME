import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { THEMES } from '../src/settings.js';

const PANELS = ['card', 'clans', 'config', 'dict', 'map', 'nav', 'panel', 'sheet', 'stats', 'tools'];
// do botão ao dicionário aberto, em pixels de desenho
const SIZES = [[20, 20], [48, 17], [60, 140], [142, 95], [300, 40], [352, 151], [392, 332]];

for (const id of Object.keys(THEMES).filter((k) => k !== 'legacy')) {
  test(`tema ${id}: veste todo painel, em qualquer tamanho, nas duas versões`, async () => {
    const { default: theme } = await import(`../src/themes/${id}.js`);
    assert.ok(existsSync(new URL(`../src/themes/${id}.css`, import.meta.url)));
    assert.deepEqual(Object.keys(theme.frames).sort(), PANELS);
    for (const rag of [0, 1]) {
      for (const [name, spec] of Object.entries(theme.frames)) for (const [w, h] of SIZES) {
        const art = theme.frame(w, h, rag, spec), [top, right, bottom, left] = spec.outer;
        assert.deepEqual([art.w, art.h], [w + left + right, h + top + bottom], `${name} ${w}x${h}`);
        assert.ok(art.d.some(Boolean), `${name} ${w}x${h} vazio`);
      }
      assert.ok(theme.logo(rag).d.some(Boolean));
      assert.equal(theme.rails(rag)?.length ?? 5, 5);
    }
    assert.deepEqual(Object.keys(theme.skins(0)).sort(), Object.keys(theme.skins(1)).sort());
  });
}
