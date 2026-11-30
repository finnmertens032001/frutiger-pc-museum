import { describe, expect, test } from 'vitest';
import { bmpBytes, flood, line, packPic, Pic, shape, solid, unpackPic } from './win31Bitmap';
import { Calendar, parseDate, parseTime } from './win31Calendar';
import { Cardfile, phoneNumber } from './win31Cardfile';
import type { Dialog } from './win31Dialog';
import { Win31Engine } from './win31Engine';
import type { Gfx } from './win31Gfx';
import { Paintbrush, Tool, TOOLS } from './win31Paint';
import { PrintManager, spooler } from './win31Print';
import type { KeyLike } from './win31Types';
import type { Content, Desktop, MouseEv } from './win31Wm';
import { Write } from './win31Write';
import { decodeWri, encodeWri, markupDoc } from './win31WriteDoc';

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

/** Mouse events straight to a program, at a point inside its window. */
function mouse(c: Content & { frame: { client(): { x: number; y: number; w: number; h: number } } }, kind: MouseEv['kind'], x: number, y: number, btn = 0, shift = false): void {
  const r = c.frame.client();
  c.onMouse!({ kind, x: r.x + x, y: r.y + y, btn, r, shift, ctrl: false });
}

describe('picture operations', () => {
  test('lines, boxes, ellipses and the paint roller', () => {
    const p = new Pic(40, 30);
    line(p, 2, 2, 12, 2, solid(0));
    expect([p.get(2, 2), p.get(12, 2), p.get(13, 2), p.get(2, 3)]).toEqual([0, 0, 15, 15]);
    shape(p, 'box', 5, 10, 25, 25, 2, solid(4), solid(9));
    expect([p.get(5, 10), p.get(6, 11), p.get(7, 12), p.get(25, 25), p.get(26, 25)]).toEqual([4, 4, 9, 4, 15]);
    shape(p, 'ellipse', 28, 2, 38, 12, 1, solid(2), null);
    expect(p.get(33, 2)).toBe(2);
    expect(p.get(28, 2)).toBe(15); // the corner of the bounding box stays empty
    expect(p.get(33, 7)).toBe(15); // hollow
    expect(flood(p, 33, 7, solid(11))).toBeGreaterThan(40);
    expect(p.get(33, 7)).toBe(11);
    expect(p.get(0, 0)).toBe(15); // the fill stayed inside the ellipse
  });

  test('a picture survives being packed into a file and read back', () => {
    const p = new Pic(70, 9);
    for (let i = 0; i < p.px.length; i++) p.px[i] = (i * 7) % 16;
    const q = unpackPic(packPic(p))!;
    expect([q.w, q.h]).toEqual([70, 9]);
    expect(Array.from(q.px)).toEqual(Array.from(p.px));
    expect(unpackPic('garbage')).toBeNull();
    expect(bmpBytes(new Pic(640, 480))).toBe(153718);
  });
});

