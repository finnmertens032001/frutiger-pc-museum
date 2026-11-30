import { describe, expect, test } from 'vitest';
import type { Dialog } from './win31Dialog';
import { Win31Engine } from './win31Engine';
import type { Gfx } from './win31Gfx';
import { HelpViewer } from './win31Help';
import { MediaPlayer, SoundRecorder } from './win31MediaApps';
import { Notepad } from './win31Notepad';
import { Packager } from './win31Packager';
import { decodePif, defaultPif, encodePif, pifCommand } from './win31Pif';
import { openPifEditor } from './win31PifEdit';
import { Recorder } from './win31Recorder';
import { COMPONENTS, WinSetup } from './win31Setup';
import { Tutorial } from './win31Tutor';
import type { KeyLike } from './win31Types';
import type { Content, Desktop } from './win31Wm';
import { Write } from './win31Write';

const CLOCK = () => new Date(2026, 5, 14, 10, 2, 0).getTime();
const NULL_GFX: Gfx = { fill: () => {}, blit: () => {}, text: () => {}, icon: () => {}, clip: () => {}, unclip: () => {}, dotted: () => {}, outline: () => {}, checker: () => {}, line: () => {} };
const W = 'C:\\WINDOWS\\';

function run(e: Win31Engine, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) e.tick(0.05);
}
const key = (k: string, extra: Partial<KeyLike> = {}): KeyLike => ({ key: k, code: k, ...extra });
function typeKeys(e: Win31Engine, text: string): void {
  for (const ch of text) e.onKeyDown(key(ch === '\n' ? 'Enter' : ch));
}
function windows(): { e: Win31Engine; ui: Desktop } {
  const e = new Win31Engine(false, null, CLOCK);
  e.powerToggle();
  run(e, 14);
  typeKeys(e, 'WIN\n');
  run(e, 9);
  return { e, ui: e.desktop! };
}
function start<T extends Content>(e: Win31Engine, ui: Desktop, cmd: string): T {
  expect(ui.exec(cmd, { quiet: true })).toBe(true);
  ui.draw(NULL_GFX);
  run(e, 0.2);
  return ui.host.active!.content as T;
}
function dlg(ui: Desktop, title?: string): Dialog {
  const f = ui.host.active!;
  expect(f.dialog).toBe(true);
  if (title) expect(f.title).toBe(title);
  return f.content as Dialog;
}
const press = (d: Dialog, id: string) => d.spec.onCmd(id, d);

describe('Help', () => {
  test('opens the Help file named on the command line and follows jumps and Back', () => {
    const { e, ui } = windows();
    const h = start<HelpViewer>(e, ui, 'WINHELP.EXE WINFILE.HLP');
    expect(h.file).toBe('WINFILE.HLP');
    expect(h.topic).toBe('contents');
    const other = Object.keys(h.help!.topics).find((t) => t !== 'contents')!;
    h.show(other);
    expect(h.topic).toBe(other);
    h.back();
    expect(h.topic).toBe('contents');
  });

  test('/S opens the Search dialog', () => {
    const { e, ui } = windows();
    expect(ui.exec('WINHELP.EXE NOTEPAD.HLP /S', { quiet: true })).toBe(true);
    run(e, 0.2);
    expect(dlg(ui).frame.title).toBe('Search');
  });

  test('a Help file that is not on the disk cannot be opened', () => {
    const { e, ui } = windows();
    ui.deleteFile(`${W}CALC.HLP`);
    ui.exec('WINHELP.EXE CALC.HLP', { quiet: true });
    run(e, 0.2);
    expect(dlg(ui, 'Windows Help')).toBeTruthy();
  });

  test('a glossary word opens a definition popup', () => {
    const { e, ui } = windows();
    const h = start<HelpViewer>(e, ui, 'WINHELP.EXE');
    h.define('icon');
    expect(h.popup?.text.length).toBeGreaterThan(10);
  });
});

describe('the Tutorial', () => {
  test('the mouse lesson goes move, click, double-click, drag', () => {
    const { e, ui } = windows();
    const t = start<Tutorial>(e, ui, 'WINTUTOR.EXE');
    const r = t.frame.client();
    t.onKey(key('m'));
    expect(t.step).toBe('move');
    let c = t.target(r);
    ui.onMouseMove(c.x + 10, c.y + 10);
    expect(t.step).toBe('click');
    c = t.target(r);
    ui.onMouseMove(c.x + 5, c.y + 5);
    ui.onMouseDown(c.x + 5, c.y + 5, 0);
    ui.onMouseUp(c.x + 5, c.y + 5);
    expect(t.step).toBe('double');
    c = t.target(r);
    t.onMouse({ kind: 'dbl', x: c.x + 5, y: c.y + 5, btn: 0, r } as never);
    run(e, 1.5);
    expect(t.step).toBe('drag');
  });
});

