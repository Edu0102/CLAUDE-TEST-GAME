// Partidas só de IAs, sem navegador: node tools/simular.mjs 1 2 3 (MODO=hard ou viking muda a dificuldade, NEVOA=1 liga a névoa)
const { createWorld, setMode, tick, townsOf, popUsed } = await import('../src/sim.js');
for (const seed of process.argv.slice(2).map(Number)) {
  const w = createWorld(seed); setMode(w, process.env.MODO ?? 'normal', !!process.env.NEVOA); w.clans[0].style = ['agressivo','expansionista','defensivo'][seed%3];
  const t0 = performance.now(); let worst = 0, log=[], trades=0, slain=0;
  for (let i=0;i<20*60*45 && w.winner===null;i++){ const a=performance.now(); tick(w); worst=Math.max(worst,performance.now()-a);
    for(const e of w.events) if (['fall','war','peace','pact','betray','surprise','truce'].includes(e.type)) log.push(`${e.type}${e.clan ?? e.a + '-' + e.b}@${(w.time/60).toFixed(1)}`);
    slain+=w.events.filter((e)=>e.type==='slain').length;
    trades+=w.events.filter((e)=>e.type==='trade').length;
    w.events.length=0;
    if(i%(20*300)===0) log.push(`[${(w.time/60)|0}m `+w.clans.map((c,k)=>`${townsOf(w,k).length}/${popUsed(w,k)}/${c.silver|0}`).join(' ')+']');
  }
  log.push('pesquisas '+w.clans.map((c)=>Object.values(c.tech).join('')).join(' ')+' trocas '+trades+' cidadaos mortos '+slain);
  console.log(seed, 'winner', w.winner, 'min', (w.time/60).toFixed(1), 'avg ms', ((performance.now()-t0)/(w.time*20)).toFixed(3), 'worst', worst.toFixed(1), log.join(' '));
}