describe('Paintbrush', () => {
  const CANVAS_X = 58; // the toolbox is to the left of the picture

  function drag(pb: Paintbrush, x1: number, y1: number, x2: number, y2: number, btn = 0): void {
    mouse(pb, 'down', CANVAS_X + x1, y1, btn);
    mouse(pb, 'move', CANVAS_X + x2, y2, btn);
    mouse(pb, 'up', CANVAS_X + x2, y2, btn);
  }

  test('the toolbox has the eighteen tools and clicking one selects it', () => {
    const { e, ui } = windows();
    const pb = start<Paintbrush>(e, ui, 'PBRUSH.EXE');
    expect(pb.frame.title).toBe('Paintbrush - (Untitled)');
    expect(TOOLS).toHaveLength(18);
    TOOLS.forEach((t, i) => {
      mouse(pb, 'down', 3 + (i % 2) * 26 + 10, 3 + Math.floor(i / 2) * 26 + 10);
      expect(pb.tool).toBe(t);
    });
  });

  test('drawing: filled box, line, roller, eraser, and one step of undo', () => {
    const { e, ui } = windows();
    const pb = start<Paintbrush>(e, ui, 'PBRUSH.EXE');
    const use = (t: Tool) => pb.setTool(t);
    pb.fg = 16; // red
    pb.bg = 14; // white
    pb.lw = 2;
    use('fbox');
    drag(pb, 10, 10, 60, 40);
    expect(pb.pic.get(30, 25)).toBe(9); // filled with the foreground colour
    expect(pb.pic.get(10, 10)).toBe(15); // bordered in the background colour
    expect(pb.modified).toBe(true);
    use('roller');
    pb.fg = 20; // blue
    mouse(pb, 'down', CANVAS_X + 30, 25);
    expect(pb.pic.get(30, 25)).toBe(12);
    expect(pb.pic.get(100, 100)).toBe(15);
    pb.undo();
    expect(pb.pic.get(30, 25)).toBe(9);
    use('line');
    pb.fg = 0;
    drag(pb, 100, 100, 150, 100);
    expect(pb.pic.get(125, 100)).toBe(0);
    use('eraser');
    drag(pb, 120, 100, 130, 100);
    expect(pb.pic.get(125, 100)).toBe(15);
    expect(pb.pic.get(105, 100)).toBe(0);
    ui.draw(NULL_GFX);
  });

  test('a cutout can be copied to the Clipboard and pasted back', () => {
    const { e, ui } = windows();
    const pb = start<Paintbrush>(e, ui, 'PBRUSH.EXE');
    pb.fg = 16;
    pb.setTool('brush');
    drag(pb, 20, 20, 30, 20);
    pb.setTool('pick');
    drag(pb, 10, 10, 49, 39);
    expect(pb.sel).toMatchObject({ x: 10, y: 10, w: 40, h: 30 });
    pb.onMenu('copy');
    expect([ui.clipPicture!.w, ui.clipPicture!.h]).toEqual([40, 30]);
    expect(ui.clipboard).toBe('');
    pb.onMenu('fliph');
    pb.commitAll();
    expect(pb.pic.get(20, 20)).toBe(15); // mirrored: the stroke moved to the right half
    expect(pb.pic.get(35, 20)).toBe(9);
    pb.onMenu('paste');
    expect(pb.sel!.float).not.toBeNull();
    pb.commitAll();
    expect(pb.pic.get(15, 10)).toBe(9); // pasted at the top-left corner of the view
  });

  test('saving writes a 16-colour .BMP of the right size that opens again', () => {
    const { e, ui } = windows();
    const pb = start<Paintbrush>(e, ui, 'PBRUSH.EXE');
    pb.setTool('brush');
    drag(pb, 5, 5, 50, 50);
    pb.onMenu('saveas');
    const d = dlg(ui, 'Save As');
    d.ctl('name').value = 'c:\\docs\\doodle';
    press(d, 'ok');
    expect(pb.frame.title).toBe('Paintbrush - DOODLE.BMP');
    expect(ui.fs.file('C:\\DOCS\\DOODLE.BMP')!.size).toBe(153718);
    const again = start<Paintbrush>(e, ui, 'PBRUSH.EXE C:\\DOCS\\DOODLE.BMP');
    expect(again.pic.get(20, 20)).toBe(0);
    expect(again.pic.get(200, 20)).toBe(15);
    // closing an unchanged picture asks nothing
    e.onKeyDown(key('F4', { altKey: true }));
    expect(ui.host.frames).not.toContain(again.frame);
    const wall = start<Paintbrush>(e, ui, 'PBRUSH.EXE ARCHES.BMP');
    expect(wall.frame.title).toBe('Paintbrush - ARCHES.BMP');
    const txt = start<Paintbrush>(e, ui, 'PBRUSH.EXE C:\\DOCS\\TODO.TXT');
    expect(dlg(ui, 'Paintbrush').spec.ctls[0].text).toContain('not a valid .BMP file');
    void txt;
  });

  test('typing with the text tool paints letters into the picture', () => {
    const { e, ui } = windows();
    const pb = start<Paintbrush>(e, ui, 'PBRUSH.EXE');
    pb.setTool('text');
    mouse(pb, 'down', CANVAS_X + 40, 40);
    typeKeys(e, 'Hi');
    const inked = () => pb.pic.px.filter((c) => c === 0).length;
    const two = inked();
    expect(two).toBeGreaterThan(0);
    e.onKeyDown(key('Backspace'));
    expect(inked()).toBeLessThan(two);
    e.onKeyDown(key('Escape'));
    expect(inked()).toBe(0);
  });
});

