// Procedural Web Audio API sound engine for the 2000 Ruby iMac G3 & Mac OS X 10.3 Panther.
// Zero external audio files — every chime, motor, alert, and ambient hum is synthesized in code.

export type PantherAlertSound =
  | 'Sosumi'
  | 'Basso'
  | 'Blow'
  | 'Bottle'
  | 'Frog'
  | 'Funk'
  | 'Glass'
  | 'Hero'
  | 'Morse'
  | 'Ping'
  | 'Pop'
  | 'Purr'
  | 'Submarine'
  | 'Tink';

export const PANTHER_ALERT_SOUNDS: PantherAlertSound[] = [
  'Sosumi',
  'Basso',
  'Blow',
  'Bottle',
  'Frog',
  'Funk',
  'Glass',
  'Hero',
  'Morse',
  'Ping',
  'Pop',
  'Purr',
  'Submarine',
  'Tink',
];

class ImacAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private outdoorGain: GainNode | null = null;
  private itunesGain: GainNode | null = null;
  private itunesTimer: number | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private volume = 0.72;
  private muted = false;
  private ambientStarted = false;
  private powerOn = false;
  private outdoorEnabled = false;
  private isDay = true;
  private alertSound: PantherAlertSound = 'Sosumi';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.03 * w) / 1.03;
      data[i] = last * 2.8;
    }
    this.noiseBuffer = buf;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.ambientStarted) return;
    this.startAmbientBed();
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.masterGain || this.ambientStarted) return;
    this.ambientStarted = true;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = this.powerOn ? 0.06 : 0;
    this.ambientGain.connect(this.masterGain);

    // Gentle convection/fan air bed (slot-loading iMacs had no noisy fan, mostly HD + CRT)
    if (this.noiseBuffer) {
      const fanSrc = this.ctx.createBufferSource();
      fanSrc.buffer = this.noiseBuffer;
      fanSrc.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      const g = this.ctx.createGain();
      g.gain.value = 0.28;
      fanSrc.connect(lp);
      lp.connect(g);
      g.connect(this.ambientGain);
      fanSrc.start();
    }

    // Quantum Fireball 20GB 5400rpm subtle platter hum (~90 Hz + 180 Hz)
    const hdOsc = this.ctx.createOscillator();
    hdOsc.type = 'sine';
    hdOsc.frequency.value = 90;
    const hdGain = this.ctx.createGain();
    hdGain.gain.value = 0.06;
    hdOsc.connect(hdGain);
    hdGain.connect(this.ambientGain);
    hdOsc.start();

    // Faint 15.7kHz CRT flyback whine scaled down to comfortable 11.4kHz whisper
    const crtOsc = this.ctx.createOscillator();
    crtOsc.type = 'sine';
    crtOsc.frequency.value = 11400;
    const crtGain = this.ctx.createGain();
    crtGain.gain.value = 0.011;
    crtOsc.connect(crtGain);
    crtGain.connect(this.ambientGain);
    crtOsc.start();

    // Optional faint outdoor room ambience
    this.outdoorGain = this.ctx.createGain();
    this.outdoorGain.gain.value = this.outdoorEnabled ? 0.028 : 0;
    this.outdoorGain.connect(this.masterGain);
    if (this.noiseBuffer) {
      const breeze = this.ctx.createBufferSource();
      breeze.buffer = this.noiseBuffer;
      breeze.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = this.isDay ? 680 : 420;
      bp.Q.value = 0.9;
      breeze.connect(bp);
      bp.connect(this.outdoorGain);
      breeze.start();
    }
  }

  public setAmbientPower(on: boolean): void {
    this.powerOn = on;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.ambientStarted) this.startAmbientBed();
    if (this.ambientGain) {
      this.ambientGain.gain.setTargetAtTime(on ? 0.06 : 0, ctx.currentTime, 0.25);
    }
  }

  public setOutdoorAmbient(enabled: boolean, day: boolean): void {
    this.outdoorEnabled = enabled;
    this.isDay = day;
    const ctx = this.ensureContext();
    if (!ctx || !this.outdoorGain) return;
    this.outdoorGain.gain.setTargetAtTime(enabled ? 0.032 : 0, ctx.currentTime, 0.35);
  }

  public isOutdoorEnabled(): boolean {
    return this.outdoorEnabled;
  }

  public setVolume(percent: number): void {
    this.volume = Math.max(0, Math.min(1, percent / 100));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public getVolume(): number {
    return Math.round(this.volume * 100);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setAlertSound(name: PantherAlertSound): void {
    this.alertSound = name;
  }

  public getAlertSound(): PantherAlertSound {
    return this.alertSound;
  }

  // Classic F# major warm layered startup chime (1998-2016 PowerPC / Intel Macs)
  public playStartupChime(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const freqs = [92.5, 185.0, 277.18, 369.99, 466.16, 554.37, 739.99];
    const gains = [0.22, 0.18, 0.14, 0.15, 0.11, 0.09, 0.06];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gains[idx], t + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 2.85);

      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 2.95);
    });
  }

  public playShutdownThunk(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.28);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  public playCrtDegauss(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.45);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.58);
  }

  public playAlert(sound?: PantherAlertSound): void {
    const name = sound ?? this.alertSound;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;

    const tone = (
      freq: number,
      endFreq: number,
      dur: number,
      type: OscillatorType = 'sine',
      vol = 0.22,
      delay = 0
    ) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t + delay);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + delay + dur);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t + delay);
      g.gain.linearRampToValueAtTime(vol, t + delay + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + delay + dur);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + delay);
      osc.stop(t + delay + dur + 0.02);
    };

    switch (name) {
      case 'Sosumi':
        tone(523.25, 523.25, 0.09, 'triangle', 0.2, 0);
        tone(659.25, 659.25, 0.09, 'triangle', 0.2, 0.06);
        tone(783.99, 783.99, 0.16, 'triangle', 0.22, 0.12);
        break;
      case 'Basso':
        tone(110, 72, 0.26, 'sawtooth', 0.18);
        break;
      case 'Blow':
        tone(380, 560, 0.24, 'sine', 0.18);
        break;
      case 'Bottle':
        tone(640, 620, 0.14, 'sine', 0.2);
        break;
      case 'Frog':
        tone(210, 145, 0.08, 'square', 0.11, 0);
        tone(240, 165, 0.09, 'square', 0.11, 0.09);
        break;
      case 'Funk':
        tone(220, 290, 0.12, 'sawtooth', 0.14, 0);
        tone(330, 440, 0.15, 'triangle', 0.16, 0.1);
        break;
      case 'Glass':
        tone(1320, 1320, 0.24, 'sine', 0.18, 0);
        tone(1980, 1980, 0.18, 'sine', 0.1, 0.01);
        break;
      case 'Hero':
        tone(440, 440, 0.1, 'triangle', 0.18, 0);
        tone(659.25, 659.25, 0.22, 'triangle', 0.2, 0.09);
        break;
      case 'Morse':
        tone(880, 880, 0.07, 'sine', 0.18, 0);
        tone(880, 880, 0.07, 'sine', 0.18, 0.11);
        break;
      case 'Ping':
        tone(1046.5, 1046.5, 0.22, 'sine', 0.2);
        break;
      case 'Pop':
        tone(290, 620, 0.06, 'sine', 0.22);
        break;
      case 'Purr':
        tone(150, 140, 0.18, 'triangle', 0.16, 0);
        tone(160, 148, 0.18, 'triangle', 0.12, 0.1);
        break;
      case 'Submarine':
        tone(480, 480, 0.26, 'sine', 0.2, 0);
        tone(480, 480, 0.22, 'sine', 0.1, 0.22);
        break;
      case 'Tink':
        tone(1760, 1740, 0.09, 'sine', 0.18);
        break;
    }
  }

  public playCdSlotMotor(eject: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    // Roller servo whirr
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(eject ? 420 : 280, t);
    osc.frequency.linearRampToValueAtTime(eject ? 250 : 460, t + 0.38);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.46);

    if (!eject) {
      // Disc spin-up whoosh
      const spin = ctx.createOscillator();
      spin.type = 'sine';
      spin.frequency.setValueAtTime(140, t + 0.4);
      spin.frequency.exponentialRampToValueAtTime(420, t + 1.15);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.001, t + 0.4);
      sg.gain.linearRampToValueAtTime(0.05, t + 0.65);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 1.25);
      spin.connect(sg);
      sg.connect(this.masterGain);
      spin.start(t + 0.4);
      spin.stop(t + 1.3);
    }
  }

  public playTrashEmpty(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    [0, 0.07, 0.15].forEach((off) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800 + off * 2200;
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.08);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(t + off);
      src.stop(t + off + 0.09);
    });
  }

  public playDockPoof(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.2);
  }

  public playScreenshot(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.055);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  public playIChat(kind: 'send' | 'receive'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const notes = kind === 'send' ? [523.25, 783.99] : [659.25, 880.0];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, t + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.06 + 0.11);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + idx * 0.06);
      osc.stop(t + idx * 0.06 + 0.12);
    });
  }

  public playClick(down = true): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(down ? 1100 : 820, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.02);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  public playKey(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640 + Math.random() * 140, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.026);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.035);
  }

  public playItunesLoop(active: boolean, baseTempoMs = 340): void {
    if (this.itunesTimer !== null) {
      window.clearInterval(this.itunesTimer);
      this.itunesTimer = null;
    }
    if (!active) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (!this.itunesGain) {
      this.itunesGain = ctx.createGain();
      this.itunesGain.gain.value = 0.08;
      this.itunesGain.connect(this.masterGain);
    }
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
    let step = 0;
    const playStep = () => {
      if (!this.ctx || !this.itunesGain) return;
      const t = this.ctx.currentTime;
      const note = scale[(step * 3 + (step % 4)) % scale.length];
      const osc = this.ctx.createOscillator();
      osc.type = step % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(note, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.itunesGain);
      osc.start(t);
      osc.stop(t + 0.3);
      step++;
    };
    playStep();
    this.itunesTimer = window.setInterval(playStep, baseTempoMs);
  }

  public dispose(): void {
    if (this.itunesTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.itunesTimer);
      this.itunesTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.ambientStarted = false;
  }
}

export const imacAudio = new ImacAudioEngine();
