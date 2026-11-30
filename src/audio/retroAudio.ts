/**
 * Procedural 1995/1996 GoldStar 486 PC & Windows 95 Audio Synthesizer (Web Audio API).
 * Zero external audio assets — all chimes, CRT buzz, fan hum, HDD seeks, floppy grinding,
 * dial-up modem handshakes, CD audio tracks, and mechanical keys are synthesized in real time.
 */

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private masterVolume = 0.75; // 0..1
  private ambientPower = false;
  private outdoorEnabled = true;
  private dayMode = true;

  private humGain: GainNode | null = null;
  private humOsc: OscillatorNode | null = null;
  private crtBuzzOsc: OscillatorNode | null = null;
  private humNoise: AudioBufferSourceNode | null = null;

  private outdoorGain: GainNode | null = null;
  private outdoorNoise: AudioBufferSourceNode | null = null;
  private outdoorTimer = 0;

  private cdGain: GainNode | null = null;
  private cdInterval = 0;
  private cdPlaying = false;
  private cdTrack = 1;
  private cdStep = 0;

  private lastKeyTime = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private outNode(): AudioNode | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    return this.masterGain;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : this.masterVolume, this.ctx.currentTime, 0.04);
    }
  }

  public getVolume(): number {
    return Math.round(this.masterVolume * 100);
  }

  public setVolume(pct: number): void {
    this.masterVolume = Math.max(0, Math.min(1, pct / 100));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.04);
    }
  }

  public setOutdoorAmbient(enabled: boolean, dayMode: boolean): void {
    this.outdoorEnabled = enabled;
    this.dayMode = dayMode;
    if (this.outdoorGain && this.ctx) {
      this.outdoorGain.gain.setTargetAtTime(enabled ? 0.012 : 0, this.ctx.currentTime, 0.25);
    }
  }

  public isOutdoorEnabled(): boolean {
    return this.outdoorEnabled;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.ambientPower) {
      this.setAmbientPower(true);
    }
  }

  public setAmbientPower(on: boolean): void {
    this.ambientPower = on;
    if (typeof window === 'undefined') return;
    if (!on) {
      if (this.humGain && this.ctx) {
        this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.14);
      }
      this.stopCdTrack();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (!this.humGain) {
      const gain = ctx.createGain();
      gain.gain.value = 0.018;
      gain.connect(this.masterGain);
      this.humGain = gain;

      // 120Hz PSU transformer hum
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 118;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.24;
      osc.connect(oscGain);
      oscGain.connect(gain);
      osc.start();
      this.humOsc = osc;

      // Quiet CRT flyback whine (~15.6kHz attenuated softly so it feels authentic, not piercing)
      const crtOsc = ctx.createOscillator();
      crtOsc.type = 'sine';
      crtOsc.frequency.value = 15625;
      const crtGain = ctx.createGain();
      crtGain.gain.value = 0.025;
      crtOsc.connect(crtGain);
      crtGain.connect(gain);
      crtOsc.start();
      this.crtBuzzOsc = crtOsc;

      // Soft 486 PSU / CPU fan air noise
      const bufSize = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.55;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 285;
      filter.Q.value = 0.85;

      noise.connect(filter);
      filter.connect(gain);
      noise.start();
      this.humNoise = noise;

      // Faint outdoor breeze / evening crickets bed
      const outGain = ctx.createGain();
      outGain.gain.value = this.outdoorEnabled ? 0.012 : 0;
      outGain.connect(this.masterGain);
      this.outdoorGain = outGain;

      const outNoise = ctx.createBufferSource();
      outNoise.buffer = buf;
      outNoise.loop = true;
      const outFilter = ctx.createBiquadFilter();
      outFilter.type = 'lowpass';
      outFilter.frequency.value = 420;
      outNoise.connect(outFilter);
      outFilter.connect(outGain);
      outNoise.start();
      this.outdoorNoise = outNoise;

      this.outdoorTimer = window.setInterval(() => {
        if (!this.outdoorEnabled || !this.outdoorGain || !this.ctx || this.muted) return;
        const now = this.ctx.currentTime;
        if (!this.dayMode && Math.random() < 0.45) {
          // Faint distant night cricket chirp
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = 'sine';
          o.frequency.value = 4150;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.004, now + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
          o.connect(g);
          g.connect(this.outdoorGain);
          o.start(now);
          o.stop(now + 0.1);
        } else if (this.dayMode && Math.random() < 0.25) {
          // Faint distant daytime bird tweet
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(2200, now);
          o.frequency.exponentialRampToValueAtTime(2950, now + 0.08);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.0035, now + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
          o.connect(g);
          g.connect(this.outdoorGain);
          o.start(now);
          o.stop(now + 0.12);
        }
      }, 2800);
    } else {
      this.humGain.gain.setTargetAtTime(0.018, ctx.currentTime, 0.2);
    }
  }

  public playCrtPowerOn(): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Mechanical desktop power switch clunk + HDD spin-up whine
    this.triggerNoiseClick(ctx, out, now, 0.048, 680, 0.25);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now + 0.05);
    osc.frequency.exponentialRampToValueAtTime(11800, now + 0.55);
    gain.gain.setValueAtTime(0.001, now + 0.05);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now + 0.05);
    osc.stop(now + 0.7);

    // HDD Quantum Fireball spin-up
    const hdd = ctx.createOscillator();
    const hddGain = ctx.createGain();
    hdd.type = 'triangle';
    hdd.frequency.setValueAtTime(90, now + 0.08);
    hdd.frequency.exponentialRampToValueAtTime(340, now + 1.1);
    hddGain.gain.setValueAtTime(0.001, now + 0.08);
    hddGain.gain.linearRampToValueAtTime(0.025, now + 0.35);
    hddGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
    hdd.connect(hddGain);
    hddGain.connect(out);
    hdd.start(now + 0.08);
    hdd.stop(now + 1.45);
  }

  public playPostBeep(): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.setValueAtTime(0.06, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playHddSeek(): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      this.triggerNoiseClick(this.ctx, out, now + i * 0.045, 0.018, 920 + i * 190, 0.07);
    }
  }

  public playCrtDegauss(): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this.triggerNoiseClick(ctx, out, now, 0.03, 900, 0.22);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(62, now);
    osc.frequency.linearRampToValueAtTime(58, now + 0.9);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(80, now + 0.9);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.0);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 1.05);
  }

  public playStartupChime(): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const notes: Array<{ freq: number; start: number; dur: number; vol: number }> = [
      { freq: 311.13, start: 0.0, dur: 1.5, vol: 0.07 },
      { freq: 466.16, start: 0.08, dur: 1.4, vol: 0.06 },
      { freq: 622.25, start: 0.18, dur: 1.3, vol: 0.055 },
      { freq: 587.33, start: 0.52, dur: 1.4, vol: 0.055 },
      { freq: 466.16, start: 0.62, dur: 1.4, vol: 0.055 },
      { freq: 349.23, start: 1.05, dur: 2.2, vol: 0.07 },
      { freq: 523.25, start: 1.12, dur: 2.1, vol: 0.06 },
      { freq: 622.25, start: 1.22, dur: 2.0, vol: 0.055 },
      { freq: 698.46, start: 1.36, dur: 1.9, vol: 0.05 },
      { freq: 932.33, start: 1.52, dur: 1.8, vol: 0.042 },
    ];
    this.playChordNotes(ctx, out, now, notes);
  }

  public playShutdownChime(): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Gentle descending 4-note farewell chord inspired by 95 shutdown chimes
    const notes: Array<{ freq: number; start: number; dur: number; vol: number }> = [
      { freq: 783.99, start: 0.0, dur: 0.7, vol: 0.06 },
      { freq: 659.25, start: 0.24, dur: 0.7, vol: 0.06 },
      { freq: 523.25, start: 0.48, dur: 0.9, vol: 0.065 },
      { freq: 392.0, start: 0.72, dur: 1.3, vol: 0.07 },
      { freq: 261.63, start: 0.76, dur: 1.4, vol: 0.065 },
    ];
    this.playChordNotes(ctx, out, now, notes);
  }

  private playChordNotes(
    ctx: AudioContext,
    out: AudioNode,
    now: number,
    notes: Array<{ freq: number; start: number; dur: number; vol: number }>
  ): void {
    for (const n of notes) {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(n.freq, now + n.start);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(n.freq * 1.004, now + n.start);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now + n.start);
      filter.frequency.exponentialRampToValueAtTime(650, now + n.start + n.dur);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.linearRampToValueAtTime(n.vol, now + n.start + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      osc1.start(now + n.start);
      osc2.start(now + n.start);
      osc1.stop(now + n.start + n.dur + 0.05);
      osc2.stop(now + n.start + n.dur + 0.05);
    }
  }

  public playSystemSound(type: 'ding' | 'error' | 'tada' | 'recycle' | 'chimes' | 'chord'): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (type === 'ding') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.48);
    } else if (type === 'error' || type === 'chord') {
      [220, 277.18, 329.63].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 950;
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.38);
      });
    } else if (type === 'chimes') {
      [783.99, 987.77, 1174.66, 1567.98].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        gain.gain.setValueAtTime(0.055, now + i * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.07 + 0.55);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.58);
      });
    } else if (type === 'tada') {
      const fanfare = [
        { freq: 523.25, t: 0, d: 0.14 },
        { freq: 659.25, t: 0.12, d: 0.14 },
        { freq: 783.99, t: 0.24, d: 0.14 },
        { freq: 1046.5, t: 0.38, d: 0.7 },
      ];
      for (const f of fanfare) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f.freq, now + f.t);
        gain.gain.setValueAtTime(0.08, now + f.t);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + f.t + f.d);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now + f.t);
        osc.stop(now + f.t + f.d + 0.03);
      }
    } else if (type === 'recycle') {
      this.triggerNoiseClick(ctx, out, now, 0.14, 1500, 0.11);
      this.triggerNoiseClick(ctx, out, now + 0.06, 0.1, 2300, 0.08);
    }
  }

  public playKeyClick(heavy = false): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (now - this.lastKeyTime < 0.015) return;
    this.lastKeyTime = now;

    const jitter = 0.92 + Math.random() * 0.16;
    this.triggerNoiseClick(ctx, out, now, 0.018, (heavy ? 1850 : 2600) * jitter, heavy ? 0.14 : 0.11);

    const thock = ctx.createOscillator();
    const thockGain = ctx.createGain();
    thock.type = 'triangle';
    thock.frequency.setValueAtTime((heavy ? 145 : 195) * jitter, now);
    thock.frequency.exponentialRampToValueAtTime(68, now + 0.035);
    thockGain.gain.setValueAtTime(heavy ? 0.1 : 0.065, now);
    thockGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    thock.connect(thockGain);
    thockGain.connect(out);
    thock.start(now);
    thock.stop(now + 0.045);
  }

  public playMouseClick(isDown: boolean): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freq = isDown ? 3400 : 2500;
    const vol = isDown ? 0.1 : 0.055;
    this.triggerNoiseClick(this.ctx, out, now, 0.012, freq, vol);
  }

  public playDtmfDigit(digit: string): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const map: Record<string, [number, number]> = {
      '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
      '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
      '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
      '*': [941, 1209], '0': [941, 1336], '#': [941, 1477],
    };
    const pair = map[digit];
    if (!pair) return;
    const now = this.ctx.currentTime;
    for (const f of pair) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.05, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      o.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.15);
    }
  }

  public playModemHandshake(): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Brief dial tone + 4 DTMF digits
    [350, 440].forEach((f) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.03, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      o.connect(g);
      g.connect(out);
      o.start(now);
      o.stop(now + 0.26);
    });

    const dtmf = [1209, 1336, 1477, 1336];
    dtmf.forEach((f, idx) => {
      const t = now + 0.28 + idx * 0.08;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + 0.065);
    });

    // 2. Carrier handshake warble + static hiss
    const warble = ctx.createOscillator();
    const wGain = ctx.createGain();
    warble.type = 'square';
    warble.frequency.setValueAtTime(2100, now + 0.65);
    warble.frequency.setValueAtTime(1650, now + 0.8);
    warble.frequency.setValueAtTime(2400, now + 0.95);
    warble.frequency.setValueAtTime(1350, now + 1.1);
    wGain.gain.setValueAtTime(0.025, now + 0.65);
    wGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
    warble.connect(wGain);
    wGain.connect(out);
    warble.start(now + 0.65);
    warble.stop(now + 1.38);

    this.triggerNoiseClick(ctx, out, now + 0.9, 0.45, 2200, 0.04);
  }

  public playFloppySeek(): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.065;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(110 + (i % 2) * 35, t);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;
      gain.gain.setValueAtTime(0.045, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.05);
    }
  }

  public playFloppyReadSequence(durationMs = 1350): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = Math.max(0.5, durationMs / 1000);

    this.triggerNoiseClick(ctx, out, now, 0.04, 850, 0.16);

    const motor = ctx.createOscillator();
    const motorGain = ctx.createGain();
    motor.type = 'triangle';
    motor.frequency.setValueAtTime(65, now + 0.05);
    motor.frequency.linearRampToValueAtTime(105, now + 0.3);
    motor.frequency.setValueAtTime(105, now + dur - 0.15);
    motor.frequency.linearRampToValueAtTime(55, now + dur);
    motorGain.gain.setValueAtTime(0.001, now + 0.05);
    motorGain.gain.linearRampToValueAtTime(0.032, now + 0.18);
    motorGain.gain.exponentialRampToValueAtTime(0.0005, now + dur);
    motor.connect(motorGain);
    motorGain.connect(out);
    motor.start(now + 0.05);
    motor.stop(now + dur + 0.05);

    const stepCount = Math.floor((dur - 0.2) / 0.085);
    for (let i = 0; i < stepCount; i++) {
      const t = now + 0.14 + i * 0.085 + (i % 3 === 0 ? 0.02 : 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(95 + ((i * 29) % 55), t);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 1.4;
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.052);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.058);
    }
  }

  public playModemChirp(): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [1200, 1800, 1450, 2100];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.055;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.028, t);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.055);
    });
  }

  public playMineBoom(): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.triggerNoiseClick(this.ctx, out, now, 0.35, 180, 0.22);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.35);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.36);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public startCdTrack(trackNum: number): void {
    this.stopCdTrack();
    const out = this.outNode();
    if (!out || !this.ctx) return;
    this.cdPlaying = true;
    this.cdTrack = trackNum;
    this.cdStep = 0;

    if (!this.cdGain) {
      this.cdGain = this.ctx.createGain();
      this.cdGain.gain.value = 0.045;
      this.cdGain.connect(out);
    }

    const scales: Record<number, number[]> = {
      1: [261.63, 329.63, 392.0, 493.88, 392.0, 329.63],
      2: [293.66, 349.23, 440.0, 523.25, 440.0, 349.23],
      3: [220.0, 261.63, 329.63, 440.0, 392.0, 329.63],
      4: [349.23, 440.0, 523.25, 659.25, 587.33, 440.0],
    };

    this.cdInterval = window.setInterval(() => {
      if (!this.cdPlaying || !this.ctx || !this.cdGain || this.muted) return;
      const notes = scales[((this.cdTrack - 1) % 4) + 1];
      const f = notes[this.cdStep % notes.length];
      this.cdStep++;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = this.cdTrack % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.6, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(g);
      g.connect(this.cdGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }, 360);
  }

  public stopCdTrack(): void {
    this.cdPlaying = false;
    if (this.cdInterval) {
      clearInterval(this.cdInterval);
      this.cdInterval = 0;
    }
  }

  public playSoundRecorderSample(durationSec = 2.4): void {
    const out = this.outNode();
    if (!out || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880, 659.25, 554.37];
    const step = durationSec / notes.length;
    notes.forEach((f, idx) => {
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.045, now + idx * step);
      g.gain.exponentialRampToValueAtTime(0.0005, now + (idx + 1) * step);
      o.connect(g);
      g.connect(out);
      o.start(now + idx * step);
      o.stop(now + (idx + 1) * step + 0.02);
    });
  }

  private triggerNoiseClick(
    ctx: AudioContext,
    out: AudioNode,
    startTime: number,
    duration: number,
    centerFreq: number,
    volume: number
  ): void {
    const len = Math.max(64, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-i / len) * 4.5);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centerFreq;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(startTime);
  }

  public dispose(): void {
    this.stopCdTrack();
    if (this.outdoorTimer) {
      clearInterval(this.outdoorTimer);
      this.outdoorTimer = 0;
    }
    try {
      this.humOsc?.stop();
      this.crtBuzzOsc?.stop();
      this.humNoise?.stop();
      this.outdoorNoise?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.masterGain = null;
    this.humGain = null;
    this.humOsc = null;
    this.crtBuzzOsc = null;
    this.humNoise = null;
    this.outdoorGain = null;
    this.outdoorNoise = null;
    this.cdGain = null;
  }
}

export const retroAudio = new RetroAudioEngine();
