/**
 * Soft, synthesized sound effects (no audio files). Everything is quiet, short and
 * low-passed: wooden taps, felt-like puffs and small bells, closer to ASMR than to a game.
 */
export type Sfx =
  | 'place'
  | 'move'
  | 'remove'
  | 'flip'
  | 'pair'
  | 'shift'
  | 'select'
  | 'tap'
  | 'undo'
  | 'error'
  | 'step'
  | 'correct'
  | 'wrong'
  | 'complete'
  | 'insight';

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noise: AudioBuffer | null = null;
let enabled = true;
const last: Partial<Record<Sfx, number>> = {};

const MASTER = 0.22;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

function audio(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4200;
    lp.Q.value = 0.4;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.ratio.value = 3;
    out = ctx.createGain();
    out.gain.value = MASTER;
    out.connect(lp).connect(comp).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** A short pitched knock: sine with a quick downward pitch settle and a fast decay. */
function knock(a: AudioContext, t: number, f: number, dur: number, g: number, type: OscillatorType = 'sine') {
  const o = a.createOscillator();
  const v = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f * 1.35, t);
  o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.025, dur / 2));
  v.gain.setValueAtTime(0.0001, t);
  v.gain.exponentialRampToValueAtTime(g, t + 0.004);
  v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(v).connect(out!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** Filtered noise: the "texture" of wood, paper or felt. */
function hiss(a: AudioContext, t: number, f: number, dur: number, g: number, q = 1.2, sweepTo?: number) {
  const s = a.createBufferSource();
  s.buffer = noise;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(f, t);
  if (sweepTo) bp.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  bp.Q.value = q;
  const v = a.createGain();
  v.gain.setValueAtTime(0.0001, t);
  v.gain.exponentialRampToValueAtTime(g, t + 0.005);
  v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(bp).connect(v).connect(out!);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

/** A soft bell: sine plus a faint octave partial, slow release. */
function bell(a: AudioContext, t: number, f: number, g: number, dur = 1.1) {
  for (const [mul, gg] of [
    [1, g],
    [2.01, g * 0.18],
  ] as const) {
    const o = a.createOscillator();
    const v = a.createGain();
    o.type = 'sine';
    o.frequency.value = f * mul;
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(gg, t + 0.012);
    v.gain.exponentialRampToValueAtTime(0.0001, t + dur * (mul > 1 ? 0.5 : 1));
    o.connect(v).connect(out!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

const GAP: Partial<Record<Sfx, number>> = { tap: 40, select: 40, move: 60, place: 45, error: 300, wrong: 300 };

export function play(name: Sfx) {
  const a = audio();
  if (!a || !out) return;
  const now = performance.now();
  if (now - (last[name] ?? 0) < (GAP[name] ?? 80)) return;
  last[name] = now;
  const t = a.currentTime + 0.005;
  const j = 1 + (Math.random() - 0.5) * 0.06; // tiny pitch variation so repeats feel organic
  switch (name) {
    case 'place':
      knock(a, t, 430 * j, 0.09, 0.5);
      hiss(a, t, 2600 * j, 0.035, 0.12, 2);
      break;
    case 'move':
      hiss(a, t, 1800 * j, 0.05, 0.06, 1.5, 1200);
      knock(a, t + 0.01, 620 * j, 0.05, 0.12);
      break;
    case 'remove':
      hiss(a, t, 1400, 0.14, 0.12, 0.8, 500);
      knock(a, t, 300 * j, 0.08, 0.2);
      break;
    case 'flip':
      knock(a, t, 560 * j, 0.05, 0.28);
      hiss(a, t, 3200, 0.03, 0.06, 2);
      knock(a, t + 0.055, 760 * j, 0.06, 0.24);
      break;
    case 'pair':
      // a soft "pop" as the pair dissolves
      knock(a, t, 880 * j, 0.07, 0.3);
      bell(a, t + 0.04, 1320 * j, 0.06, 0.5);
      hiss(a, t, 4000, 0.06, 0.04, 1, 7000);
      break;
    case 'shift':
      hiss(a, t, 900, 0.18, 0.07, 0.7, 2600);
      knock(a, t + 0.08, 520 * j, 0.07, 0.16);
      break;
    case 'select':
      knock(a, t, 1250 * j, 0.03, 0.1);
      break;
    case 'tap':
      knock(a, t, 980 * j, 0.03, 0.09);
      hiss(a, t, 3500, 0.015, 0.03, 2);
      break;
    case 'undo':
      knock(a, t, 520 * j, 0.05, 0.18);
      knock(a, t + 0.05, 420 * j, 0.06, 0.14);
      break;
    case 'error':
      knock(a, t, 180, 0.12, 0.28, 'triangle');
      break;
    case 'step':
      bell(a, t, 1046.5, 0.07, 0.7);
      break;
    case 'correct':
      bell(a, t, 659.25, 0.11);
      bell(a, t + 0.09, 987.77, 0.09, 1.3);
      break;
    case 'wrong':
      knock(a, t, 233, 0.12, 0.22, 'triangle');
      knock(a, t + 0.12, 196, 0.16, 0.18, 'triangle');
      break;
    case 'complete':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(a, t + i * 0.11, f, 0.09, 1.4));
      break;
    case 'insight':
      [1318.5, 1975.5, 1567.98].forEach((f, i) => bell(a, t + i * 0.07, f, 0.05, 1.2));
      break;
  }
}
