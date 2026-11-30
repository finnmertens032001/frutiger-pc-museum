/** Media Player (MPLAYER.EXE) and Sound Recorder (SOUNDREC.EXE). */
import { aboutBox, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf, parentOf } from './win31Fs';
import { bevel, C, drawButton, Gfx, inRect, Rect, rectOutline, theme, tw } from './win31Gfx';
import { addEcho, changeSpeed, changeVolume, combine, cut, decodeWave, encodeWave, isMidi, level, Player, reverse, Wave, waveBytes } from './win31Media';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv, WINDIR } from './win31Wm';

const WAV: Array<[string, string]> = [['Sound (*.WAV)', '*.WAV']];
const MID: Array<[string, string]> = [['MIDI Sequencer (*.MID;*.RMI)', '*.MID;*.RMI']];
const ALL: Array<[string, string]> = [...WAV, ...MID, ['All Files (*.*)', '*.*']];

type Glyph = 'play' | 'pause' | 'stop' | 'eject' | 'rew' | 'ff' | 'rec';

function glyph(g: Gfx, r: Rect, k: Glyph, dim: boolean, down: boolean): void {
  drawButton(g, r, '', { pressed: down });
  const c = dim ? theme.shadow : C.black;
  const cx = r.x + Math.floor(r.w / 2) + (down ? 1 : 0);
  const cy = r.y + Math.floor(r.h / 2) + (down ? 1 : 0);
  const tri = (x: number, dir: number) => {
    for (let i = 0; i < 6; i++) g.fill(x + (dir > 0 ? i : -i), cy - 5 + i, 1, 11 - i * 2, c);
  };
  if (k === 'play') tri(cx - 3, 1);
  else if (k === 'pause') {
    g.fill(cx - 5, cy - 5, 3, 11, c);
    g.fill(cx + 2, cy - 5, 3, 11, c);
  } else if (k === 'stop') g.fill(cx - 5, cy - 5, 10, 10, c);
  else if (k === 'eject') {
    for (let i = 0; i < 5; i++) g.fill(cx - i, cy - 5 + i, i * 2 + 1, 1, c);
    g.fill(cx - 5, cy + 2, 11, 3, c);
  } else if (k === 'rew') {
    tri(cx - 1, -1);
    tri(cx + 6, -1);
  } else if (k === 'ff') {
    tri(cx - 6, 1);
    tri(cx + 1, 1);
  } else {
    for (let y = -4; y <= 4; y++) {
      const w = Math.round(Math.sqrt(20 - y * y));
      g.fill(cx - w, cy + y, w * 2 + 1, 1, dim ? theme.shadow : C.red);
    }
  }
}

function loadWave(ui: Desktop, app: string, path: string): Wave | null {
  const raw = ui.readFile(path);
  const w = raw === null ? null : decodeWave(raw, leafOf(path));
  if (!w) msgBox(ui, app, raw === null ? `Cannot find the ${leafOf(path)} file.` : `${leafOf(path)} is not a valid sound or MIDI file, or its format is not supported.`, 'excl', ['OK']);
  return w;
}

// ---------------------------------------------------------------- Media Player

export class MediaPlayer implements Content {
  public frame: Frame;
  public path = '';
  public player: Player | null = null;
  public scaleTracks = false;
  private pressed = '';

  constructor(
    private ui: Desktop,
    args: string
  ) {
    this.frame = new Frame(this, { icon: 'mplayer', x: 130, y: 120, w: 380, h: 126, resizable: false, canMax: false });
    this.retitle();
    if (args.trim()) this.open(ui.fullPath(args.trim()));
  }

  private retitle(): void {
    const state = !this.player ? '' : this.player.playing ? ' (playing)' : this.player.pos > 0 && this.player.pos < this.player.wave.length ? ' (paused)' : ' (stopped)';
    this.frame.title = this.path ? `Media Player - ${leafOf(this.path)}${state}` : 'Media Player';
  }

  public open(path: string): void {
    const w = loadWave(this.ui, 'Media Player', path);
    if (!w) return;
    this.path = path;
    this.player = new Player(w, (arg) => this.ui.sys.sound('note', arg));
    this.retitle();
    this.ui.invalidate();
  }

