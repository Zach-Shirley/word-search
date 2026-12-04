// All sound is synthesised with Web Audio: no audio files.
// Music: an original, mellow electric-piano loop with soft brushed drums.

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'word-search';
const prefs = { music: localStorage.getItem(`${KEY}.music`) !== '0', sfx: localStorage.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.32;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}


export type Sfx = 'tick' | 'found' | 'wrong' | 'hint' | 'done' | 'tile' | 'back' | 'right' | 'skip' | 'click' | 'best';
export function sfx(kind: Sfx, n = 0) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'tick': tone(sfxBus, t, mtof(72 + [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19][Math.min(11, n)]), 0.035, 0.07, 'sine'); break;
    case 'found': [76, 79, 84].forEach((m, i) => tine(sfxBus, t + i * 0.07, mtof(m + (n % 3) * 2), 0.06)); break;
    case 'wrong': tone(sfxBus, t, 220, 0.05, 0.14, 'triangle', 170); break;
    case 'hint': tone(sfxBus, t, mtof(88), 0.04, 0.3, 'sine'); tone(sfxBus, t + 0.08, mtof(91), 0.03, 0.3, 'sine'); break;
    case 'done': [72, 76, 79, 84, 88].forEach((m, i) => tine(sfxBus, t + i * 0.1, mtof(m), 0.08)); break;
    case 'best': [79, 83, 86, 91].forEach((m, i) => tine(sfxBus, t + 0.55 + i * 0.1, mtof(m), 0.07)); break;
    case 'tile': tone(sfxBus, t, mtof(67 + n * 2), 0.04, 0.06, 'square'); break;
    case 'back': tone(sfxBus, t, mtof(60), 0.035, 0.06, 'square'); break;
    case 'right': [72, 79, 84].forEach((m, i) => tone(sfxBus, t + i * 0.06, mtof(m), 0.05, 0.15, 'triangle')); break;
    case 'skip': tone(sfxBus, t, mtof(67), 0.04, 0.12, 'triangle', mtof(60)); break;
    case 'click': tone(sfxBus, t, mtof(84), 0.04, 0.06, 'square'); break;
  }
}

// ---- music: 4/4, 84 bpm, eighth-note grid: Fmaj7 – Em7 – Dm7 – Cmaj7 ----
let timer = 0, step = 0, next = 0, busy = false;
export function setBusy(on: boolean) { busy = on; }
const CHORDS = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
const LEAD = [
  [76, -1, 74, 72, -1, -1, 69, -1], [71, -1, 72, 74, -1, 76, -1, -1],
  [77, -1, 76, 74, -1, 72, -1, 69], [71, -1, -1, 67, -1, -1, -1, -1],
];
function ep(t: number, m: number, vol: number, dur: number) { tone(musicBus, t, mtof(m), vol, dur, 'sine'); tone(musicBus, t, mtof(m) * 2, vol * 0.18, dur * 0.4, 'sine'); }
function scheduleStep(t: number, s: number) {
  const bar = Math.floor(s / 8) % 4, pos = s % 8, cyc = Math.floor(s / 32);
  const ch = CHORDS[bar];
  if (pos === 0) { tone(musicBus, t, mtof(ch[0] - 12), 0.08, 1.2, 'triangle'); ch.forEach((m, i) => ep(t + i * 0.02, m, 0.02, 1.6)); }
  if (pos === 5) ch.slice(1).forEach(m => ep(t, m, 0.014, 0.6));
  if (busy && (pos === 2 || pos === 6)) noiseHit(t, 0.025, 0.12, 2400);   // brushes
  if (pos % 2 === 1) noiseHit(t, 0.006, 0.04, 8000);
  const n = LEAD[bar][pos];
  if (n > 0 && cyc % 2 === 1) ep(t, n, 0.035, 0.7);
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += 60 / 84 / 2; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