describe('program information files', () => {
  test('a PIF round-trips and names the command it starts', () => {
    const p = { ...defaultPif(), program: 'C:\\DOS\\EDIT.COM', params: 'C:\\AUTOEXEC.BAT', memReq: 256 };
    expect(decodePif(encodePif(p), 'EDIT.PIF')).toEqual(p);
    expect(pifCommand(p)).toBe('C:\\DOS\\EDIT.COM C:\\AUTOEXEC.BAT');
    expect(pifCommand(decodePif('', 'DOSPRMPT.PIF')!)).toBeNull();
    expect(decodePif('hello', 'X.PIF')).toBeNull();
  });

  test('PIF Editor needs a program filename and saves a 545-byte file', () => {
    const { e, ui } = windows();
    const ed = openPifEditor(ui, '');
    run(e, 0.1);
    expect(ed.save(`${W}EDIT.PIF`)).toBe(false);
    expect(dlg(ui, 'PIF Editor')).toBeTruthy();
    ui.host.close(ui.host.active!);
    ed.dialog.ctl('program').value = 'c:\\dos\\edit.com';
    ed.dialog.ctl('memReq').value = '300';
    expect(ed.save(`${W}EDIT`)).toBe(true);
    expect(ed.path()).toBe(`${W}EDIT.PIF`);
    expect(ui.fs.dir('C:\\WINDOWS')!.files['EDIT.PIF'].size).toBe(545);
    const back = decodePif(ui.readFile(`${W}EDIT.PIF`)!, 'EDIT.PIF')!;
    expect(back.program).toBe('C:\\DOS\\EDIT.COM');
    expect(back.memReq).toBe(300);
  });

  test('running a PIF starts its MS-DOS program full screen', () => {
    const { e, ui } = windows();
    ui.writeFile(`${W}VER.PIF`, encodePif({ ...defaultPif(), program: 'C:\\DOS\\EDIT.COM' }), 545);
    expect(ui.exec('VER.PIF', { quiet: true })).toBe(true);
    run(e, 3);
    const box = (e as unknown as { box: { screen: { getText(): string } } | null }).box;
    expect(box?.screen.getText()).toContain('File  Edit  Search  Options  Help');
  });

  test('a damaged PIF is refused', () => {
    const { ui } = windows();
    ui.writeFile(`${W}BAD.PIF`, 'not a pif');
    expect(ui.exec('BAD.PIF', { quiet: true })).toBe(false);
  });
});

describe('Recorder', () => {
  test('records keystrokes typed into another program and plays them back with a shortcut key', () => {
    const { e, ui } = windows();
    const rec = start<Recorder>(e, ui, 'RECORDER.EXE');
    const pad = start<Notepad>(e, ui, 'NOTEPAD.EXE');
    rec.startRecording({ name: 'Sign', shortcut: 'Ctrl+F2', events: [], fast: true, loop: false, mouse: 'ignore' });
    ui.host.activate(pad.frame);
    typeKeys(e, 'Yours, F.');
    e.onKeyDown(key('Pause', { ctrlKey: true }));
    run(e, 0.1);
    press(dlg(ui, 'Recorder'), 'ok');
    expect(rec.macros).toHaveLength(1);
    expect(rec.macros[0].events).toHaveLength(9);
    expect(pad.edit.text).toBe('Yours, F.');

    ui.host.activate(pad.frame);
    typeKeys(e, '\n');
    e.onKeyDown(key('F2', { ctrlKey: true }));
    run(e, 1);
    expect(pad.edit.text).toBe('Yours, F.\nYours, F.');
    expect(rec.playing).toBeNull();
  });

  test('macros save to a .REC file and load again', () => {
    const { e, ui } = windows();
    const rec = start<Recorder>(e, ui, 'RECORDER.EXE');
    rec.macros.push({ name: 'Hi', shortcut: 'Ctrl+F3', events: [{ t: 0, k: 'key', key: 'h', code: 'KeyH', ctrl: false, alt: false, shift: false }], fast: true, loop: false, mouse: 'clicks' });
    rec.onMenu('saveas');
    run(e, 0.1);
    const d = dlg(ui, 'Save As');
    d.ctl('name').value = 'c:\\docs\\mine';
    press(d, 'ok');
    run(e, 0.1);
    expect(rec.path).toBe('C:\\DOCS\\MINE.REC');
    ui.host.close(rec.frame);
    const again = start<Recorder>(e, ui, 'RECORDER.EXE C:\\DOCS\\MINE.REC');
    expect(again.macros.map((m) => m.name)).toEqual(['Hi']);
  });

  test('closing Recorder stops its shortcut keys', () => {
    const { e, ui } = windows();
    const rec = start<Recorder>(e, ui, 'RECORDER.EXE');
    expect(ui.tap).not.toBeNull();
    ui.host.close(rec.frame);
    run(e, 0.1);
    expect(ui.tap).toBeNull();
  });
});