describe('Write', () => {
  test('typing wraps at the right margin; formatting applies to the selection', () => {
    const { e, ui } = windows();
    const w = start<Write>(e, ui, 'WRITE.EXE');
    expect(w.frame.title).toBe('Write - (Untitled)');
    typeKeys(e, 'The quick brown fox jumps over the lazy dog. '.repeat(6));
    expect(w.doc.paras).toHaveLength(1);
    expect(w.lineCount).toBeGreaterThan(1);
    typeKeys(e, '\nSecond');
    expect(w.doc.paras).toHaveLength(2);
    e.onKeyDown(key('Home'));
    e.onKeyDown(key('End', { shiftKey: true }));
    e.onKeyDown(key('b', { ctrlKey: true }));
    expect(w.style.b).toBe(true);
    expect(new Set(w.doc.paras[1].st).size).toBe(1);
    expect(w.doc.styles[w.doc.paras[1].st[0]].b).toBe(true);
    expect(w.doc.styles[w.doc.paras[0].st[0]].b).toBe(false);
    w.onMenu('p_center');
    expect(w.doc.paras[1].align).toBe('center');
    expect(w.doc.paras[0].align).toBe('left');
    w.onMenu('c_bigger');
    expect(w.style.pt).toBe(12);
    e.onKeyDown(key('z', { ctrlKey: true }));
    expect(w.style.pt).toBe(10);
    ui.draw(NULL_GFX);
  });

  test('a saved .WRI keeps its formatting, and still reads as text from MS-DOS', () => {
    const { e, ui } = windows();
    const w = start<Write>(e, ui, 'WRITE.EXE');
    typeKeys(e, 'Plain and ');
    e.onKeyDown(key('i', { ctrlKey: true }));
    typeKeys(e, 'slanted');
    w.onMenu('p_justify');
    w.onMenu('p_2');
    w.onMenu('saveas');
    const d = dlg(ui, 'Save As');
    d.ctl('name').value = 'c:\\docs\\memo';
    press(d, 'ok');
    expect(w.frame.title).toBe('Write - MEMO.WRI');
    const raw = ui.readFile('C:\\DOCS\\MEMO.WRI')!;
    expect(raw.endsWith('Plain and slanted')).toBe(true);
    const again = start<Write>(e, ui, 'WRITE.EXE C:\\DOCS\\MEMO.WRI');
    const p = again.doc.paras[0];
    expect(p.text).toBe('Plain and slanted');
    expect(again.doc.styles[p.st[0]].i).toBe(false);
    expect(again.doc.styles[p.st[16]].i).toBe(true);
    expect([p.align, p.spacing]).toEqual(['justify', 2]);
  });

  test('the Read Me icon opens README.WRI; other files ask before converting', () => {
    const { e, ui } = windows();
    const w = start<Write>(e, ui, 'WRITE.EXE README.WRI');
    expect(w.frame.title).toBe('Write - README.WRI');
    expect(w.doc.paras[0].text).toBe('Notes on Windows 3.1 for this computer');
    expect(w.doc.paras[0].align).toBe('center');
    expect(w.repaginate()).toBeGreaterThan(1);
    start<Write>(e, ui, 'WRITE.EXE C:\\DOCS\\TODO.TXT');
    const q = dlg(ui, 'Write');
    expect(q.spec.ctls[1].text).toContain('convert this file to Write');
    press(q, 'conv');
    const t = ui.host.active!.content as Write;
    expect(t.frame.title).toBe('Write - TODO.TXT');
    expect(t.doc.paras[0].text).toBe('TO DO');
  });

  test('find, replace all, and the document round trip through encode and decode', () => {
    const { e, ui } = windows();
    const w = start<Write>(e, ui, 'WRITE.EXE');
    typeKeys(e, 'cat hat cat\ncatalog cat');
    w.onMenu('replace');
    const d = dlg(ui, 'Replace');
    d.ctl('what').value = 'cat';
    d.ctl('with').value = 'dog';
    d.ctl('word').on = true;
    press(d, 'all');
    expect(w.doc.paras.map((p) => p.text)).toEqual(['dog hat dog', 'catalog dog']);
    const back = decodeWri(encodeWri(w.doc))!;
    expect(back.paras.map((p) => p.text)).toEqual(['dog hat dog', 'catalog dog']);
    const doc = markupDoc('# Title\nSome *bold* words');
    expect(doc.paras[1].text).toBe('Some bold words');
    expect(doc.styles[doc.paras[1].st[5]].b).toBe(true);
    expect(doc.styles[doc.paras[1].st[0]].b).toBe(false);
  });

  test('Insert Object opens Paintbrush, and Update puts the drawing into the document', () => {
    const { e, ui } = windows();
    const w = start<Write>(e, ui, 'WRITE.EXE');
    typeKeys(e, 'Above');
    e.onKeyDown(key('Enter'));
    w.onMenu('insobj');
    const d = dlg(ui, 'Insert New Object');
    expect(d.ctl('list').items).toEqual(['Paintbrush Picture']);
    press(d, 'ok');
    const pb = ui.host.active!.content as Paintbrush;
    expect(pb.frame.title).toBe('Paintbrush - Paintbrush Picture in (Untitled)');
    pb.setTool('fbox');
    pb.fg = 16;
    mouse(pb, 'down', 58 + 100, 100);
    mouse(pb, 'move', 58 + 159, 139);
    mouse(pb, 'up', 58 + 159, 139);
    pb.onMenu('update');
    expect(w.doc.paras).toHaveLength(2);
    const pic = w.doc.paras[1].pic!;
    expect([pic.w, pic.h]).toEqual([54, 34]); // trimmed to what was drawn (the white border does not count)
    pb.onMenu('exit');
    expect(ui.host.frames).not.toContain(pb.frame);
    // the picture is saved with the document
    const back = decodeWri(encodeWri(w.doc))!;
    expect(back.paras[1].pic!.get(30, 20)).toBe(9);
    ui.host.activate(w.frame);
    ui.draw(NULL_GFX);
  });

  test('printing queues the document; with no printer on LPT1 Print Manager reports it', () => {
    const { e, ui } = windows();
    const w = start<Write>(e, ui, 'WRITE.EXE README.WRI');
    w.onMenu('print');
    press(dlg(ui, 'Print'), 'ok');
    expect(dlg(ui, 'Write').spec.ctls[0].text).toContain('README.WRI\non the HP LaserJet III on LPT1:');
    run(e, 2);
    expect(spooler(ui).jobs.map((j) => j.title)).toEqual(['Write - README.WRI']);
    const pm = start<PrintManager>(e, ui, 'PRINTMAN.EXE');
    expect(pm.status).toBe('Printing');
    run(e, 16);
    expect(dlg(ui, 'Print Manager').spec.ctls[0].text?.replace(/\n/g, ' ')).toBe('The printer on LPT1 is offline or not selected.');
    expect(pm.status).toBe('Stalled');
    press(dlg(ui), 'Cancel');
    pm.sel = 1;
    pm.command('delete');
    press(dlg(ui, 'Print Manager'), 'OK');
    expect(spooler(ui).jobs).toHaveLength(0);
    run(e, 1);
    expect(pm.status).toBe('Idle');
  });
});

