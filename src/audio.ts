// Suoni e musica generati con Web Audio: nessun file esterno.
// Musica: notte d'estate sul balcone, marimba + basso morbido + grilli.

let ctx: AudioContext | null = null;
let master: GainNode;
let musicBus: GainNode;
let sfxBus: GainNode;
let noise: AudioBuffer;
let muted = new URLSearchParams(location.search).has("muto");

export function initAudio() {
  if (ctx) {
    if (ctx.state !== "running") void ctx.resume();
    return;
  }
  // iOS 17+: "playback" suona anche con l'interruttore silenzioso
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "playback";
  ctx = new AudioContext();
  const unlock = ctx.createBufferSource();
  unlock.buffer = ctx.createBuffer(1, 1, 22050);
  unlock.connect(ctx.destination);
  unlock.start();
  void ctx.resume();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.3;
  musicBus.connect(master);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.6;
  sfxBus.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function toggleMute() {
  muted = !muted;
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
  return muted;
}
export const isMuted = () => muted;

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function env(g: GainNode, t: number, a: number, dur: number, vol: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function osc(bus: GainNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, a = 0.005) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, a, dur, vol);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function hiss(bus: GainNode, t: number, dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = "bandpass") {
  if (!ctx) return;
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  env(g, t, 0.003, dur, vol);
  s.connect(f).connect(g).connect(bus);
  s.start(t, Math.random() * 0.3);
  s.stop(t + dur + 0.02);
}

export const sfx = {
  // ronzio corto: sega filtrata che sale, con vibrato veloce
  flap() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = "sawtooth";
    const base = 560 + Math.random() * 60;
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.06);
    o.frequency.exponentialRampToValueAtTime(base * 1.1, t + 0.16);
    lfo.frequency.value = 38;
    lg.gain.value = 18;
    lfo.connect(lg).connect(o.frequency);
    f.type = "bandpass";
    f.frequency.value = 1400;
    f.Q.value = 2;
    env(g, t, 0.01, 0.17, 0.16);
    o.connect(f).connect(g).connect(sfxBus);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.2);
    lfo.stop(t + 0.2);
  },
  point() {
    if (!ctx) return;
    const t = ctx.currentTime;
    osc(sfxBus, "triangle", hz(84), hz(84), t, 0.12, 0.22);
    osc(sfxBus, "triangle", hz(91), hz(91), t + 0.07, 0.22, 0.2);
    osc(sfxBus, "sine", hz(103), hz(103), t + 0.07, 0.15, 0.05);
  },
  zap() {
    if (!ctx) return;
    const t = ctx.currentTime;
    hiss(sfxBus, t, 0.35, 0.5, 3200, 0.7);
    for (let i = 0; i < 7; i++) {
      const tt = t + i * 0.035 + Math.random() * 0.02;
      osc(sfxBus, "square", 900 + Math.random() * 900, 120, tt, 0.05, 0.12, 0.001);
    }
    osc(sfxBus, "sawtooth", 160, 50, t, 0.4, 0.25, 0.002);
  },
  bonk() {
    if (!ctx) return;
    const t = ctx.currentTime;
    osc(sfxBus, "sine", 180, 60, t, 0.25, 0.4, 0.002);
    hiss(sfxBus, t, 0.12, 0.25, 500, 0.8, "lowpass");
  },
  fall() {
    if (!ctx) return;
    const t = ctx.currentTime;
    osc(sfxBus, "sine", 1100, 240, t, 0.55, 0.12, 0.02);
  },
  swoosh() {
    if (!ctx) return;
    hiss(sfxBus, ctx.currentTime, 0.25, 0.18, 1800, 0.6);
  },
  record() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [72, 76, 79, 84].forEach((m, i) => osc(sfxBus, "triangle", hz(m), hz(m), t + i * 0.09, 0.3, 0.2));
  },
  // cartello del nuovo ostacolo: due note in su
  level() {
    if (!ctx) return;
    const t = ctx.currentTime;
    osc(sfxBus, "square", hz(79), hz(79), t, 0.1, 0.07);
    osc(sfxBus, "square", hz(86), hz(86), t + 0.1, 0.22, 0.07);
    osc(sfxBus, "triangle", hz(67), hz(67), t, 0.3, 0.12);
  },
  // passaggio per un pelo: fruscio + campanellino
  pelo() {
    if (!ctx) return;
    const t = ctx.currentTime;
    hiss(sfxBus, t, 0.18, 0.2, 4200, 1.2);
    osc(sfxBus, "sine", hz(96), hz(100), t + 0.03, 0.25, 0.12);
  },
  // il geco: lingua che schiocca
  slurp() {
    if (!ctx) return;
    const t = ctx.currentTime;
    osc(sfxBus, "sine", 220, 900, t, 0.12, 0.3, 0.002);
    osc(sfxBus, "sine", 700, 160, t + 0.12, 0.18, 0.25, 0.002);
    hiss(sfxBus, t + 0.1, 0.1, 0.2, 1200, 2);
  },
  // fumo dello zampirone: due colpi di tosse
  cough() {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const d of [0, 0.2]) {
      hiss(sfxBus, t + d, 0.14, 0.45, 700, 0.9);
      osc(sfxBus, "sawtooth", 260, 140, t + d, 0.12, 0.08, 0.003);
    }
  },
  // easter egg: puntura e "ahia" che scende
  sting() {
    if (!ctx) return;
    const t = ctx.currentTime;
    osc(sfxBus, "square", 2400, 1800, t, 0.05, 0.1, 0.001);
    osc(sfxBus, "sawtooth", 520, 180, t + 0.15, 0.6, 0.18, 0.02);
    osc(sfxBus, "sine", 1040, 360, t + 0.15, 0.6, 0.08, 0.02);
    [84, 88, 91, 96].forEach((m, i) => osc(sfxBus, "triangle", hz(m), hz(m), t + 1.1 + i * 0.08, 0.3, 0.16));
  },
};

