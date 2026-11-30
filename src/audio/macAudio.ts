// Procedural 1986 Macintosh Plus Web Audio sound synthesizer

export type MacBeepSound = 'simple' | 'clink' | 'boing' | 'indigo';

class MacAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 5; // 0..7 Control Panel volume

  private ensureContext(): AudioContext | null {
    if (this.muted || this.volume <= 0 || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private gainScale(): number {
    return (this.volume / 7) * 0.85;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(7, Math.round(vol)));
  }

  public getVolume(): number {
    return this.volume;
  }

  // Authentic Mac Plus single square/triangle startup chime (F#4-ish crisp chime)
  public playStartupChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(370, now); // F#4
    osc2.frequency.setValueAtTime(740, now);
    const vol = 0.08 * this.gainScale();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.65);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2100;

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.68);
    osc2.stop(now + 0.68);
  }

  public playSystemBeep(kind: MacBeepSound = 'simple'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    const osc = ctx.createOscillator();
    const vol = 0.09 * this.gainScale();

    if (kind === 'simple') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(784, now);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (kind === 'clink') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1320, now);
      osc.frequency.exponentialRampToValueAtTime(1760, now + 0.06);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (kind === 'boing') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.25);
      gain.gain.setValueAtTime(vol * 1.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.07);
      gain.gain.setValueAtTime(vol * 0.7, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    }
  }

  public playBombError(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.setValueAtTime(165, now + 0.11);
    gain.gain.setValueAtTime(0.08 * this.gainScale(), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playKeyClick(heavy = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.024;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.25));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = heavy ? 1350 : 2100;
    bp.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.value = (heavy ? 0.13 : 0.09) * Math.max(0.3, this.gainScale());
    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public playMouseClick(down: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(down ? 1650 : 1200, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.015);
    gain.gain.setValueAtTime((down ? 0.07 : 0.045) * Math.max(0.3, this.gainScale()), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.02);
  }

  // Iconic Sony 800K auto-eject / insert motorized whir + mechanical clunk
  public playFloppyEject(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const motor = ctx.createOscillator();
    const mGain = ctx.createGain();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(160, now);
    motor.frequency.linearRampToValueAtTime(320, now + 0.28);
    motor.frequency.linearRampToValueAtTime(140, now + 0.42);
    mGain.gain.setValueAtTime(0.001, now);
    mGain.gain.linearRampToValueAtTime(0.045, now + 0.06);
    mGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    motor.connect(mGain);
    mGain.connect(ctx.destination);
    motor.start(now);
    motor.stop(now + 0.48);

    // Final mechanical latch pop
    const pop = ctx.createOscillator();
    const pGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(260, now + 0.41);
    pop.frequency.exponentialRampToValueAtTime(75, now + 0.49);
    pGain.gain.setValueAtTime(0.11, now + 0.41);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    pop.connect(pGain);
    pGain.connect(ctx.destination);
    pop.start(now + 0.41);
    pop.stop(now + 0.51);
  }

  public playFloppyInsertAndRead(durationMs = 1100): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const steps = Math.max(4, Math.floor(durationMs / 135));

    // Mechanical latch snap
    const latch = ctx.createOscillator();
    const lGain = ctx.createGain();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(190, now);
    latch.frequency.exponentialRampToValueAtTime(70, now + 0.06);
    lGain.gain.setValueAtTime(0.08, now);
    lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    latch.connect(lGain);
    lGain.connect(ctx.destination);
    latch.start(now);
    latch.stop(now + 0.08);

    // Stepper motor track seeks
    for (let i = 0; i < steps; i++) {
      const t = now + 0.09 + i * 0.125;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(115 + (i % 3) * 28, t);
      gain.gain.setValueAtTime(0.032, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    }
  }

  public playPaddleHit(wall = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(wall ? 420 : 680, now);
    osc.frequency.exponentialRampToValueAtTime(wall ? 260 : 340, now + 0.04);
    gain.gain.setValueAtTime(0.06 * Math.max(0.3, this.gainScale()), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const macAudio = new MacAudioEngine();
