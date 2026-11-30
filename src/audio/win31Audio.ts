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
const DTMF: Record<string, [number, number]> = {
  '1': [697, 1209], '2': [697, 1336], '3': [697, 1477], '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
  '7': [852, 1209], '8': [852, 1336], '9': [852, 1477], '*': [941, 1209], '0': [941, 1336], '#': [941, 1477],
};

/** The modem's little speaker: dial tone, then the number as touch tones or as pulses. Returns when the dialling ends. */
function dial(d: Dest, number: string, pulse: boolean): number {
  tone(d, 'sine', 350, 0, 0.7, 0.03);
  tone(d, 'sine', 440, 0, 0.7, 0.03);
  let t = 0.8;
  for (const ch of number) {
    if (ch === ',' || ch === '-') {
      t += ch === ',' ? 1 : 0.08;
      continue;
    }
    const f = DTMF[ch];
    if (!f) continue;
    if (pulse) {
      const n = ch === '0' ? 10 : Number(ch) || 1;
      for (let i = 0; i < n; i++) burst(d, 'bandpass', 900, t + i * 0.1, 0.03, 0.7);
      t += n * 0.1 + 0.5;
    } else {
      tone(d, 'sine', f[0], t, 0.09, 0.035);
      tone(d, 'sine', f[1], t, 0.09, 0.035);
      t += 0.14;
    }
  }
  return t;
}

export function playWin31Sound(kind: Win31Sound, arg = ''): void {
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
      case 'modem_dial':
      case 'modem_pulse':
        dial(d, arg, kind === 'modem_pulse');
        break;
      case 'modem_connect': {
        // ringing at the far end, the answer tone, then the two modems negotiating
        for (const s of [0.3, 2.3]) {
          tone(d, 'sine', 440, s, 1.2, 0.025);
          tone(d, 'sine', 480, s, 1.2, 0.025);
        }
        const a = 4;
        tone(d, 'sine', 2100, a, 1.3, 0.04);
        tone(d, 'sine', 1300, a + 1.4, 0.5, 0.035);
        tone(d, 'sine', 2250, a + 1.9, 0.6, 0.035);
        tone(d, 'sine', 1200, a + 2.5, 0.5, 0.03);
        tone(d, 'sine', 2400, a + 2.5, 0.5, 0.03);
        burst(d, 'bandpass', 1800, a + 3, 1.6, 0.5);
        burst(d, 'bandpass', 2400, a + 3.2, 1.4, 0.35);
        tone(d, 'sawtooth', 1800, a + 3, 1.6, 0.012, 1750);
        break;
      }
      case 'modem_hangup':
        burst(d, 'bandpass', 1200, 0, 0.05, 0.8);
        break;
      case 'note': {
        // 'frequency,seconds,loudness,delay[,square]'
        const parts = arg.split(',');
        const [f, sec, gain, delay] = parts.map(Number);
        // the PC speaker (QBasic's SOUND and PLAY) is a square wave; the sound card's notes are softer
        if (f > 0) tone(d, parts[4] === 'square' ? 'square' : 'triangle', f, Math.max(0, delay || 0), Math.max(0.04, sec || 0.2), Math.max(0.005, Math.min(0.12, 0.05 * (gain || 1))));
        break;
      }
      case 'cd_spin':
        // the spindle winds up, hunts for a disc, and gives up
        tone(d, 'triangle', 70, 0, 1.1, 0.025, 330);
        burst(d, 'bandpass', 2600, 0.1, 1.5, 0.1);
        for (let i = 0; i < 3; i++) burst(d, 'bandpass', 1300, 1.0 + i * 0.22, 0.03, 0.5);
        tone(d, 'triangle', 330, 1.6, 0.9, 0.02, 60);
        break;
      case 'fdd_grind':
        for (let i = 0; i < 4; i++) tone(d, 'sawtooth', 58 + (i % 2) * 6, i * 0.06, 0.055, 0.03);
        burst(d, 'bandpass', 420, 0, 0.26, 0.35);
        break;
      case 'degauss':
        tone(d, 'sawtooth', 60, 0, 1.1, 0.06, 52);
        burst(d, 'lowpass', 180, 0, 0.9, 0.6);
        break;
    }
  });
}
