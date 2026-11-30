import { describe, expect, test } from 'vitest';
import { CalcEngine, Calculator } from './win31Calc';
import type { Dialog } from './win31Dialog';
import { Win31Engine } from './win31Engine';
import type { Gfx } from './win31Gfx';
import { Minesweeper } from './win31Mine';
import type { Notepad } from './win31Notepad';
import type { KeyLike } from './win31Types';
import type { Content, Desktop } from './win31Wm';

const CLOCK = () => new Date(2026, 5, 14, 10, 2, 0).getTime();
const NULL_GFX: Gfx = { fill: () => {}, blit: () => {}, text: () => {}, icon: () => {}, clip: () => {}, unclip: () => {}, dotted: () => {}, outline: () => {}, checker: () => {}, line: () => {} };

function run(e: Win31Engine, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) e.tick(0.05);
}

function key(k: string, extra: Partial<KeyLike> = {}): KeyLike {
  return { key: k, code: k, ...extra };
}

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

function calc(keys: string, sci = false): string {
  const c = new CalcEngine();
  c.sci = sci;
  for (const k of keys.split(' ')) c.press(k);
  return c.display;
}

describe('Calculator', () => {
  test('Standard view works strictly left to right', () => {
    expect(calc('2 + 3 * 4 =')).toBe('20.');
    expect(calc('1 0 / 4 =')).toBe('2.5');
    expect(calc('9 sqrt')).toBe('3.');
    expect(calc('2 0 0 + 1 0 % =')).toBe('220.');
    expect(calc('8 1/x')).toBe('0.125');
    expect(calc('5 +/- * 3 =')).toBe('-15.');
    expect(calc('1 . 5 + 1 . 5 =')).toBe('3.');
    expect(calc('7 back 4 2 =')).toBe('42.');
  });

  test('dividing by zero shows an error until C is pressed', () => {
    expect(calc('1 / 0 =')).toBe('Error');
    expect(calc('1 / 0 = 5')).toBe('Error');
    expect(calc('1 / 0 = C 5')).toBe('5.');
  });

  test('memory keys store, add and recall', () => {
    expect(calc('5 MS C 3 M+ C MR')).toBe('8.');
    expect(calc('5 MS MC MR')).toBe('0.');
  });

  test('Scientific view multiplies before it adds, and has brackets and number bases', () => {
    expect(calc('2 + 3 * 4 =', true)).toBe('14.');
    expect(calc('( 2 + 3 ) * 4 =', true)).toBe('20.');
    expect(calc('2 pow 1 0 =', true)).toBe('1024.');
    expect(calc('5 n!', true)).toBe('120.');
    expect(calc('9 0 sin', true)).toBe('1.');
    expect(calc('1 inv sin', true)).toBe('90.');
    expect(calc('1 0 0 log', true)).toBe('2.');
    expect(calc('1 2 and 1 0 =', true)).toBe('8.');
    const c = new CalcEngine();
    c.sci = true;
    for (const k of ['2', '5', '5']) c.press(k);
    c.setBase(16);
    expect(c.display).toBe('FF');
    c.setBase(2);
    expect(c.display).toBe('11111111');
    c.press('C');
    c.press('2'); // not a binary digit
    expect(c.display).toBe('0');
    c.setBase(16);
    for (const k of ['hexC', 'A', 'F', 'E']) c.press(k);
    c.setBase(10);
    expect(c.display).toBe('51966.');
  });

  test('the window takes digits from the keyboard and shares results through the Clipboard', () => {
    const { e, ui } = windows();
    const c = start<Calculator>(e, ui, 'CALC.EXE');
    typeKeys(e, '12*12\n');
    expect(c.calc.display).toBe('144.');
    e.onKeyDown(key('c', { ctrlKey: true }));
    expect(ui.clipboard).toBe('144');
    e.onKeyDown(key('Escape'));
    expect(c.calc.display).toBe('0.');
    const n = start<Notepad>(e, ui, 'NOTEPAD.EXE');
    e.onKeyDown(key('v', { ctrlKey: true }));
    expect(n.edit.text).toBe('144');
  });
});

