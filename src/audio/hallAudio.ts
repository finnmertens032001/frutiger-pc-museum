import { imacAudio } from '../audio/imacAudio';
import { macAudio } from '../audio/macAudio';
import { retroAudio } from '../audio/retroAudio';
import { HALL_STATIONS, StationId, SurfaceType, TimeOfDayPreset } from '../hall/hallTypes';

/**
 * Spatial & ambient procedural Web Audio engine for The Retro Computer Hall.
 * Handles breezy Frutiger Aero wind/water/birds, floor/grass/water footsteps,
 * positional computer fan hums, lean-in/out swoosh, and DOS/XP tones.
 */
class HallAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private birdsTimer = 0;
  private noiseBuf: AudioBuffer | null = null;

  private started = false;
  private muted = false;
  private volume = 0.72;
  private timeOfDay: TimeOfDayPreset = 'noon';
  private activeLean: StationId | null = null;

  private fanGains = new Map<StationId, GainNode>();
  private listener = { x: 0, z: 12, yaw: 0 };
  private poweredOff = new Set<StationId>();
  private fanPanners = new Map<StationId, StereoPannerNode>();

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

      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.035 * w) / 1.035;
        ch[i] = last * 2.5;
      }
      this.noiseBuf = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (!this.started) {
      this.started = true;
      this.startAmbientLayers(ctx);
      this.startComputerHums(ctx);
    }
  }

  private startAmbientLayers(ctx: AudioContext): void {
    if (!this.masterGain || !this.noiseBuf) return;

    // Soft open-window grass breeze
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 420;
    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = 0.045;
    windSrc.connect(windFilter);
    windFilter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    windSrc.start();

    // Soft reflecting pool / aquarium water trickle
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = this.noiseBuf;
    waterSrc.loop = true;
    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 1150;
    waterFilter.Q.value = 1.6;
    this.waterGain = ctx.createGain();
    this.waterGain.gain.value = 0.018;
    waterSrc.connect(waterFilter);
    waterFilter.connect(this.waterGain);
    this.waterGain.connect(this.masterGain);
    waterSrc.start();

    // Gentle birds (day) or crickets (night)
    this.birdsTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || !this.masterGain || this.activeLean) return;
      if (this.ctx.state !== 'running') return;
      if (this.timeOfDay === 'night') {
        if (Math.random() > 0.45) this.playCricket();
      } else {
        if (Math.random() > 0.4) this.playBirdChirp();
      }
    }, 2600);
  }

  private startComputerHums(ctx: AudioContext): void {
    if (!this.masterGain || !this.noiseBuf) return;
    for (const st of HALL_STATIONS) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = st.id === 'mac_plus' ? 180 : st.id === 'imac_g4' ? 140 : 240;
      filter.Q.value = 0.9;
      const gain = ctx.createGain();
      gain.gain.value = 0.0;
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      src.connect(filter);
      filter.connect(gain);
      if (panner) {
        gain.connect(panner);
        panner.connect(this.masterGain);
        this.fanPanners.set(st.id, panner);
      } else {
        gain.connect(this.masterGain);
      }
      this.fanGains.set(st.id, gain);
      src.start();
    }
  }

  private playBirdChirp(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const base = 2400 + Math.random() * 1400;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.015, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  private playCricket(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 4100 + Math.random() * 300;
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) {
      g.gain.linearRampToValueAtTime(0.009, t + i * 0.055 + 0.02);
      g.gain.linearRampToValueAtTime(0.0005, t + i * 0.055 + 0.045);
    }
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public updateListenerSpatial(px: number, pz: number, yaw: number, activeLean: StationId | null): void {
    this.activeLean = activeLean;
    this.listener = { x: px, z: pz, yaw };
    if (!this.ctx) return;

    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    // Distance to East wall curved reef aquariums (7.25, -11.5) & (7.25, 11.5)
    if (this.waterGain) {
      const aqDist = Math.min(Math.hypot(px - 7.25, pz + 11.5), Math.hypot(px - 7.25, pz - 11.5));
      const aqAtten = Math.max(0.15, 1 - aqDist / 18);
      const targetWater = (activeLean ? 0.004 : 0.028) * aqAtten;
      this.waterGain.gain.setTargetAtTime(targetWater, this.ctx.currentTime, 0.12);
    }

    if (this.ambientGain) {
      this.ambientGain.gain.setTargetAtTime(activeLean ? 0.012 : 0.048, this.ctx.currentTime, 0.12);
    }

    for (const st of HALL_STATIONS) {
      const g = this.fanGains.get(st.id);
      if (!g) continue;
      const dx = st.position[0] - px;
      const dz = st.position[2] - pz;
      const dist = Math.hypot(dx, dz);
      const prox = Math.max(0, 1 - dist / 9.5);
      const focusBoost = activeLean === st.id ? 0.035 : activeLean ? 0.002 : 0.022 * prox * prox;
      g.gain.setTargetAtTime(this.poweredOff.has(st.id) ? 0 : focusBoost, this.ctx.currentTime, 0.1);

      const p = this.fanPanners.get(st.id);
      if (p && dist > 0.05) {
        const pan = Math.max(-0.9, Math.min(0.9, (dx * rightX + dz * rightZ) / dist));
        p.pan.setTargetAtTime(pan, this.ctx.currentTime, 0.08);
      }
    }
  }

  public syncActiveStationAudio(active: StationId | null): void {
    const pct = this.muted ? 0 : Math.round(this.volume * 100);
    // Isolate audio so non-active stations do not overlap during Lean-In
    macAudio.setMuted(this.muted || (active !== null && active !== 'mac_plus'));
    retroAudio.setMuted(this.muted || (active !== null && active !== 'win95'));
    imacAudio.setMuted(this.muted || (active !== null && active !== 'imac_g3' && active !== 'imac_g4'));

    macAudio.setVolume(pct);
    retroAudio.setVolume(pct);
    imacAudio.setVolume(pct);
  }

  public setMasterVolume(pct: number): void {
    this.volume = Math.max(0, Math.min(1, pct / 100));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
    this.syncActiveStationAudio(this.activeLean);
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
    this.syncActiveStationAudio(this.activeLean);
  }

  public setTimeOfDay(tod: TimeOfDayPreset): void {
    this.timeOfDay = tod;
  }

  public playFootstep(surface: SurfaceType): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuf) return;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = surface === 'grass' ? 'bandpass' : 'lowpass';
    filter.frequency.value = surface === 'grass' ? 1450 : 280 + Math.random() * 80;
    const g = ctx.createGain();
    g.gain.setValueAtTime(surface === 'grass' ? 0.045 : 0.065, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.09);
  }

  public playLeanSwoosh(inward: boolean): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(inward ? 280 : 440, t);
    osc.frequency.exponentialRampToValueAtTime(inward ? 480 : 240, t + 0.14);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  /** A machine that is switched off stops humming. */
  public setStationPowered(id: StationId, on: boolean): void {
    if (on) this.poweredOff.delete(id);
    else this.poweredOff.add(id);
  }

  /**
   * Plays a one-shot sound from a station's place in the hall: panned and faded by distance
   * while walking, full volume when leaned in to that station.
   */
  public playAt(
    id: StationId,
    build: (ctx: AudioContext, out: AudioNode, t: number, noise: AudioBuffer) => void
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const st = HALL_STATIONS.find((s) => s.id === id);
    if (!ctx || !this.masterGain || !this.noiseBuf || !st) return;
    const dx = st.position[0] - this.listener.x;
    const dz = st.position[2] - this.listener.z;
    const dist = Math.hypot(dx, dz);
    const prox = Math.max(0, 1 - dist / 9);
    const level = this.activeLean === id ? 1 : this.activeLean ? 0.06 : 0.5 * prox * prox;
    if (level < 0.004) return;
    const g = ctx.createGain();
    g.gain.value = level;
    if (ctx.createStereoPanner && this.activeLean !== id && dist > 0.05) {
      const p = ctx.createStereoPanner();
      const rightX = Math.cos(this.listener.yaw);
      const rightZ = -Math.sin(this.listener.yaw);
      p.pan.value = Math.max(-0.9, Math.min(0.9, (dx * rightX + dz * rightZ) / dist));
      g.connect(p);
      p.connect(this.masterGain);
    } else {
      g.connect(this.masterGain);
    }
    build(ctx, g, ctx.currentTime, this.noiseBuf);
  }

  public playDosBeep(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 880;
    g.gain.setValueAtTime(0.04, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  public playXpSound(kind: 'startup' | 'click' | 'error' | 'wmp_toggle'): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    if (kind === 'startup') {
      const notes = [392.0, 587.33, 493.88, 783.99];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = f;
        const start = t + i * 0.11;
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(0.055, start + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(start);
        osc.stop(start + 0.48);
      });
    } else if (kind === 'error') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 180;
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.2);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = kind === 'wmp_toggle' ? 660 : 1240;
      g.gain.setValueAtTime(0.025, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.05);
    }
  }

  public dispose(): void {
    if (this.birdsTimer) clearInterval(this.birdsTimer);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.started = false;
  }
}

export const hallAudio = new HallAudioEngine();
