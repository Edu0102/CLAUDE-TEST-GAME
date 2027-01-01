// Partidas salvas neste aparelho: a automática e as três feitas à mão. Ficam no IndexedDB, que guarda objetos com referências e ciclos sem conversão.
import { makeRng } from './map.js';
import { createFog } from './fog.js';
import { ofTown } from './towers.js';
import { ICE, initIce } from './ice.js';
import { defy } from './diplomacy.js';

// Cópia que preserva as referências. Estado novo do jogo entra sozinho; só `field` fica de fora:
// são os caminhos já calculados, pesados e refeitos quando faltam
export function pack({ w, ...rest }) {
  const seen = new Map();
  const copy = (v) => {
    if (typeof v !== 'object' || v === null || ArrayBuffer.isView(v)) return v;
    if (seen.has(v)) return seen.get(v);
    const out = Array.isArray(v) ? [] : v instanceof Map ? new Map() : {};
    seen.set(v, out);
    if (v instanceof Map) for (const [k, x] of v) out.set(copy(k), copy(x));
    else for (const k of Object.keys(v)) if (k !== 'field') out[k] = copy(v[k]);
    return out;
  };
  return copy({ ...rest, w: { ...w, fields: new Map(), rng: w.rng.state(), fog: w.fog?.map((f) => f.save()) ?? null } });
}

// Devolve à partida lida o que não se guarda: o sorteio, a névoa e o dono das torres, que é o da cidade
export function unpack(saved) {
  const { w } = saved;
  w.rng = makeRng(w.rng);
  w.towers.forEach(ofTown);
  w.camps ??= []; // partida de antes dos acampamentos
  if (!w.ice) { // e de antes do gelo: o inverno chega na hora dele, ou logo, se ela já passou
    initIce(w);
    Object.assign(w.map, { walk: w.map.region.slice(), root: w.map.coast.map((_, r) => r), era: 0 });
    w.ice.at = Math.max(w.time + 2 * ICE.warn, w.doom ? ICE.viking : w.doomAt - ICE.early);
  }
  for (const t of w.towns) if (t.hall) defy(w, t.owner); // partida de quando o dono do Grande Salão ainda podia ter aliado
  w.fog = w.fog?.map((f, o) => createFog(w, o, f)) ?? null;
  return saved;
}

// Quais campos um mundo recém-criado tem. Se uma versão nova do jogo muda isso, a partida antiga
// não serve mais: faltariam valores no meio da conta. Os acampamentos e o gelo ficam de fora porque unpack completa a partida sem eles
const LATE = ['camps', 'ice', 'walk', 'root', 'era'];
const early = (o) => Object.keys(o).filter((k) => !LATE.includes(k));
export const shapeOf = (w) => JSON.stringify([w, w.units[0], w.towns[0], w.towers[0], w.folk[0], w.clans[0]]
  .map((o) => early(o).map((k) => (o[k]?.constructor === Object ? [k, early(o[k])] : k))));

// ---------- armazenamento ----------
const wait = (req) => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
let db;
async function store(mode) {
  db ??= new Promise((ok, no) => {
    const req = indexedDB.open('skergard', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('partida');
    wait(req).then(ok, no);
  });
  return (await db).transaction('partida', mode).objectStore('partida');
}
export const AUTO = 'auto', SLOTS = ['1', '2', '3'];
export async function write(game, key = AUTO) {
  const s = await store('readwrite'), done = wait(s.put(pack(game), key));
  s.transaction.commit(); // sem esperar resposta: com a página fechando, ela não chegaria
  await done;
}
export async function forget() { await wait((await store('readwrite')).delete(AUTO)); }
// { auto, 1, 2, 3 }, só com as que existem e servem para esta versão. Passar por unpack antes de jogar
export async function readAll(shape) {
  const s = await store('readonly');
  const list = await Promise.all([AUTO, ...SLOTS].map(async (key) => [key, await wait(s.get(key))]));
  return Object.fromEntries(list.filter(([, saved]) => saved?.shape === shape));
}
