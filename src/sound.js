import { settings } from './settings.js';

const D3 = 146.83;
const STEP = 0.19; // semicolcheia: a mesma grade serve lira e tambor, então o crossfade nunca desalinha
const LOOKAHEAD = 1.5; // abas ocultas só acordam timers a cada ~1 s
const MIN_GAP = 0.06;
const MAX_VOICES = 24;
const MASS_VOICES = 18; // sobra espaço para a trompa soar no meio de uma batalha cheia
const MASS = new Set(['hit', 'arrow', 'death']);
const STORAGE_KEY = 'skergard.muted';
const MUSIC = 0.2, DRY = 1, HALL_GAIN = 0.9; // volumes com o controle no máximo

const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];
const DRUM_CHANCE = [1, 0, 0, 0.35, 0.8, 0, 0.5, 0, 1, 0, 0.25, 0, 0.8, 0, 0.5, 0.3];
const MOODS = {
  calm: { calm: 1, battle: 0 },
  battle: { calm: 0.45, battle: 1 },
};

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const hz = (semitones) => D3 * 2 ** (semitones / 12);

// v = voz, t = início, p = variação de afinação
const EFFECTS = {
  select(v, t, p) {
    v.tone('triangle', 520 * p, t, 0.07, 0.3, { to: 640 * p });
  },
  order(v, t, p) {
    v.tone('triangle', 440 * p, t, 0.07, 0.3);
    v.tone('triangle', 660 * p, t + 0.06, 0.1, 0.3);
  },
  hit(v, t, p) {
    v.noise(t, 0.06, 0.5, { cut: 1800 * p, kind: 'bandpass' });
    v.tone('sine', 170 * p, t, 0.1, 0.4, { to: 70 });
    // parciais inarmônicas soam como lâmina; sem elas, como escudo de madeira
    if (Math.random() < 0.6) {
      for (const ratio of [1, 1.51, 2.37]) v.tone('triangle', 1150 * p * ratio, t, 0.16, 0.09 / ratio);
    }
  },
  // escudo que se parte: pancada, estalo da madeira e lascas caindo
  split(v, t, p) {
    v.tone('sine', 150 * p, t, 0.16, 0.6, { to: 55 });
    v.noise(t, 0.09, 0.9, { cut: 1300 * p, kind: 'bandpass' });
    for (let i = 0; i < 6; i++) v.noise(t + 0.04 + rand(0, 0.28), 0.025, rand(0.3, 0.6), { cut: rand(1600, 3400), kind: 'bandpass', q: 3 });
  },
  arrow(v, t, p) {
    v.noise(t, 0.17, 1.1, { attack: 0.03, cut: 3200 * p, cutEnd: 900 * p, kind: 'bandpass', q: 2.5 });
    v.tone('triangle', 230 * p, t, 0.05, 0.2, { to: 140 * p });
  },
  blaze(v, t, p) {
    v.noise(t, 0.7, 0.9, { attack: 0.12, cut: 500 * p, cutEnd: 1600 * p });
    for (let i = 0; i < 5; i++) v.noise(t + 0.2 + rand(0, 0.6), 0.03, 0.5, { cut: 2600 * p, kind: 'bandpass' });
  },
  death(v, t, p) {
    v.tone('sawtooth', 190 * p, t, 0.3, 0.3, { to: 75 * p, attack: 0.02, cut: 800, cutEnd: 250 });
    v.noise(t + 0.16, 0.16, 0.6, { cut: 320 });
  },
  build(v, t, p) {
    for (const [delay, gain] of [[0, 0.5], [0.17, 0.4], [0.34, 0.55]]) {
      v.tone('triangle', 330 * p * rand(0.96, 1.04), t + delay, 0.09, gain, { to: 190 * p });
      v.noise(t + delay, 0.03, gain * 0.6, { cut: 2200, kind: 'bandpass' });
    }
  },
  levelup(v, t, p) {
    [0, 7, 12, 16, 19].forEach((note, i) => v.pluck(hz(note) * p, t + i * 0.09, 1.3, 0.9));
  },
  horn(v, t, p) {
    v.horn(hz(-12) * p, t, 0.7, 0.4);
    v.horn(hz(-5) * p, t + 0.55, 1.7, 0.45);
  },
  capture(v, t, p) {
    v.drum(t, 0.8);
    v.horn(hz(0) * p, t, 0.4, 0.3);
    v.horn(hz(7) * p, t + 0.28, 1.1, 0.32);
    v.horn(hz(0) * p, t + 0.28, 1.1, 0.2);
  },
  lost(v, t, p) {
    v.horn(hz(3) * p, t, 0.55, 0.32);
    v.horn(hz(2) * p, t + 0.42, 0.55, 0.32);
    v.horn(hz(-5) * p, t + 0.84, 1.3, 0.35);
  },
  victory(v, t, p) {
    const line = [[0, 0, 0.4], [7, 0.3, 0.4], [12, 0.6, 0.7], [10, 1.2, 0.4], [12, 1.5, 2]];
    for (const [note, delay, dur] of line) {
      v.horn(hz(note) * p, t + delay, dur, 0.28);
      v.horn(hz(note - 12) * p, t + delay, dur, 0.2);
      v.drum(t + delay, 0.7);
    }
    [0, 7, 12, 16, 19, 24].forEach((note, i) => v.pluck(hz(note) * p, t + 1.5 + i * 0.1, 2, 0.3));
  },
  defeat(v, t, p) {
    [[0, 0], [-2, 0.8], [-4, 1.6], [-12, 2.4]].forEach(([note, delay], i) => {
      v.horn(hz(note) * p, t + delay, i === 3 ? 2.4 : 1.1, 0.3);
      v.drum(t + delay, 0.5);
    });
  },
  splash(v, t, p) {
    v.noise(t, 0.45, 0.6, { attack: 0.02, cut: 1700 * p, cutEnd: 300 });
    v.tone('sine', 260 * p, t + 0.05, 0.12, 0.2, { to: 520 * p });
  },
  error(v, t, p) {
    v.tone('square', 150 * p, t, 0.09, 0.35, { cut: 700 });
    v.tone('square', 120 * p, t + 0.1, 0.14, 0.35, { cut: 700 });
  },
};
const HALL = new Set(['levelup', 'horn', 'capture', 'lost', 'victory', 'defeat']);