  public menus(): Menu[] {
    return [
      { label: '&File', items: [{ label: '&Open...', id: 'open' }, { sep: true }, { label: 'E&xit', id: 'exit' }] },
      { label: '&Device', items: [{ label: '&Sound...', id: 'sound', checked: !!this.path && !isMidi(this.path) }, { label: '&MIDI Sequencer...', id: 'midi', checked: isMidi(this.path) }] },
      { label: '&Scale', items: [{ label: '&Time', id: 'time', checked: !this.scaleTracks }, { label: 'T&racks', id: 'tracks', checked: this.scaleTracks }] },
      { label: '&Help', items: [{ label: '&About Media Player...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    const dir = this.path ? parentOf(this.path) : WINDIR;
    if (id === 'open') fileDialog(this.ui, { title: 'Open', filters: ALL, dir, onOk: (p) => this.open(p) });
    else if (id === 'sound') fileDialog(this.ui, { title: 'Open', filters: WAV, dir, onOk: (p) => this.open(p) });
    else if (id === 'midi') fileDialog(this.ui, { title: 'Open', filters: MID, dir, onOk: (p) => this.open(p) });
    else if (id === 'time') this.scaleTracks = false;
    else if (id === 'tracks') this.scaleTracks = true;
    else if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'about') aboutBox(this.ui, 'Media Player', 'mplayer');
    this.ui.invalidate();
  }

  public press(id: Glyph): void {
    const p = this.player;
    if (!p) return;
    if (id === 'play') {
      if (p.pos >= p.wave.length) p.pos = 0;
      p.playing = true;
    } else if (id === 'pause') p.playing = false;
    else if (id === 'stop') {
      p.playing = false;
      p.pos = 0;
    }
    this.retitle();
    this.ui.invalidate();
  }

  public tick(dt: number): void {
    if (this.player?.tick(dt)) {
      this.retitle();
      this.ui.invalidate();
    }
  }

  private btn(r: Rect, i: number): Rect {
    return { x: r.x + 10 + i * 40, y: r.y + r.h - 34, w: 36, h: 26 };
  }

  private track(r: Rect): Rect {
    return { x: r.x + 16, y: r.y + 12, w: r.w - 32, h: 14 };
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.face);
    const t = this.track(r);
    const p = this.player;
    g.fill(t.x, t.y + 5, t.w, 4, C.white);
    bevel(g, t.x - 1, t.y + 4, t.w + 2, 6, false);
    const len = p?.wave.length ?? 0;
    const marks = len > 0 ? Math.min(10, Math.max(1, this.scaleTracks ? 1 : Math.ceil(len / (len > 12 ? 5 : 1)))) : 0;
    for (let i = 0; i <= marks; i++) {
      const x = t.x + Math.round((t.w * i) / Math.max(1, marks));
      g.fill(x, t.y + 16, 1, 5, C.black);
      const label = this.scaleTracks ? String(i + 1) : ((len * i) / marks).toFixed(len > 12 ? 0 : 1);
      if (!this.scaleTracks || i === 0) g.text(x - Math.floor(tw(label, 'sans') / 2), t.y + 22, label, C.black, 'sans');
    }
    if (!this.scaleTracks && len > 0) g.text(t.x + t.w - 22, t.y + 34, 'sec', C.black, 'sans');
    const tx = t.x + (len > 0 ? Math.round((t.w * (p?.pos ?? 0)) / len) : 0);
    g.fill(tx - 5, t.y - 2, 11, 18, C.black);
    g.fill(tx - 4, t.y - 1, 9, 16, theme.face);
    bevel(g, tx - 4, t.y - 1, 9, 16, true);
    (['play', 'pause', 'stop', 'eject'] as Glyph[]).forEach((k, i) => {
      const dim = !p || k === 'eject' || (k === 'play' && p.playing) || (k === 'pause' && !p.playing);
      glyph(g, this.btn(r, i), k, dim, this.pressed === k);
    });
  }

  public onMouse(ev: MouseEv): void {
    const r = ev.r;
    this.ui.invalidate();
    const p = this.player;
    const t = this.track(r);
    const seek = () => {
      if (p) p.pos = Math.max(0, Math.min(p.wave.length, ((ev.x - t.x) / t.w) * p.wave.length));
    };
    if (ev.kind === 'move') {
      if (this.pressed === 'seek') seek();
      return;
    }
    if (ev.kind === 'up') {
      const id = this.pressed;
      this.pressed = '';
      const i = ['play', 'pause', 'stop', 'eject'].indexOf(id);
      if (i >= 0 && i < 3 && inRect(this.btn(r, i), ev.x, ev.y)) this.press(id as Glyph);
      this.retitle();
      return;
    }
    const i = [0, 1, 2].find((k) => inRect(this.btn(r, k), ev.x, ev.y));
    if (i !== undefined && p) this.pressed = ['play', 'pause', 'stop'][i];
    else if (p && ev.y >= t.y - 4 && ev.y < t.y + 20 && ev.x >= t.x - 6 && ev.x < t.x + t.w + 6) {
      this.pressed = 'seek';
      seek();
    }
  }

  public onKey(e: KeyLike): boolean {
    const p = this.player;
    if (!p) return false;
    if (e.key === ' ' || e.key === 'Enter') this.press(p.playing ? 'pause' : 'play');
    else if (e.key === 'ArrowLeft') p.pos = Math.max(0, p.pos - p.wave.length / 20);
    else if (e.key === 'ArrowRight') p.pos = Math.min(p.wave.length, p.pos + p.wave.length / 20);
    else if (e.key === 'Home') p.pos = 0;
    else return false;
    this.ui.invalidate();
    return true;
  }
}

// ---------------------------------------------------------------- Sound Recorder

const MAX_RECORD = 60;

export class SoundRecorder implements Content {
  public frame: Frame;
  public path = '';
  public wave: Wave = { notes: [], length: 0 };
  public player: Player;
  public recording = false;
  public modified = false;
  private pressed = '';
  private undoWave: Wave | null = null;

  constructor(
    private ui: Desktop,
    args: string
  ) {
    this.frame = new Frame(this, { icon: 'soundrec', x: 150, y: 140, w: 330, h: 190, resizable: false, canMax: false });
    this.player = new Player(this.wave, (arg) => this.ui.sys.sound('note', arg));
    this.retitle();
    if (args.trim()) this.open(ui.fullPath(args.trim()));
  }

  private retitle(): void {
    this.frame.title = `Sound Recorder - ${this.path ? leafOf(this.path) : '(Untitled)'}`;
  }

  private setWave(w: Wave, keepPos = false): void {
    const pos = keepPos ? Math.min(w.length, this.player.pos) : 0;
    this.wave = w;
    this.player = new Player(w, (arg) => this.ui.sys.sound('note', arg));
    this.player.pos = pos;
    this.ui.invalidate();
  }

  private change(w: Wave, keepPos = true): void {
    this.undoWave = this.wave;
    this.setWave(w, keepPos);
    this.modified = true;
  }

  public open(path: string): void {
    if (isMidi(path)) {
      msgBox(this.ui, 'Sound Recorder', `${leafOf(path)} is not a sound file. Use Media Player for MIDI files.`, 'excl', ['OK']);
      return;
    }
    const w = loadWave(this.ui, 'Sound Recorder', path);
    if (!w) return;
    this.setWave(w);
    this.path = path;
    this.modified = false;
    this.undoWave = null;
    this.retitle();
  }

  private save(path: string, then?: () => void): void {
    const full = /\.[A-Z0-9]*$/i.test(leafOf(path)) ? path : `${path}.WAV`;
    const size = waveBytes(this.wave);
    if (size > this.ui.fs.free(full[0]) + (this.ui.fs.file(full)?.size ?? 0)) {
      msgBox(this.ui, 'Sound Recorder', 'There is not enough disk space to save this file.', 'stop', ['OK']);
      return;
    }
    if (!this.ui.writeFile(full, encodeWave(this.wave), size)) {
      msgBox(this.ui, 'Sound Recorder', `Cannot create the ${full} file.`, 'stop', ['OK']);
      return;
    }
    this.ui.sys.sound(full[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
    this.path = full;
    this.modified = false;
    this.retitle();
    then?.();
  }

  private saveAs(then?: () => void): void {
    fileDialog(this.ui, { title: 'Save As', save: true, filters: WAV, dir: this.path ? parentOf(this.path) : WINDIR, name: this.path ? leafOf(this.path).toLowerCase() : '*.wav', onOk: (p) => this.save(p, then) });
  }

  private confirmLose(then: () => void): void {
    if (!this.modified) {
      then();
      return;
    }
    msgBox(this.ui, 'Sound Recorder', `${this.path ? leafOf(this.path) : '(Untitled)'} has been changed. Do you want to save these changes?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
      if (b === 'No') then();
      else if (b === 'Yes') {
        if (this.path) this.save(this.path, then);
        else this.saveAs(then);
      }
    });
  }

  public onClose(): boolean {
    if (!this.modified) return true;
    this.confirmLose(() => {
      this.modified = false;
      this.ui.host.close(this.frame);
    });
    return false;
  }

  public menus(): Menu[] {
    const has = this.wave.length > 0;
    return [
      {
        label: '&File',
        items: [
          { label: '&New', id: 'new' },
          { label: '&Open...', id: 'open' },
          { label: '&Save', id: 'save' },
          { label: 'Save &As...', id: 'saveas' },
          { label: '&Revert...', id: 'revert', grayed: !this.undoWave },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      {
        label: '&Edit',
        items: [
          { label: '&Insert File...', id: 'insert' },
          { label: '&Mix with File...', id: 'mix' },
          { sep: true },
          { label: 'Delete &Before Current Position', id: 'delbefore', grayed: !has || this.player.pos <= 0 },
          { label: 'Delete &After Current Position', id: 'delafter', grayed: !has || this.player.pos >= this.wave.length },
        ],
      },
      {
        label: 'Effect&s',
        items: [
          { label: '&Increase Volume (by 25%)', id: 'louder', grayed: !has },
          { label: '&Decrease Volume', id: 'quieter', grayed: !has },
          { sep: true },
          { label: 'I&ncrease Speed (by 100%)', id: 'faster', grayed: !has },
          { label: 'D&ecrease Speed', id: 'slower', grayed: !has },
          { sep: true },
          { label: '&Add Echo', id: 'echo', grayed: !has },
          { label: '&Reverse', id: 'reverse', grayed: !has },
        ],
      },
      { label: '&Help', items: [{ label: '&About Sound Recorder...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    const w = this.wave;
    const pos = this.player.pos;
    const pick = (title: string, mix: boolean) =>
      fileDialog(this.ui, {
        title,
        filters: WAV,
        dir: this.path ? parentOf(this.path) : WINDIR,
        onOk: (p) => {
          const other = loadWave(this.ui, 'Sound Recorder', p);
          if (other) this.change(combine(this.wave, other, this.player.pos, mix));
        },
      });
    switch (id) {
      case 'new':
        this.confirmLose(() => {
          this.setWave({ notes: [], length: 0 });
          this.path = '';
          this.modified = false;
          this.undoWave = null;
          this.retitle();
        });
        break;
      case 'open':
        this.confirmLose(() => fileDialog(this.ui, { title: 'Open', filters: WAV, dir: this.path ? parentOf(this.path) : WINDIR, onOk: (p) => this.open(p) }));
        break;
      case 'save':
        if (this.path) this.save(this.path);
        else this.saveAs();
        break;
      case 'saveas':
        this.saveAs();
        break;
      case 'revert':
        if (this.undoWave) {
          this.setWave(this.undoWave);
          this.undoWave = null;
        }
        break;
      case 'exit':
        this.ui.host.close(this.frame);
        break;
      case 'insert':
        pick('Insert File', false);
        break;
      case 'mix':
        pick('Mix With File', true);
        break;
      case 'delbefore':
        this.change(cut(w, pos, w.length), false);
        break;
      case 'delafter':
        this.change(cut(w, 0, pos));
        break;
      case 'louder':
        this.change(changeVolume(w, 1.25));
        break;
      case 'quieter':
        this.change(changeVolume(w, 0.8));
        break;
      case 'faster':
        this.change(changeSpeed(w, 2), false);
        break;
      case 'slower':
        this.change(changeSpeed(w, 0.5), false);
        break;
      case 'echo':
        this.change(addEcho(w));
        break;
      case 'reverse':
        this.change(reverse(w), false);
        break;
      case 'about':
        aboutBox(this.ui, 'Sound Recorder', 'soundrec');
        break;
    }
    this.ui.invalidate();
  }

  public press(id: Glyph): void {
    const p = this.player;
    if (id === 'rec') {
      // nothing is plugged into the microphone socket, so what is recorded is silence
      p.playing = false;
      this.recording = true;
      this.undoWave = this.wave;
      this.modified = true;
    } else if (id === 'stop') {
      p.playing = false;
      this.recording = false;
    } else if (id === 'play') {
      this.recording = false;
      if (p.pos >= this.wave.length) p.pos = 0;
      p.playing = this.wave.length > 0;
    } else if (id === 'rew') p.pos = 0;
    else if (id === 'ff') p.pos = this.wave.length;
    this.ui.invalidate();
  }

  public tick(dt: number): void {
    if (this.recording) {
      const w = this.wave;
      const at = this.player.pos;
      const len = Math.min(MAX_RECORD, Math.max(w.length, at + dt));
      this.wave = { notes: w.notes.filter((x) => x.t < at || x.t >= at + dt), length: len };
      this.player.wave = this.wave;
      this.player.pos = Math.min(MAX_RECORD, at + dt);
      if (this.player.pos >= MAX_RECORD) this.recording = false;
      this.ui.invalidate();
    } else if (this.player.tick(dt)) this.ui.invalidate();
  }

  private btn(r: Rect, i: number): Rect {
    return { x: r.x + 44 + i * 48, y: r.y + r.h - 36, w: 44, h: 28 };
  }

  private box(r: Rect): Rect {
    return { x: r.x + 96, y: r.y + 26, w: r.w - 192, h: 56 };
  }

  private slider(r: Rect): Rect {
    return { x: r.x + 16, y: r.y + 92, w: r.w - 32, h: 14 };
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.face);
    const p = this.player;
    const status = this.recording ? 'Recording.  Maximum length 60 seconds.' : p.playing ? 'Playing' : 'Stopped';
    g.text(r.x + Math.floor((r.w - tw(status, 'sans')) / 2), r.y + 6, status, C.black, 'sans');
    const b = this.box(r);
    g.fill(b.x, b.y, b.w, b.h, C.black);
    bevel(g, b.x - 1, b.y - 1, b.w + 2, b.h + 2, false);
    const mid = b.y + Math.floor(b.h / 2);
    // a tenth of a second of sound around the current position
    for (let i = 0; i < b.w; i++) {
      const t = p.pos + ((i - b.w / 2) / b.w) * 0.25;
      const a = t < 0 || t > this.wave.length ? 0 : level(this.wave, t);
      const h = Math.round(a * (b.h / 2 - 3) * Math.abs(Math.sin(i * 1.7 + t * 40)));
      g.fill(b.x + i, mid - h, 1, h * 2 + 1, C.lime);
    }
    g.text(r.x + 14, b.y + 8, 'Position:', C.black, 'sans');
    g.text(r.x + 14, b.y + 24, `${p.pos.toFixed(2)} sec.`, C.black, 'sans');
    g.text(b.x + b.w + 12, b.y + 8, 'Length:', C.black, 'sans');
    g.text(b.x + b.w + 12, b.y + 24, `${this.wave.length.toFixed(2)} sec.`, C.black, 'sans');
    const s = this.slider(r);
    g.checker(s.x, s.y, s.w, s.h, theme.face, C.white);
    rectOutline(g, s.x - 1, s.y - 1, s.w + 2, s.h + 2, C.black);
    const tx = s.x + (this.wave.length > 0 ? Math.round(((s.w - 14) * p.pos) / this.wave.length) : 0);
    g.fill(tx, s.y, 14, s.h, theme.face);
    bevel(g, tx, s.y, 14, s.h, true);
    rectOutline(g, tx - 1, s.y - 1, 16, s.h + 2, C.black);
    (['rew', 'ff', 'play', 'stop', 'rec'] as Glyph[]).forEach((k, i) => {
      const dim = (k !== 'rec' && this.wave.length === 0) || (k === 'stop' && !p.playing && !this.recording);
      glyph(g, this.btn(r, i), k, dim, this.pressed === k);
    });
  }

  public onMouse(ev: MouseEv): void {
    const r = ev.r;
    this.ui.invalidate();
    const s = this.slider(r);
    const seek = () => {
      this.player.pos = Math.max(0, Math.min(this.wave.length, ((ev.x - s.x - 7) / (s.w - 14)) * this.wave.length));
    };
    if (ev.kind === 'move') {
      if (this.pressed === 'seek') seek();
      return;
    }
    const keys: Glyph[] = ['rew', 'ff', 'play', 'stop', 'rec'];
    if (ev.kind === 'up') {
      const id = this.pressed;
      this.pressed = '';
      const i = keys.indexOf(id as Glyph);
      if (i >= 0 && inRect(this.btn(r, i), ev.x, ev.y)) this.press(keys[i]);
      return;
    }
    const i = keys.findIndex((_, k) => inRect(this.btn(r, k), ev.x, ev.y));
    if (i >= 0) this.pressed = keys[i];
    else if (inRect({ x: s.x - 2, y: s.y - 2, w: s.w + 4, h: s.h + 4 }, ev.x, ev.y) && this.wave.length > 0 && !this.recording) {
      this.pressed = 'seek';
      seek();
    }
  }

  public onKey(e: KeyLike): boolean {
    if (e.key === ' ' || e.key === 'Enter') this.press(this.player.playing || this.recording ? 'stop' : 'play');
    else if (e.key === 'Home') this.press('rew');
    else if (e.key === 'End') this.press('ff');
    else return false;
    return true;
  }
}
