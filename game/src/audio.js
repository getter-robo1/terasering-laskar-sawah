// audio.js — procedural WebAudio: gamelan-flavoured plucks for the ambient
// loop and short synthesized effects. No audio files, no network.

let ctx = null;
let master = null;
let muted = false;
let ambientTimer = null;
let noteIndex = 0;

// Pelog-ish scale for the ambient metallophone loop.
const SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3];
const MELODY = [0, 2, 4, 3, 2, 4, 5, 4, 2, 1, 2, 0, 4, 3, 2, 1];

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startAmbient();
  } catch (e) { /* audio is decoration; never break the game for it */ }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.15, filterFreq = 1200, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = filterFreq;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
}

function startAmbient() {
  if (ambientTimer) return;
  ambientTimer = setInterval(() => {
    if (!ctx || muted || document.hidden) return;
    const note = SCALE[MELODY[noteIndex % MELODY.length]];
    noteIndex += 1;
    tone(note, 0.9, 'triangle', 0.045);
    tone(note * 2, 0.4, 'sine', 0.015);
    if (noteIndex % 8 === 0) tone(130.8, 1.6, 'sine', 0.06); // gong-ish root
  }, 620);
}

export function playSound(name) {
  if (!ctx || muted) return;
  switch (name) {
    case 'select': tone(660, 0.08, 'triangle', 0.12); break;
    case 'move': noise(0.12, 0.06, 500); tone(220, 0.1, 'sine', 0.05, 180); break;
    case 'hit': noise(0.15, 0.22, 900); tone(160, 0.18, 'square', 0.1, 70); break;
    case 'crit': noise(0.25, 0.3, 1400); tone(880, 0.3, 'sawtooth', 0.12, 220); break;
    case 'miss': noise(0.2, 0.12, 2400); break;
    case 'kill': tone(392, 0.25, 'triangle', 0.16, 196); noise(0.3, 0.18, 400); break;
    case 'heal': [523, 659, 784].forEach((f, i) => tone(f, 0.35, 'sine', 0.12, null, i * 0.09)); break;
    case 'buff': [440, 554, 659].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, null, i * 0.07)); break;
    case 'ability': tone(330, 0.3, 'sawtooth', 0.07, 660); noise(0.25, 0.1, 1800); break;
    case 'turn': tone(523, 0.12, 'triangle', 0.1); tone(784, 0.18, 'triangle', 0.1, null, 0.1); break;
    case 'enemyTurn': tone(233, 0.2, 'triangle', 0.12); tone(175, 0.3, 'triangle', 0.12, null, 0.14); break;
    case 'victory': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.16, null, i * 0.16)); break;
    case 'defeat': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.55, 'triangle', 0.14, null, i * 0.2)); break;
    case 'weather': noise(0.8, 0.08, 700); break;
    default: break;
  }
}