function readMuted() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMuted(muted) {
  try {
    localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // sem armazenamento, a escolha vale só para esta sessão
  }
}

export function createSound() {
  let ctx = null;
  let bus, noiseBuffer, stringBuffer, stringHz;
  let muted = readMuted();
  let paused = false;
  let mood = 'calm';
  let voices = 0;
  const lastPlayed = {};

  let step = 0;
  let nextStep = 0;
  let drumsUntil = 0;
  let scale = DORIAN;
  let motif = null;
  let phrase = { steps: [], bowed: false };

  function makeBuffer(seconds, channels, fill) {
    const buffer = ctx.createBuffer(channels, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
    for (let c = 0; c < channels; c++) fill(buffer.getChannelData(c));
    return buffer;
  }

  // Karplus-Strong pré-calculado: um laço com DelayNode não passaria de ~340 Hz
  function fillString(data) {
    const period = Math.round(ctx.sampleRate / D3);
    stringHz = ctx.sampleRate / (period + 0.5);
    for (let i = 0; i < data.length; i++) {
      data[i] = i <= period ? rand(-0.7, 0.7) : 0.498 * (data[i - period] + data[i - period - 1]);
    }
  }

  function gainNode(value, ...targets) {
    const node = ctx.createGain();
    node.gain.value = value;
    for (const target of targets) node.connect(target);
    return node;
  }

  function buildGraph() {
    noiseBuffer = makeBuffer(5, 1, (data) => data.forEach((_, i) => { data[i] = rand(-1, 1); }));
    stringBuffer = makeBuffer(3, 1, fillString);

    const output = gainNode(muted ? 0 : 1, ctx.destination);
    // O compressor deixa passar transientes; a curva é o teto que garante pico < 1
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = Math.abs(i / 1024 - 1) * 4;
      return Math.sign(i - 1024) * (x < 0.6 ? x : 0.6 + 0.35 * Math.tanh((x - 0.6) / 0.35));
    });
    ceiling.connect(output);
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.2;
    compressor.connect(gainNode(0.25, ceiling));

    const master = gainNode(0.7, compressor);
    const reverb = ctx.createConvolver();
    reverb.buffer = makeBuffer(2.6, 2, (data) => data.forEach((_, i) => {
      data[i] = rand(-1, 1) * (1 - i / data.length) ** 3;
    }));
    reverb.connect(gainNode(0.35, master));

    const music = gainNode(MUSIC * settings.music, master, reverb);
    bus = {
      music,
      output,
      dry: gainNode(DRY * settings.fx, master),
      hall: gainNode(HALL_GAIN * settings.fx, master, reverb),
      melody: gainNode(1.5, music),
      calm: gainNode(MOODS[mood].calm, music),
      battle: gainNode(MOODS[mood].battle, music),
    };
  }

  function wobble(param, frequency, depth) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = frequency;
    lfo.connect(gainNode(depth, param));
    lfo.start();
  }

  function drone(target, notes, cutoff, level) {
    const filter = ctx.createBiquadFilter();
    filter.frequency.value = cutoff;
    filter.connect(gainNode(level, target));
    wobble(filter.frequency, rand(0.05, 0.08), cutoff * 0.35);
    for (const note of notes) {
      for (const detune of [-5, 4]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = hz(note);
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start();
      }
    }
  }

  function wind(target) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.8;
    const swell = gainNode(0.16, target);
    // períodos sem múltiplo comum: a onda do mar não se repete de forma audível
    wobble(swell.gain, 0.071, 0.07);
    wobble(swell.gain, 0.113, 0.05);
    wobble(filter.frequency, 0.047, 180);
    source.connect(filter).connect(swell);
    source.start();
  }

  function voice(target, level = 1, pan = 0, onDone) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(target);
    const out = gainNode(level, panner);
    let alive = 0;

    function run(source, t, dur, gain, options = {}, offset = 0) {
      const { attack = 0.004, hold = 0, cut, cutEnd = cut, kind = 'lowpass', q = 0.7 } = options;
      const envelope = gainNode(0, out);
      envelope.gain.setValueAtTime(0, t);
      envelope.gain.linearRampToValueAtTime(gain, t + attack);
      envelope.gain.setValueAtTime(gain, t + attack + hold);
      envelope.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = source;
      if (cut) {
        const filter = ctx.createBiquadFilter();
        filter.type = kind;
        filter.Q.value = q;
        filter.frequency.setValueAtTime(cut, t);
        filter.frequency.exponentialRampToValueAtTime(cutEnd, t + dur);
        node = source.connect(filter);
      }
      node.connect(envelope);
      alive++;
      source.onended = () => {
        source.disconnect();
        envelope.disconnect();
        if (--alive > 0) return;
        out.disconnect();
        panner.disconnect();
        onDone?.();
      };
      source.start(t, offset);
      source.stop(t + dur + 0.02);
    }

    const v = {
      tone(type, frequency, t, dur, gain, options = {}) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, t);
        osc.frequency.exponentialRampToValueAtTime(options.to ?? frequency, t + (options.glide ?? dur));
        run(osc, t, dur, gain, options);
      },
      noise(t, dur, gain, options) {
        const source = ctx.createBufferSource();
        source.buffer = noiseBuffer;
        run(source, t, dur, gain, options, rand(0, 4));
      },
      pluck(frequency, t, dur, gain) {
        const source = ctx.createBufferSource();
        source.buffer = stringBuffer;
        source.playbackRate.value = frequency / stringHz;
        run(source, t, dur, gain, { attack: 0.002, cut: 3500, cutEnd: 1200 });
      },
      bow(frequency, t, dur, gain) {
        for (const drift of [0.997, 1.003]) {
          v.tone('sawtooth', frequency * drift * 0.985, t, dur, gain, {
            to: frequency * drift, glide: 0.15, attack: 0.18, hold: dur * 0.4, cut: 1100, cutEnd: 600, q: 2,
          });
        }
      },
      horn(frequency, t, dur, gain) {
        for (const drift of [0.996, 1.004]) {
          v.tone('sawtooth', frequency * drift * 0.94, t, dur, gain, {
            to: frequency * drift, glide: 0.09, attack: 0.07, hold: dur * 0.5, cut: 1300, cutEnd: 350, q: 1.5,
          });
        }
      },
      drum(t, gain, pitch = 1) {
        v.tone('sine', 125 * pitch, t, 0.4, gain, { to: 52 * pitch, glide: 0.12 });
        v.noise(t, 0.07, gain * 0.4, { cut: 900 * pitch });
      },
    };
    return v;
  }

  function newPhrase() {
    if (Math.random() < 0.3) scale = scale === DORIAN ? AEOLIAN : DORIAN;
    if (motif && Math.random() < 0.35) {
      const shift = pick([-2, -1, 2, 3]);
      motif = motif.map((degree) => (degree === null ? null : clamp(degree + shift, 0, 11)));
    } else {
      motif = [];
      let degree = pick([0, 4, 4, 7]);
      for (let left = Math.floor(rand(3, 8)); left > 0; left--) {
        motif.push(degree, ...Array(pick([1, 1, 3, 3, 5])).fill(null));
        degree = clamp(degree + pick([-2, -1, -1, 1, 1, 2, 4]), 0, 11);
      }
      motif.push(pick([0, 4, 7]));
    }
    const rest = Array(Math.floor(rand(16, 52))).fill(null);
    return { steps: [...motif, ...rest], bowed: Math.random() < 0.3 };
  }

  function playStep(t) {
    if (!phrase.steps.length) phrase = newPhrase();
    const degree = phrase.steps.shift();
    if (degree !== null) {
      const frequency = hz(scale[degree % 7] + 12 * Math.floor(degree / 7));
      const v = voice(bus.melody, rand(0.7, 1), rand(-0.3, 0.3));
      if (phrase.bowed) v.bow(frequency, t, 1.3, 0.16);
      else v.pluck(frequency, t + rand(0, 0.02), 2.6, 0.8);
    }

    const beat = step % 16;
    if ((mood === 'battle' || t < drumsUntil) && Math.random() < DRUM_CHANCE[beat]) {
      const strong = beat % 8 === 0;
      voice(bus.battle, rand(0.8, 1)).drum(t + rand(0, 0.012), strong ? 1 : 0.5, strong ? 1 : rand(1.35, 1.5));
    }
    step++;
  }

  function tick() {
    const now = ctx.currentTime;
    // timer atrasado (aba oculta): pula o que passou em vez de despejar tudo junto
    if (nextStep < now) nextStep = now + 0.1;
    while (nextStep < now + LOOKAHEAD) {
      playStep(nextStep);
      nextStep += STEP;
    }
  }

  // resume/suspend rejeitam sem gesto do usuário; o próximo unlock tenta de novo
  const syncState = () => (paused ? ctx.suspend() : ctx.resume()).catch(() => {});

  return {
    get muted() {
      return muted;
    },

    unlock() {
      if (!ctx) {
        if (!globalThis.AudioContext) return;
        ctx = new AudioContext();
        buildGraph();
        drone(bus.calm, [-12, -5], 320, 0.1);
        drone(bus.battle, [-24, -17], 240, 0.22);
        wind(bus.calm);
        tick();
        setInterval(tick, 250);
      }
      if (ctx.state !== 'running') syncState();
    },

    play(name, volume = 1, pan = 0) {
      if (!ctx || paused || muted || !settings.fx || !Object.hasOwn(EFFECTS, name) || !(volume > 0)) return;
      const now = ctx.currentTime;
      if (now - lastPlayed[name] < MIN_GAP) return;
      if (voices >= (MASS.has(name) ? MASS_VOICES : MAX_VOICES)) return;
      lastPlayed[name] = now;
      voices++;
      const hall = HALL.has(name);
      const v = voice(hall ? bus.hall : bus.dry, Math.min(volume, 1), clamp(pan || 0, -1, 1), () => { voices--; });
      EFFECTS[name](v, now + 0.005, hall ? rand(0.99, 1.01) : rand(0.93, 1.07));
    },

    setMood(next) {
      if (next === mood || !Object.hasOwn(MOODS, next)) return;
      mood = next;
      if (!ctx) return;
      const now = ctx.currentTime;
      drumsUntil = now + 5;
      bus.calm.gain.setTargetAtTime(MOODS[mood].calm, now, 1.3);
      bus.battle.gain.setTargetAtTime(MOODS[mood].battle, now, 1.3);
    },

    // aplica os volumes das configurações
    mix() {
      if (!ctx) return;
      for (const [node, value] of [[bus.music, MUSIC * settings.music], [bus.dry, DRY * settings.fx], [bus.hall, HALL_GAIN * settings.fx]]) node.gain.setTargetAtTime(value, ctx.currentTime, 0.03);
    },

    toggleMute() {
      muted = !muted;
      saveMuted(muted);
      if (ctx) bus.output.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03);
      return muted;
    },

    setPaused(value) {
      paused = Boolean(value);
      if (ctx) syncState();
    },
  };
}
