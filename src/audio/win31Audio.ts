import { Win31Sound } from '../win31/win31Types';
import { hallAudio } from './hallAudio';

type Dest = { ctx: AudioContext; out: AudioNode; t: number; noise: AudioBuffer };

function tone(d: Dest, type: OscillatorType, freq: number, start: number, dur: number, gain: number, endFreq?: number): void {
  const osc = d.ctx.createOscillator();
  const g = d.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, d.t + start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, d.t + start + dur);
  g.gain.setValueAtTime(gain, d.t + start);
  g.gain.setValueAtTime(gain, d.t + start + dur * 0.8);
  g.gain.exponentialRampToValueAtTime(0.0001, d.t + start + dur);
  osc.connect(g);
  g.connect(d.out);
  osc.start(d.t + start);
  osc.stop(d.t + start + dur + 0.02);
}

function burst(d: Dest, filter: BiquadFilterType, freq: number, start: number, dur: number, gain: number): void {
  const src = d.ctx.createBufferSource();
  src.buffer = d.noise;
  const f = d.ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  const g = d.ctx.createGain();
  g.gain.setValueAtTime(gain, d.t + start);
  g.gain.exponentialRampToValueAtTime(0.0001, d.t + start + dur);
  src.connect(f);
  f.connect(g);
  g.connect(d.out);
  src.start(d.t + start, Math.random() * 1.5);
  src.stop(d.t + start + dur + 0.02);
}

/** Synthesized mechanical and PC-speaker sounds of the 486, played from its place in the hall. */
export function playWin31Sound(kind: Win31Sound): void {
  hallAudio.playAt('win31', (ctx, out, t, noise) => {
    const d: Dest = { ctx, out, t, noise };
    switch (kind) {
      case 'post_beep':
        tone(d, 'square', 1000, 0, 0.22, 0.05);
        break;
      case 'beep':
        tone(d, 'square', 800, 0, 0.12, 0.045);
        break;
      case 'hdd_seek':
        for (let i = 0; i < 3; i++) burst(d, 'bandpass', 1900 + Math.random() * 900, i * 0.035 + Math.random() * 0.01, 0.022, 0.5);
        break;
      case 'hdd_spinup':
        tone(d, 'triangle', 55, 0, 2.6, 0.03, 210);
        burst(d, 'lowpass', 600, 0.2, 2.4, 0.12);
        break;
      case 'fdd_seek':
        for (let i = 0; i < 5; i++) tone(d, 'square', 92 + (i % 2) * 14, i * 0.07, 0.05, 0.03);
        burst(d, 'bandpass', 700, 0, 0.4, 0.25);
        break;
      case 'power_on':
        burst(d, 'lowpass', 240, 0, 0.09, 1.2);
        tone(d, 'sine', 120, 0.02, 0.5, 0.05, 60);
        tone(d, 'sine', 15600, 0.1, 0.9, 0.004);
        break;
      case 'power_off':
        burst(d, 'lowpass', 220, 0, 0.1, 1.1);
        tone(d, 'triangle', 190, 0.02, 1.4, 0.02, 40);
        break;
      case 'key':
        burst(d, 'highpass', 2600, 0, 0.018, 0.5);
        burst(d, 'lowpass', 420, 0.004, 0.03, 0.5);
        break;
      case 'ding':
        tone(d, 'sine', 1568, 0, 0.5, 0.09);
        tone(d, 'sine', 3136, 0, 0.25, 0.03);
        break;
      case 'chord':
        for (const f of [523, 659, 784]) tone(d, 'triangle', f, 0, 0.7, 0.05);
        break;
      case 'chimes':
        [1047, 880, 784, 659].forEach((f, i) => {
          tone(d, 'sine', f, i * 0.16, 0.7, 0.06);
          tone(d, 'sine', f * 2.01, i * 0.16, 0.3, 0.015);
        });
        break;
      case 'tada':
        for (const f of [392, 494, 587]) tone(d, 'sawtooth', f, 0, 0.16, 0.022);
        for (const f of [523, 659, 784, 1047]) tone(d, 'sawtooth', f, 0.2, 0.9, 0.022);
        break;
      case 'click':
        burst(d, 'bandpass', 3200, 0, 0.012, 0.35);
        break;
      case 'switch':
        burst(d, 'bandpass', 1500, 0, 0.03, 0.9);
        break;
      case 'floppy_insert':
        burst(d, 'lowpass', 900, 0, 0.05, 0.9);
        burst(d, 'bandpass', 1800, 0.09, 0.04, 0.8);
        break;
      case 'floppy_eject':
        burst(d, 'bandpass', 1400, 0, 0.04, 0.9);
        tone(d, 'triangle', 320, 0.03, 0.09, 0.02, 520);
        break;
      case 'degauss':
        tone(d, 'sawtooth', 60, 0, 1.1, 0.06, 52);
        burst(d, 'lowpass', 180, 0, 0.9, 0.6);
        break;
    }
  });
}