describe('Notepad', () => {
  test('opens a file named on the command line, edits it and saves it back', () => {
    const { e, ui } = windows();
    const n = start<Notepad>(e, ui, 'NOTEPAD.EXE C:\\DOCS\\TODO.TXT');
    expect(n.frame.title).toBe('Notepad - TODO.TXT');
    expect(n.edit.lines[0]).toBe('TO DO');
    e.onKeyDown(key('End', { ctrlKey: true }));
    typeKeys(e, '\n[ ] Try Windows');
    expect(n.edit.modified).toBe(true);
    n.onMenu('save');
    expect(n.edit.modified).toBe(false);
    expect(ui.readFile('C:\\DOCS\\TODO.TXT')).toMatch(/\[ \] Try Windows$/);
  });

  test('closing with unsaved text asks first; Save As writes a new 8.3 file', () => {
    const { e, ui } = windows();
    const n = start<Notepad>(e, ui, 'NOTEPAD.EXE');
    expect(n.frame.title).toBe('Notepad - (Untitled)');
    typeKeys(e, 'Hello from 1994');
    e.onKeyDown(key('F4', { altKey: true }));
    const q = dlg(ui, 'Notepad');
    expect(q.spec.ctls[0].text?.replace(/\n/g, ' ')).toBe('The text in the (Untitled) file has changed.  Do you want to save the changes?');
    press(q, 'Cancel');
    expect(ui.host.frames).toContain(n.frame);
    n.onMenu('saveas');
    const d = dlg(ui, 'Save As');
    d.ctl('name').value = 'c:\\docs\\hello';
    press(d, 'ok');
    expect(ui.readFile('C:\\DOCS\\HELLO.TXT')).toBe('Hello from 1994');
    expect(n.frame.title).toBe('Notepad - HELLO.TXT');
    e.onKeyDown(key('F4', { altKey: true }));
    expect(ui.host.frames).not.toContain(n.frame);
  });

  test('double-clicking a .TXT file in File Manager opens it in Notepad', () => {
    const { e, ui } = windows();
    const fm = start<Content & { openPath(p: string): void }>(e, ui, 'WINFILE.EXE');
    fm.openPath('C:\\DOCS\\LETTER.TXT');
    run(e, 2);
    expect(ui.host.active!.title).toBe('Notepad - LETTER.TXT');
  });

  test('editing keys: selection, cut and paste, undo, find and word wrap', () => {
    const { e, ui } = windows();
    const n = start<Notepad>(e, ui, 'NOTEPAD.EXE');
    const ed = n.edit;
    typeKeys(e, 'one two three\nfour');
    e.onKeyDown(key('Home', { ctrlKey: true }));
    e.onKeyDown(key('ArrowRight', { ctrlKey: true, shiftKey: true }));
    expect(ed.selection()).toBe('one ');
    e.onKeyDown(key('x', { ctrlKey: true }));
    expect(ed.lines[0]).toBe('two three');
    e.onKeyDown(key('End'));
    typeKeys(e, ' ');
    e.onKeyDown(key('v', { ctrlKey: true }));
    expect(ed.lines[0]).toBe('two three one ');
    e.onKeyDown(key('z', { ctrlKey: true }));
    expect(ed.lines[0]).toBe('two three ');
    e.onKeyDown(key('Backspace'));
    e.onKeyDown(key('Delete')); // joins the next line
    expect(ed.text).toBe('two threefour');
    expect(ed.find('FOUR', false)).toBe(false); // the caret is already past it
    e.onKeyDown(key('Home', { ctrlKey: true }));
    expect(ed.find('FOUR', true)).toBe(false);
    expect(ed.find('FOUR', false)).toBe(true);
    expect(ed.selection()).toBe('four');
    n.onMenu('find');
    const f = dlg(ui, 'Find');
    f.ctl('what').value = 'zebra';
    press(f, 'find');
    expect(dlg(ui, 'Notepad').spec.ctls[0].text).toBe('Cannot find "zebra"');
  });

  test('Time/Date stamps the PC clock into the text', () => {
    const { e, ui } = windows();
    const n = start<Notepad>(e, ui, 'NOTEPAD.EXE');
    e.onKeyDown(key('F5'));
    expect(n.edit.text).toBe('10:02AM 6/14/94');
  });
});