// ---------- musica ----------
const BPM = 96;
const STEP = 60 / BPM / 2; // crome
// I–vi–IV–V in Fa, arpeggi di marimba
const CHORDS = [
  [65, 69, 72, 77],
  [62, 65, 69, 74],
  [58, 62, 65, 70],
  [60, 64, 67, 72],
];
const ARP = [0, 1, 2, 3, 2, 1, 2, 3];
const BASS = [41, 38, 34, 36];
let timer = 0;
let nextT = 0;
let step = 0;
let playing = false;

function marimba(m: number, t: number, vol: number) {
  osc(musicBus, "sine", hz(m), hz(m), t, 0.35, vol, 0.004);
  osc(musicBus, "sine", hz(m) * 4, hz(m) * 4, t, 0.06, vol * 0.25, 0.002);
}

function cricket(t: number) {
  for (let i = 0; i < 3; i++) osc(musicBus, "sine", 4400, 4300, t + i * 0.045, 0.03, 0.03, 0.004);
}

function schedule() {
  if (!ctx) return;
  while (nextT < ctx.currentTime + 0.15) {
    const bar = Math.floor(step / 8) % 4;
    const s = step % 8;
    const ch = CHORDS[bar];
    marimba(ch[ARP[s]] + (s === 7 && bar === 3 ? 2 : 0), nextT, s % 2 ? 0.07 : 0.1);
    if (s === 0 || s === 5) osc(musicBus, "triangle", hz(BASS[bar]), hz(BASS[bar]), nextT, STEP * (s ? 2.5 : 4.5), 0.22, 0.01);
    if (s % 4 === 2) hiss(musicBus, nextT, 0.04, 0.05, 7000, 1, "highpass");
    if (step % 16 === 11 || step % 32 === 27) cricket(nextT + STEP * 0.3);
    nextT += STEP;
    step++;
  }
}

export function startMusic() {
  if (!ctx || playing) return;
  playing = true;
  nextT = ctx.currentTime + 0.05;
  step = 0;
  timer = window.setInterval(schedule, 40);
}
export function stopMusic() {
  playing = false;
  clearInterval(timer);
}