describe('Object Packager', () => {
  test('a packaged file pasted into Write opens when the icon is double-clicked', () => {
    const { e, ui } = windows();
    const p = start<Packager>(e, ui, 'PACKAGER.EXE');
    p.importFile('C:\\WINDOWS\\WIN.INI');
    expect(p.label).toBe('WIN.INI');
    expect(p.icon).toBe('notepad');
    p.copyPackage();
    expect(ui.clipPicture?.link).toBe('C:\\WINDOWS\\WIN.INI');
    const w = start<Write>(e, ui, 'WRITE.EXE');
    w.onMenu('paste');
    expect(w.doc.paras.some((x) => x.link === 'C:\\WINDOWS\\WIN.INI')).toBe(true);
    expect(ui.exec(w.doc.paras.find((x) => x.link)!.link!, { quiet: true })).toBe(true);
    run(e, 0.2);
    expect(ui.host.active!.title).toBe('Notepad - WIN.INI');
  });

  test('a command line can be packaged', () => {
    const { e, ui } = windows();
    const p = start<Packager>(e, ui, 'PACKAGER.EXE');
    expect(p.empty).toBe(true);
    p.setCommand('calc.exe');
    expect(p.empty).toBe(false);
    expect(p.label).toBe('calc.exe');
  });
});

describe('Windows Setup', () => {
  test('removing Games deletes the files, and Solitaire no longer starts', () => {
    const { e, ui } = windows();
    const s = start<WinSetup>(e, ui, 'SETUP.EXE');
    const games = COMPONENTS.find((c) => c.name === 'Games')!;
    expect(s.installed(games).files.sort()).toEqual(['SOL.EXE', 'SOL.HLP', 'WINMINE.EXE', 'WINMINE.HLP']);
    const free = ui.fs.free('C');
    s.remove(games);
    expect(s.installed(games).files).toEqual([]);
    expect(ui.fs.free('C')).toBeGreaterThan(free);
    expect(ui.exec('SOL.EXE', { quiet: true })).toBe(false);
  });

  test('installing a component asks for a disk the museum does not have', () => {
    const { e, ui } = windows();
    const s = start<WinSetup>(e, ui, 'SETUP.EXE');
    let done = false;
    s.askForDisk(4, () => (done = true));
    run(e, 0.1);
    const d = dlg(ui, 'Windows Setup');
    d.ctl('path').value = 'C:\\';
    press(d, 'ok');
    run(e, 0.1);
    expect(done).toBe(false);
    expect(dlg(ui, 'Windows Setup')).not.toBe(d);
  });

  test('Set Up Applications adds MS-DOS programs it finds to the Applications group', () => {
    const { e, ui } = windows();
    const s = start<WinSetup>(e, ui, 'SETUP.EXE');
    const found = s.findApps();
    expect(found.map((f) => f[1])).toContain('MS-DOS Editor');
    expect(s.addToGroup(found)).toBe(found.length);
    expect(s.addToGroup(found)).toBe(0);
    expect(ui.readFile(`${W}APPLICAT.GRP`)).toContain('MS-DOS Editor');
  });
});

describe('sound programs', () => {
  test('Media Player plays the MIDI song and stops at the end', () => {
    const { e, ui } = windows();
    const m = start<MediaPlayer>(e, ui, 'MPLAYER.EXE CANYON.MID');
    expect(m.player).not.toBeNull();
    m.press('play');
    run(e, 0.5);
    expect(m.player!.playing).toBe(true);
    run(e, m.player!.wave.length + 1);
    expect(m.player!.playing).toBe(false);
  });

  test('Sound Recorder opens a Windows sound and a document opens through its association', () => {
    const { e, ui } = windows();
    const s = start<SoundRecorder>(e, ui, 'SOUNDREC.EXE TADA.WAV');
    expect(s.wave.notes.length).toBeGreaterThan(0);
    ui.host.close(s.frame);
    expect(ui.exec('C:\\WINDOWS\\CHIMES.WAV', { quiet: true })).toBe(true);
    run(e, 0.2);
    expect(ui.host.active!.title).toContain('CHIMES.WAV');
  });
});
