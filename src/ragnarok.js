// Música do Ragnarök, na mesma tônica (ré) do resto do jogo. 111 bpm, mais rápida que a batalha comum (79).
// Pesada demais para tocar ao vivo no celular: é composta uma vez, fora do tempo real, e toca gravada
const D3 = 146.83, S = 0.135, BAR = 16 * S, START = 0.3;
const RATE = 44100, END = 93.4; // o último eco some aqui, e a música recomeça pela trompa
const hz = (n) => D3 * 2 ** (n / 12);
let seed = 7; // sorteio próprio: a música sai sempre igual
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

function compose(ctx) {
  const gain = (v, ...to) => { const g = ctx.createGain(); g.gain.value = v; to.forEach((d) => g.connect(d)); return g; };
  const filt = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const buffer = (sec, ch, fill) => { const b = ctx.createBuffer(ch, sec * ctx.sampleRate, ctx.sampleRate); for (let c = 0; c < ch; c++) fill(b.getChannelData(c)); return b; };
  const noiseBuf = buffer(5, 1, (d) => { for (let i = 0; i < d.length; i++) d[i] = rnd(-1, 1); });
  const period = Math.round(ctx.sampleRate / D3);
  const stringBuf = buffer(3, 1, (d) => { // corda dedilhada (Karplus-Strong), como a lira do jogo
    for (let i = 0; i < d.length; i++) d[i] = i < period ? rnd(-1, 1) : 0.498 * (d[i - period] + d[Math.max(0, i - period - 1)]);
  });

  const comp = ctx.createDynamicsCompressor();
  Object.assign(comp.threshold, { value: -14 }); comp.ratio.value = 3; comp.attack.value = 0.012; comp.release.value = 0.18; 
  const out = gain(1.33, filt('highpass', 28, 0.7, ctx.destination)); // abaixo disso só gasta alto-falante
  out.gain.setValueAtTime(1.33, END - 2.6); out.gain.linearRampToValueAtTime(0, END);
  comp.connect(out);
  // brilho: sem isto o grave cobre tudo na caixinha do celular
  const shelf = (type, f, db, to) => { const b = filt(type, f, 0.7, to); b.gain.value = db; return b; };
  const master = gain(0.5, shelf('lowshelf', 110, -2, shelf('peaking', 1500, 5, shelf('highshelf', 2800, 5, comp))));
  const verb = ctx.createConvolver();
  verb.buffer = buffer(4, 2, (d) => { let l = 0; for (let i = 0; i < d.length; i++) { l += 0.35 * (rnd(-1, 1) - l); d[i] = l * (1 - i / d.length) ** 3.5; } });
  verb.connect(filt('highpass', 130, 0.7, gain(0.5, master)));
  const bus = (dry, wet) => { const g = gain(1); g.connect(gain(dry, master)); g.connect(gain(wet, verb)); return g; };
  const drums = bus(1, 0.28), far = bus(0.25, 1), lead = bus(0.8, 0.55), low = bus(1, 0.15), choir = bus(0.7, 0.7);

  // Cada som só vira nós de áudio perto da hora de tocar e sai do grafo ao acabar; tudo de uma vez deixa a geração lenta demais.
  const queue = [], live = [];
  const late0 = (fn) => (...a) => { queue.push([a[0], () => fn(...a)]); }, late1 = (fn) => (...a) => { queue.push([a[1], () => fn(...a)]); };
  const env = (t, a, hold, rel, g, to) => { const e = gain(0, to); live.push([t + a + hold + rel + 0.1, e]); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.setValueAtTime(g, t + a + hold); e.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel); return e; };
  const pan = (p, to) => { const n = ctx.createStereoPanner(); n.pan.value = p; n.connect(to); return n; };
  const osc = (type, f, t, end, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(to); o.start(t); o.stop(end); return o; };
  const noise = (t, dur, to) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.connect(to); s.start(t, rnd(0, 4)); s.stop(t + dur); };

  const war = late0(function (t, g, pitch = 1, n = 3) { // tambor de guerra: vários batedores quase juntos
    for (let i = 0; i < n; i++) {
      const at = t + (i ? rnd(0, 0.022) : 0), p = pitch * rnd(0.96, 1.05), to = pan(i ? rnd(-0.6, 0.6) : 0, drums), v = g / (1 + i * 0.7);
      const o = osc('sine', 150 * p, at, at + 1, env(at, 0.002, 0.03, 0.55, v, to)); o.frequency.exponentialRampToValueAtTime(50 * p, at + 0.09);
      const b = osc('triangle', 260 * p, at, at + 0.3, env(at, 0.001, 0, 0.2, v * 0.4, to)); b.frequency.exponentialRampToValueAtTime(95 * p, at + 0.08);
      noise(at, 0.12, filt('lowpass', 3000 * p, 0.7, env(at, 0.001, 0, 0.09, v * 0.8, to)));
    }
  });
  const shield = late0(function (t, g) { g *= 1.3; // lanças batendo nos escudos
    for (let i = 0; i < 4; i++) {
      const at = t + rnd(0, 0.025), to = pan(rnd(-0.8, 0.8), drums);
      noise(at, 0.08, filt('bandpass', rnd(1300, 2300), 1.6, env(at, 0.001, 0, 0.06, g * 0.6, to)));
      osc('triangle', rnd(340, 430), at, at + 0.1, env(at, 0.001, 0, 0.07, g * 0.3, to));
    }
  });
  const anvil = late0(function (t, g) { for (const r of [1, 1.51, 2.37, 3.13]) osc('triangle', 870 * r, t, t + 0.9, env(t, 0.001, 0, 0.8 / r, g * 0.13 / r, pan(0.35, lead))); });
  const horn = late1(function (n, t, dur, g, to = lead) {
    for (const d of [0.995, 1.005]) {
      const f = filt('lowpass', 500, 1.3, env(t, 0.08, dur * 0.7, dur * 0.3 + 0.15, g, pan((d - 1) * 60, to)));
      f.frequency.setValueAtTime(350, t); f.frequency.linearRampToValueAtTime(2400, t + 0.16); f.frequency.linearRampToValueAtTime(950, t + dur);
      const o = osc('sawtooth', hz(n) * d * 0.95, t, t + dur + 0.3, f); o.frequency.exponentialRampToValueAtTime(hz(n) * d, t + 0.1);
    }
  });
  const bow = late1(function (n, t, dur, g, p = -0.3) { // tagelharpa: crina áspera, com a corda solta junto
    const to = filt('peaking', 900, 1.5, env(t, 0.025, dur * 0.6, dur * 0.4, g, pan(p, lead)));
    for (const [k, v] of [[n, 1], [n, 0.8], [-12, 0.35]]) osc('sawtooth', hz(k) * rnd(0.996, 1.004), t, t + dur + 0.05, gain(v, filt('lowpass', 1900, 1, to)));
    noise(t, dur, filt('bandpass', 2400, 1, gain(0.12, to)));
  });
  const pluck = late1(function (n, t, g, p = 0.25) { const s = ctx.createBufferSource(); s.buffer = stringBuf; s.playbackRate.value = hz(n) / (ctx.sampleRate / (period + 0.5)); s.connect(filt('lowpass', 2600, 0.7, env(t, 0.002, 0.3, 2, g, pan(p, lead)))); s.start(t); s.stop(t + 2.4); });
  const VOWEL = { o: [[430, 1], [820, 0.5], [2500, 0.1]], a: [[680, 1], [1150, 0.6], [2600, 0.18]], u: [[320, 1], [700, 0.3], [2300, 0.05]] };
  const men = late1(function (n, t, dur, g, vowel = 'o', many = 5) { // coro de homens
    const e = env(t, 0.16, Math.max(0, dur - 0.3), 0.4, g, choir);
    for (const [f, v] of VOWEL[vowel]) {
      const b = filt('bandpass', f, 4, gain(v * 2.2, e));
      for (let i = 0; i < many; i++) {
        const o = osc('sawtooth', hz(n) * rnd(0.992, 1.008), t, t + dur + 0.5, gain(1 / many, b));
        osc('sine', rnd(4.2, 5.8), t, t + dur + 0.5, gain(hz(n) * 0.007, o.frequency));
      }
    }
  });
  const throat = late1(function (n, t, dur, g) { // canto gutural: nota grave com a oitava de baixo roncando
    const e = env(t, 0.06, dur * 0.7, dur * 0.3, g, low), am = gain(0.55, e);
    osc('square', hz(n) / 2, t, t + dur + 0.1, gain(0.45, am.gain));
    for (const [f, v] of [[300, 1], [620, 0.9], [1500, 0.35]]) {
      const b = filt('bandpass', f, 5, gain(v * 2, am)); b.frequency.setValueAtTime(f * 0.85, t); b.frequency.linearRampToValueAtTime(f * 1.3, t + dur * 0.5); b.frequency.linearRampToValueAtTime(f * 0.9, t + dur);
      osc('sawtooth', hz(n), t, t + dur + 0.1, b); osc('sawtooth', hz(n) * 1.006, t, t + dur + 0.1, b);
    }
  });
  const shout = late0(function (t, g) { g *= 1.5; // "hu!" do bando
    for (let i = 0; i < 7; i++) {
      const at = t + rnd(0, 0.03), f0 = rnd(125, 190), e = env(at, 0.012, 0.07, 0.16, g, pan(rnd(-0.9, 0.9), choir));
      for (const [f, v] of [[480, 1], [950, 0.6], [2400, 0.15]]) {
        const b = filt('bandpass', f * rnd(0.9, 1.1), 3, gain(v, e));
        const o = osc('sawtooth', f0 * 1.25, at, at + 0.3, b); o.frequency.exponentialRampToValueAtTime(f0 * 0.75, at + 0.24);
        noise(at, 0.25, gain(0.5, b));
      }
    }
  });
  const drone = late1(function (n, t, dur, g, cut) {
    const f = filt('lowpass', cut, 1, env(t, 2, dur - 2, 2.5, g, low));
    for (const d of [0.997, 1.002]) { osc('sawtooth', hz(n) * d, t, t + dur + 2.6, f); osc('sawtooth', hz(n + 7) * d, t, t + dur + 2.6, gain(0.5, f)); }
    osc('sine', 0.09, t, t + dur + 2.6, gain(cut * 0.4, f.frequency));
  });

  const at = (bar, step = 0) => START + bar * BAR + step * S;
  const human = () => rnd(0, 0.01);
  // tema de 8 compassos: [nota, duração em semicolcheias]; o mi bemol (1) no fim é a sombra do Ragnarök
  const THEME = [[0, 4], [0, 2], [3, 2], [7, 8], [8, 4], [7, 2], [5, 2], [7, 8], [10, 4], [8, 2], [7, 2], [5, 4], [3, 4], [5, 4], [3, 2], [2, 2], [-2, 8],
    [0, 4], [0, 2], [3, 2], [7, 4], [12, 4], [10, 4], [8, 2], [7, 2], [8, 8], [7, 4], [5, 2], [3, 2], [1, 8], [0, 14], [null, 2]];
  const ROOT = [0, 0, -4, -2, 0, -4, 1, 0];
  const theme = (bar, play) => { let s = 0; for (const [n, d] of THEME) { if (n !== null) play(n, at(bar, s), d * S); s += d; } };

  const MAIN = [1, 0, 0, 0, 0.4, 0, 1, 0, 0, 0, 0.45, 0, 0.9, 0, 0.5, 0];
  const FAST = [1, 0, 0.45, 0.25, 0.5, 0.25, 1, 0, 0.5, 0.25, 0.5, 0.25, 0.95, 0.25, 0.6, 0.35];
  const beat = (bar, pat, g, n) => pat.forEach((v, s) => v && war(at(bar, s) + human(), v * g, v > 0.7 ? 1 : 1.5, n));
  const fill = (bar, g) => { for (let s = 8; s < 16; s++) { war(at(bar, s), g * (0.45 + (s - 8) * 0.075), 1.9 - (s - 8) * 0.1, 2); if (s > 11) war(at(bar, s + 0.5), g * 0.5, 1.6, 1); } };
  const RIFF = [0, null, 0, 0, 3, null, 0, null, 0, null, 0, 0, 1, null, -2, null]; // ostinato do arco
  const riff = (bar, root, g) => RIFF.forEach((n, s) => n !== null && bow((s < 12 ? root : 0) + n, at(bar, s), S * (s % 4 ? 0.9 : 1.5), g * (s % 4 ? 0.7 : 1), bar % 2 ? 0.3 : -0.3));

  // vento do começo ao fim, mais forte nas pausas
  { const g = gain(0.07, master), f = filt('bandpass', 480, 0.8, g); noise(0, END, f); osc('sine', 0.11, 0, END, gain(0.035, g.gain)); osc('sine', 0.07, 0, END, gain(190, f.frequency)); }

  // 1. Gjallarhorn (0 a 3)
  drone(-24, at(0), 40 * BAR, 0.16, 230);
  horn(-12, at(0, 2), 2.6, 0.3, far); horn(-5, at(1, 2), 3.2, 0.3, far); horn(-12, at(2, 2), 1.4, 0.34, far); horn(1, at(2, 10), 1.3, 0.24, far); horn(0, at(3, 1), 2.2, 0.32, far);
  for (let b = 0; b < 4; b++) { war(at(b), 0.5, 0.85, 2); war(at(b, 2), 0.3, 0.85, 1); if (b > 1) { war(at(b, 8), 0.45, 0.85, 2); war(at(b, 10), 0.3, 0.85, 1); } }
  fill(3, 0.6);

  // 2. a marcha (4 a 11)
  for (let b = 4; b < 12; b++) {
    b % 4 === 3 ? (beat(b, MAIN.slice(0, 8), 0.8, 3), fill(b, 0.8)) : beat(b, MAIN, 0.8, 3);
    throat(-12, at(b), 7 * S, 0.3); throat(-12, at(b, 8), 7 * S, 0.24);
    if (b >= 6) { shield(at(b, 4), 0.4); shield(at(b, 12), 0.45); }
    if (b >= 8) riff(b, 0, 0.07);
    if (b === 7 || b === 11) { shout(at(b, 0), 0.3); shout(at(b, 6), 0.3); }
  }

  // 3. o tema, trompas (12 a 19)
  theme(12, (n, t, d) => { horn(n, t, d, 0.17); horn(n - 12, t, d, 0.16); });
  for (let b = 12; b < 20; b++) {
    const r = ROOT[b - 12];
    b % 4 === 3 ? (beat(b, FAST.slice(0, 8), 0.8, 3), fill(b, 0.85)) : beat(b, b % 2 ? FAST : MAIN, 0.85, 3);
    riff(b, r, 0.05); men(r - 12, at(b), BAR, 0.24); men(r - 5, at(b), BAR, 0.14, 'o', 4);
    shield(at(b, 4), 0.45); shield(at(b, 12), 0.5);
    if (b % 2) { shout(at(b, 8), 0.3); shout(at(b, 14), 0.24); }
  }

  // 4. silêncio antes do fim: a lira do jogo lembra o tema (20 a 23)
  war(at(20), 1, 0.7, 4);
  [[0, 0], [3, 6], [7, 8], [8, 16], [7, 20], [5, 22], [3, 24], [10, 32], [8, 36], [7, 38], [5, 40], [3, 44], [1, 48], [0, 54]].forEach(([n, s]) => { pluck(n + 12, at(20, s), 0.5); pluck(n, at(20, s) + 0.02, 0.3, -0.25); });
  men(-12, at(20), 2 * BAR, 0.14, 'u'); men(-16, at(22), BAR, 0.16, 'u'); men(-11, at(23), BAR, 0.2, 'o');
  for (let b = 21; b < 24; b++) { war(at(b), 0.5, 0.8, 2); war(at(b, 2), 0.32, 0.8, 1); }
  for (let s = 0; s < 16; s++) war(at(23, s), 0.12 + s * 0.045, 1.7, 2);
  shout(at(23, 14), 0.4);

  // 5. Ragnarök (24 a 39): tudo junto, coro no tema
  for (const b of [24, 32]) theme(b, (n, t, d) => { if (b > 24) { horn(n + 12, t, d, 0.07); pluck(n + 12, t, 0.35); } men(n, t, d, 0.34, 'a', 6); men(n - 12, t, d, 0.26, 'o', 5); horn(n, t, d, 0.15); horn(n - 12, t, d, 0.17); });
  for (let b = 24; b < 40; b++) {
    const r = ROOT[(b - 24) % 8];
    b % 4 === 3 ? (beat(b, FAST.slice(0, 8), 0.9, 4), fill(b, 1)) : beat(b, FAST, 0.92, 4);
    riff(b, r, 0.06); riff(b, r + 12, 0.035); throat(r - 12, at(b), BAR * 0.95, 0.2);
    for (const s of [4, 12]) { shield(at(b, s), 0.6); anvil(at(b, s), 0.5); }
    shout(at(b, 0), 0.26); if (b % 2) shout(at(b, 8), 0.34);
  }
  // última pancada e a trompa que fica
  war(at(40), 1.1, 0.7, 5); war(at(40) + 0.03, 0.8, 1, 4); shout(at(40), 0.45); anvil(at(40), 0.6);
  men(-12, at(40), 2.4, 0.26); horn(-12, at(40, 1), 4, 0.34, far); horn(-24, at(40, 1), 4, 0.3, far);

  queue.sort((a, b) => a[0] - b[0]);
  const feed = (now) => {
    while (queue.length && queue[0][0] < now + 1.1) queue.shift()[1]();
    for (let i = live.length; i--;) if (live[i][0] < now) live.splice(i, 1)[0][1].disconnect();
  };
  feed(0);
  for (let t = 1; t < END; t++) ctx.suspend(t).then(() => { feed(t); ctx.resume(); });
}

// devolve a música pronta, ou null onde o navegador não sabe compor aos poucos (aí segue a música da batalha)
export async function record() {
  if (!globalThis.OfflineAudioContext?.prototype.suspend) return null;
  const ctx = new OfflineAudioContext(2, END * RATE, RATE);
  compose(ctx);
  return ctx.startRendering();
}