describe('Cardfile', () => {
  test('cards stay in alphabetical order and the front card takes the typing', () => {
    const { e, ui } = windows();
    const c = start<Cardfile>(e, ui, 'CARDFILE.EXE');
    expect(c.frame.title).toBe('Cardfile - (Untitled)');
    for (const name of ['Mertens, Anna', 'Baker, Tom', 'Zimmer, Ida']) {
      c.onMenu('add');
      const d = dlg(ui, 'Add');
      d.ctl('v').value = name;
      press(d, 'ok');
    }
    expect(c.cards.map((x) => x.index)).toEqual(['Baker, Tom', 'Mertens, Anna', 'Zimmer, Ida']);
    expect(c.cards[c.cur].index).toBe('Zimmer, Ida');
    typeKeys(e, 'Tel. 555-0142');
    e.onKeyDown(key('PageDown'));
    expect(c.cards[c.cur].index).toBe('Baker, Tom');
    expect(c.cards[2].text).toBe('Tel. 555-0142');
    c.onMenu('goto');
    const g = dlg(ui, 'Go To');
    g.ctl('v').value = 'zim';
    press(g, 'ok');
    expect(c.cards[c.cur].index).toBe('Zimmer, Ida');
    expect(phoneNumber(c.edit.text)).toBe('555-0142');
    ui.draw(NULL_GFX);
  });

  test('a card holds eleven lines; a saved .CRD opens again', () => {
    const { e, ui } = windows();
    const c = start<Cardfile>(e, ui, 'CARDFILE.EXE');
    typeKeys(e, '1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11');
    e.onKeyDown(key('Enter'));
    expect(c.edit.lines).toHaveLength(11);
    c.onMenu('saveas');
    const d = dlg(ui, 'Save As');
    d.ctl('name').value = 'c:\\docs\\people';
    press(d, 'ok');
    expect(c.frame.title).toBe('Cardfile - PEOPLE.CRD');
    const again = start<Cardfile>(e, ui, 'CARDFILE.EXE C:\\DOCS\\PEOPLE.CRD');
    expect(again.cards).toHaveLength(1);
    expect(again.edit.lines[10]).toBe('11');
  });
});

