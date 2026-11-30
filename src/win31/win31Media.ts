/** Sounds as lists of notes: the .WAV and .MID files of this PC, their effects, and playing them. Pure. */
import { scramble } from './win31WriteDoc';

export interface Note {
  /** Frequency in hertz. */
  f: number;
  /** Start and duration in seconds. */
  t: number;
  d: number;
  /** Loudness, 1 = normal. */
  g: number;
}

export interface Wave {
  notes: Note[];
  length: number;
}

const n = (f: number, t: number, d: number, g = 1): Note => ({ f, t, d, g });

/** The four sounds that come with Windows, as the notes the sound card plays for them. */
const STOCK: Record<string, Wave> = {
  'DING.WAV': { length: 0.55, notes: [n(1568, 0, 0.5, 1.6), n(3136, 0, 0.25, 0.6)] },
  'CHORD.WAV': { length: 0.75, notes: [n(523, 0, 0.7), n(659, 0, 0.7), n(784, 0, 0.7)] },
  'CHIMES.WAV': { length: 1.2, notes: [1047, 880, 784, 659].map((f, i) => n(f, i * 0.16, 0.7, 1.2)) },
  'TADA.WAV': { length: 1.15, notes: [...[392, 494, 587].map((f) => n(f, 0, 0.16, 0.5)), ...[523, 659, 784, 1047].map((f) => n(f, 0.2, 0.9, 0.5))] },
};

const hz = (midi: number): number => Math.round(440 * 2 ** ((midi - 69) / 12));

/** A tune from [midi note, beats] pairs; 0 is a rest. */
function tune(bpm: number, melody: Array<[number, number]>, bass: Array<[number, number]>): Wave {
  const beat = 60 / bpm;
  const notes: Note[] = [];
  let len = 0;
  for (const [line, gain] of [[melody, 1], [bass, 0.6]] as Array<[Array<[number, number]>, number]>) {
    let t = 0;
    for (const [m, b] of line) {
      if (m) notes.push(n(hz(m), +(t * beat).toFixed(3), +(b * beat * 0.92).toFixed(3), gain));
      t += b;
    }
    len = Math.max(len, t * beat);
  }
  return { notes: notes.sort((a, b) => a.t - b.t), length: +len.toFixed(2) };
}

/** The MIDI file in the Windows directory: a short tune written for this museum. */
const SONGS: Record<string, Wave> = {
  'CANYON.MID': tune(
    132,
    [
      [67, 1], [72, 1], [76, 1], [79, 1], [77, 1.5], [76, 0.5], [74, 2],
      [65, 1], [69, 1], [74, 1], [77, 1], [76, 1.5], [74, 0.5], [72, 2],
      [67, 1], [72, 1], [76, 1], [79, 1], [81, 1.5], [79, 0.5], [77, 1], [76, 1],
      [74, 1], [77, 1], [76, 1], [74, 1], [72, 3], [0, 1],
      [79, 0.5], [81, 0.5], [79, 0.5], [76, 0.5], [72, 1], [76, 1], [74, 0.5], [76, 0.5], [74, 0.5], [71, 0.5], [67, 2],
      [77, 0.5], [79, 0.5], [77, 0.5], [74, 0.5], [71, 1], [74, 1], [72, 4],
    ],
    [
      [48, 2], [55, 2], [53, 2], [55, 2], [41, 2], [48, 2], [48, 2], [55, 2],
      [48, 2], [55, 2], [53, 2], [48, 2], [43, 2], [50, 2], [48, 3], [0, 1],
      [48, 2], [52, 2], [43, 2], [47, 2], [43, 2], [50, 2], [48, 4],
    ]
  ),
};

const MAGIC = 'RIFF\u00ff';

export function encodeWave(w: Wave): string {
  return MAGIC + scramble(JSON.stringify(w));
}

/** Reads a sound file. The ones that came with Windows hold no data of their own and are known by name. */
export function decodeWave(raw: string, name: string): Wave | null {
  if (raw === '') {
    const w = STOCK[name.toUpperCase()] ?? SONGS[name.toUpperCase()];
    return w ? { length: w.length, notes: w.notes.map((x) => ({ ...x })) } : null;
  }
  if (!raw.startsWith(MAGIC)) return null;
  try {
    const w = JSON.parse(scramble(raw.slice(MAGIC.length))) as Wave;
    return Array.isArray(w.notes) && typeof w.length === 'number' ? w : null;
  } catch {
    return null;
  }
}

/** Bytes on disk at 22 kHz, 8-bit, mono. */
export const waveBytes = (w: Wave): number => 44 + Math.round(w.length * 22050);

export const isMidi = (name: string): boolean => /\.(MID|RMI)$/i.test(name);

export function changeSpeed(w: Wave, k: number): Wave {
  return { length: w.length / k, notes: w.notes.map((x) => ({ f: Math.round(x.f * k), t: x.t / k, d: x.d / k, g: x.g })) };
}

export function changeVolume(w: Wave, k: number): Wave {
  return { length: w.length, notes: w.notes.map((x) => ({ ...x, g: Math.max(0.05, Math.min(4, x.g * k)) })) };
}

export function reverse(w: Wave): Wave {
  return { length: w.length, notes: w.notes.map((x) => ({ ...x, t: Math.max(0, w.length - x.t - x.d) })).sort((a, b) => a.t - b.t) };
}

export function addEcho(w: Wave): Wave {
  const echo = w.notes.map((x) => ({ ...x, t: x.t + 0.18, g: x.g * 0.45 }));
  return { length: w.length + 0.18, notes: [...w.notes, ...echo].sort((a, b) => a.t - b.t) };
}

/** Puts b into a at time `at`: pushing the rest of a later (insert) or sounding together with it (mix). */
export function combine(a: Wave, b: Wave, at: number, mix: boolean): Wave {
  const moved = b.notes.map((x) => ({ ...x, t: x.t + at }));
  if (mix) return { length: Math.max(a.length, at + b.length), notes: [...a.notes, ...moved].sort((x, y) => x.t - y.t) };
  const rest = a.notes.map((x) => (x.t >= at ? { ...x, t: x.t + b.length } : x));
  return { length: a.length + b.length, notes: [...rest, ...moved].sort((x, y) => x.t - y.t) };
}

export function cut(w: Wave, from: number, to: number): Wave {
  return { length: Math.max(0, to - from), notes: w.notes.filter((x) => x.t >= from && x.t < to).map((x) => ({ ...x, t: x.t - from })) };
}

/** How loud the sound is at a moment, 0 to about 1, for drawing its shape. */
export function level(w: Wave, t: number): number {
  let a = 0;
  for (const x of w.notes) if (t >= x.t && t < x.t + x.d) a += x.g * (1 - (t - x.t) / x.d) * 0.4;
  return Math.min(1, a);
}

/** Plays a sound from wherever it is; call tick as time passes. The sound card gets each note as it falls due. */
export class Player {
  public pos = 0;
  public playing = false;

  constructor(
    public wave: Wave,
    private emit: (arg: string) => void
  ) {}

  public tick(dt: number): boolean {
    if (!this.playing) return false;
    const from = this.pos;
    this.pos = Math.min(this.wave.length, this.pos + dt);
    for (const x of this.wave.notes) if (x.t >= from && x.t < this.pos) this.emit(`${x.f},${x.d.toFixed(3)},${x.g.toFixed(2)},0`);
    if (this.pos >= this.wave.length) this.playing = false;
    return true;
  }
}