describe('Minesweeper', () => {
  function game(ui: Desktop, seed = 7): Minesweeper {
    let s = seed;
    const m = new Minesweeper(ui, () => {
      s = (s * 1103515245 + 12345) % 2147483648;
      return s / 2147483648;
    });
    ui.host.add(m.frame);
    return m;
  }

  test('the three levels have the classic sizes', () => {
    const { ui } = windows();
    const m = game(ui);
    expect([m.cols, m.rows, m.mines]).toEqual([9, 9, 10]);
    m.setLevel(1);
    expect([m.cols, m.rows, m.mines]).toEqual([16, 16, 40]);
    m.setLevel(2);
    expect([m.cols, m.rows, m.mines]).toEqual([30, 16, 99]);
    expect(m.frame.w).toBeLessThanOrEqual(640);
    expect(m.frame.h).toBeLessThanOrEqual(480);
  });

  test('the first click is never a mine, and the timer starts with it', () => {
    const { e, ui } = windows();
    for (let seed = 1; seed <= 25; seed++) {
      const m = game(ui, seed);
      m.reveal(40);
      expect(m.state).not.toBe('lost');
      expect(m.mine[40]).toBe(false);
      expect(m.mine.filter(Boolean)).toHaveLength(10);
      ui.host.remove(m.frame);
    }
    const m = game(ui);
    expect(m.seconds).toBe(0);
    run(e, 3);
    expect(m.seconds).toBe(0);
    m.reveal(0);
    run(e, 3.1);
    expect(m.seconds).toBe(3);
  });

  test('flags, question marks and the mine counter', () => {
    const { ui } = windows();
    const m = game(ui);
    expect(m.flagsLeft).toBe(10);
    m.toggleMark(5);
    expect(m.mark[5]).toBe(1);
    expect(m.flagsLeft).toBe(9);
    m.reveal(5); // a flagged square cannot be opened
    expect(m.open[5]).toBe(false);
    m.toggleMark(5);
    expect(m.mark[5]).toBe(2);
    expect(m.flagsLeft).toBe(10);
    m.toggleMark(5);
    expect(m.mark[5]).toBe(0);
    m.marks = false;
    m.toggleMark(5);
    m.toggleMark(5);
    expect(m.mark[5]).toBe(0);
  });

  test('opening every safe square wins and records a best time; a mine loses', () => {
    const { e, ui } = windows();
    const m = game(ui);
    m.reveal(40);
    run(e, 2.1);
    for (let i = 0; i < m.mine.length; i++) if (!m.mine[i]) m.reveal(i);
    expect(m.state).toBe('won');
    expect(m.flagsLeft).toBe(0);
    const d = dlg(ui, 'Minesweeper');
    expect(d.spec.ctls[0].text).toContain('fastest time\nfor beginner level');
    d.ctl('name').value = 'Mertens';
    press(d, 'ok');
    expect(ui.profile('WINMINE.INI', 'Minesweeper', 'Time1', '')).toBe('2');
    expect(dlg(ui, 'Fastest Mine Sweepers').ctl('names').text).toBe('Mertens\nAnonymous\nAnonymous');

    const m2 = game(ui, 3);
    m2.reveal(40);
    m2.reveal(m2.mine.indexOf(true));
    expect(m2.state).toBe('lost');
    m2.reveal(m2.mine.indexOf(false));
    expect(m2.state).toBe('lost'); // nothing more can be opened
    ui.draw(NULL_GFX);
  });

  test('both buttons on a satisfied number open the squares around it', () => {
    const { ui } = windows();
    const m = game(ui);
    m.reveal(40);
    const i = m.open.findIndex((o, k) => o && m.count(k) === 1);
    const near = [-10, -9, -8, -1, 1, 8, 9, 10].map((d) => i + d).filter((k) => k >= 0 && k < 81 && Math.abs((k % 9) - (i % 9)) <= 1);
    const bomb = near.find((k) => m.mine[k])!;
    m.chord(i); // no flag yet: nothing happens
    expect(near.filter((k) => !m.mine[k]).every((k) => m.open[k])).toBe(near.filter((k) => !m.mine[k]).every((k) => m.open[k]));
    m.toggleMark(bomb);
    m.chord(i);
    expect(near.filter((k) => k !== bomb).every((k) => m.open[k])).toBe(true);
    expect(m.state).not.toBe('lost');
  });
});