describe('Calendar', () => {
  test('times and dates are read the way 1994 wrote them', () => {
    expect(parseTime('9:20')).toBe(560);
    expect(parseTime('9:20 pm')).toBe(1280);
    expect(parseTime('12:00 AM')).toBe(0);
    expect(parseTime('25:00')).toBe(-1);
    expect(parseDate('6/14/94')!.getFullYear()).toBe(1994);
    expect(parseDate('2/30/94')).toBeNull();
  });

  test('an appointment with an alarm rings when its time comes', () => {
    const { e, ui } = windows();
    const c = start<Calendar>(e, ui, 'CALENDAR.EXE');
    expect(c.slots().slice(0, 3)).toEqual([0, 60, 120]);
    c.sel = 11 * 60;
    typeKeys(e, 'Dentist');
    e.onKeyDown(key('F5'));
    expect(c.data.days['1994-06-14'].appts[660]).toEqual({ text: 'Dentist', alarm: true });
    run(e, 1);
    expect(ui.host.active!.dialog).toBe(false);
    ui.sys.setNow(new Date(1994, 5, 14, 11, 0, 5));
    run(e, 1);
    expect(dlg(ui, 'Calendar').spec.ctls[0].text).toBe('Please remember...\n\n11:00 AM   Dentist');
    press(dlg(ui), 'OK');
    run(e, 1);
    expect(ui.host.active!.dialog).toBe(false); // it rings once
  });

  test('month view, marks, special times and saving', () => {
    const { e, ui } = windows();
    const c = start<Calendar>(e, ui, 'CALENDAR.EXE');
    e.onKeyDown(key('F9'));
    expect(c.month).toBe(true);
    e.onKeyDown(key('ArrowDown'));
    expect(c.date.getDate()).toBe(21);
    e.onKeyDown(key('F6'));
    const m = dlg(ui, 'Day Markings');
    m.ctl('m0').on = true;
    press(m, 'ok');
    expect(c.data.days['1994-06-21'].marks).toBe(1);
    ui.draw(NULL_GFX);
    e.onKeyDown(key('Enter'));
    expect(c.month).toBe(false);
    e.onKeyDown(key('F7'));
    const s = dlg(ui, 'Special Time');
    s.ctl('t').value = '9:20';
    press(s, 'insert');
    expect(c.slots()).toContain(560);
    typeKeys(e, 'Call Anna');
    c.onMenu('saveas');
    const d = dlg(ui, 'Save As');
    d.ctl('name').value = 'c:\\docs\\june';
    press(d, 'ok');
    const again = start<Calendar>(e, ui, 'CALENDAR.EXE C:\\DOCS\\JUNE.CAL');
    expect(again.data.days['1994-06-21'].appts[560].text).toBe('Call Anna');
    ui.draw(NULL_GFX);
  });
});

describe('Character Map', () => {
  test('selected characters go to the Clipboard; the window is in the Task List', () => {
    const { e, ui } = windows();
    expect(ui.exec('CHARMAP.EXE', { quiet: true })).toBe(true);
    run(e, 0.2);
    const d = dlg(ui, 'Character Map');
    expect(ui.tasks().map((f) => f.title)).toContain('Character Map');
    press(d, 'select');
    d.ctl('grid').click!(15 * 9 + 5, 18 * 6 + 5); // row 6, column 9: 32 + 6*32 + 9 = 233, e-acute
    press(d, 'select');
    expect(d.ctl('copy').value).toBe('A\u00e9');
    press(d, 'copybtn');
    expect(ui.clipboard).toBe('A\u00e9');
    ui.draw(NULL_GFX);
  });
});
