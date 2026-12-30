import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setMode, tick, recruit, orderAttack, townsOf } from '../src/sim.js';
import { STEPS, advance } from '../src/guide.js';
import { pack, unpack } from '../src/partida.js';

const guided = (seed) => { const w = createWorld(seed); setMode(w, 'guia'); return w; };

test('só a partida guiada tem objetivos', () => {
  const w = createWorld(3);
  assert.equal(advance(w), false);
  assert.equal(STEPS[w.guide], undefined);
});

test('a seta leva da cidade ao botão, e das tropas à aldeia', () => {
  const w = guided(3), home = townsOf(w, 0)[0];
  assert.equal(STEPS[0].aim(w, []).act, 'select');
  assert.equal(STEPS[0].aim(w, [home]).button, '[data-hire="axe"]');
  for (let i = 0; i < 3; i++) recruit(w, home, 'axe');
  assert.equal(STEPS[0].aim(w, [home]), null); // na fila: é só esperar
  const men = w.units.filter((u) => u.owner === 0), aim = STEPS[1].aim(w, []);
  for (const u of men) assert.ok(u.x > aim.box[0] && u.x < aim.box[2] && u.y > aim.box[1] && u.y < aim.box[3]);
  const { town } = STEPS[1].aim(w, men);
  assert.equal(town.region, home.region);
  orderAttack(w, men, town);
  assert.equal(STEPS[1].aim(w, []), null); // já a caminho
});

// alguém que só faz o que a guia aponta, sem mais nada
for (const seed of [1, 2, 3, 4]) test(`seguir a guia cumpre os quatro objetivos antes da primeira guerra (mapa ${seed})`, () => {
  let w = guided(seed), sel = [], half = false;
  while (STEPS[w.guide] && w.time < 540) {
    tick(w);
    w.events.length = 0;
    if (Math.round(w.time * 20) % 20) continue;
    advance(w);
    if (w.guide === 2 && !half) { half = true; w = unpack(structuredClone(pack({ w }))).w; sel = []; } // salvar e voltar no meio
    const tip = STEPS[w.guide]?.aim(w, sel);
    if (!tip) continue;
    if (tip.box) sel = w.units.filter((u) => u.owner === 0 && u.type !== 'ship' && u.x > tip.box[0] && u.x < tip.box[2] && u.y > tip.box[1] && u.y < tip.box[3]);
    else if (tip.button) recruit(w, sel[0], /"(.+)"/.exec(tip.button)[1]);
    else if (tip.act === 'select') sel = [tip.town];
    else orderAttack(w, sel, tip.town);
  }
  assert.equal(w.guide, 4, `parou no objetivo ${w.guide + 1}`);
});
