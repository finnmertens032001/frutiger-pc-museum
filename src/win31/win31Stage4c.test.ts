import { describe, expect, test } from 'vitest';
import { Bbs, lineFor } from './win31Bbs';
import { decodeCards } from './win31Cardfile';
import type { Dialog } from './win31Dialog';
import { Win31Engine } from './win31Engine';
import type { Gfx } from './win31Gfx';
import { Card, Klondike, Solitaire } from './win31Sol';
import { Terminal } from './win31Terminal';
import type { KeyLike } from './win31Types';
import type { Content, Desktop, MouseEv } from './win31Wm';

const CLOCK = () => new Date(2026, 5, 14, 10, 2, 0).getTime();
const NULL_GFX: Gfx = { fill: () => {}, blit: () => {}, text: () => {}, icon: () => {}, clip: () => {}, unclip: () => {}, dotted: () => {}, outline: () => {}, checker: () => {}, line: () => {} };

function lcg(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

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

describe('the bulletin board', () => {
  function call(): { b: Bbs; say: (s: string) => string } {
    const b = new Bbs(lcg(5), () => new Date(1994, 5, 14, 10, 2));
    const say = (s: string) => {
      b.take(1e6);
      for (const ch of s) b.input(ch);
      return b.output;
    };
    return { b, say };
  }

  test('only one number reaches it', () => {
    expect(lineFor('555-0199')).toBe('bbs');
    expect(lineFor('9,555-0199')).toBe('bbs');
    expect(lineFor('555-0123')).toBe('busy');
    expect(lineFor('555-1234')).toBe('noanswer');
  });

  test('login, the message board and posting a message', () => {
    const { b, say } = call();
    expect(b.output).toContain('CONNECT 2400');
    expect(b.output).toContain('What is your name? ');
    expect(say('Mertens\r')).toContain('Hello, Mertens. You have 60 minutes today.');
    const list = say('m');
    expect(list).toContain('MESSAGE BOARD');
    expect(list).toContain('08 Jun 94  Marguerite');
    expect(say('2\r')).toContain('Subject: 14.4 modem worth it?');
    say('\r');
    say('p');
    say('\r'); // P needs ENTER at this prompt
    const after = say('Hello\rFirst call from a 486.\r.\r');
    expect(after).toContain('Message 6 saved.');
    expect(b.messages[5]).toMatchObject({ from: 'Mertens', subject: 'Hello', body: ['First call from a 486.'] });
  });

  test('the file library offers XMODEM downloads; goodbye hangs up', () => {
    const { b, say } = call();
    say('Anna\r');
    expect(say('f')).toContain('WELCOME.TXT');
    expect(say('4\r')).toContain('Protocol: [X]modem  [A]bort: ');
    expect(say('x')).toContain('Start your receive now');
    expect(b.sending!.name).toBe('BOARDS.CRD');
    expect(decodeCards(b.sending!.content)!.map((c) => c.index)).toContain('Back Room BBS');
    b.transferDone(true);
    expect(b.sending).toBeNull();
    say('\r');
    expect(say('g')).toContain('Thanks for calling, Anna.');
    expect(b.hungUp).toBe(true);
  });

  test('PORT RUNNER: buying and selling changes credits and the hold', () => {
    const { say } = call();
    say('Anna\r');
    const intro = say('d');
    expect(intro).toContain('P O R T   R U N N E R');
    expect(intro).toContain('Day 1 of 15 at Harbor One.  Credits: 500   Hold: 0/60');
    const price = Number(/1\. Grain\s+(\d+) cr/.exec(intro)![1]);
    say('b');
    expect(say('1')).toContain('How many crates of grain');
    expect(say('10\r')).toContain(`Credits: ${500 - price * 10}   Hold: 10/60`);
    say('s');
    say('1');
    expect(say('99\r')).toContain('You do not carry that many.');
    say('t');
    expect(say('2')).toContain('Day 2 of 15 at Kessel Rock.');
    expect(say('q')).toContain('Back to the board.');
  });
});

describe('Terminal', () => {
  test('with no connector chosen nothing can be typed', () => {
    const { e, ui } = windows();
    const t = start<Terminal>(e, ui, 'TERMINAL.EXE');
    expect(t.frame.title).toBe('Terminal - (Untitled)');
    typeKeys(e, 'A');
    expect(dlg(ui, 'Terminal').spec.ctls[0].text).toContain('No communications port is selected.');
    press(dlg(ui), 'OK');
    expect(t.text).toBe('');
  });

  test('the modem answers Hayes commands; an engaged line reports BUSY', () => {
    const { e, ui } = windows();
    const t = start<Terminal>(e, ui, 'TERMINAL.EXE BACKROOM.TRM');
    expect(t.frame.title).toBe('Terminal - BACKROOM.TRM');
    typeKeys(e, 'at\n');
    expect(t.text.trimEnd()).toBe('at\nOK');
    typeKeys(e, 'ati\n');
    expect(t.text).toContain('2400 INTERNAL MODEM');
    typeKeys(e, 'atxyz\n');
    expect(t.text.trimEnd().endsWith('ERROR')).toBe(true);
    typeKeys(e, 'atdt555-0123\n');
    expect(t.modem).toBe('dialing');
    run(e, 5);
    expect(t.text.trimEnd().endsWith('BUSY')).toBe(true);
    expect(t.modem).toBe('command');
    typeKeys(e, 'atdt555-7777\n');
    run(e, 31);
    expect(t.text.trimEnd().endsWith('NO ANSWER')).toBe(true);
  });

  test('dialling the board, reading a message, downloading a file and saying goodbye', () => {
    const { e, ui } = windows();
    const t = start<Terminal>(e, ui, 'TERMINAL.EXE BACKROOM.TRM');
    t.onMenu('dial');
    expect(t.text).toBe('ATDT555-0199');
    run(e, 12);
    expect(t.modem).toBe('online');
    run(e, 2);
    expect(t.text).toContain('THE BACK ROOM  B B S');
    typeKeys(e, 'Mertens\n');
    run(e, 3);
    expect(t.text).toContain('MAIN MENU');
    typeKeys(e, 'f');
    run(e, 3);
    typeKeys(e, '1\n');
    run(e, 1);
    typeKeys(e, 'x');
    run(e, 1.5);
    expect(t.bbs!.sending!.name).toBe('WELCOME.TXT');
    t.onMenu('x_recv');
    const d = dlg(ui, 'Receive Binary File');
    expect(d.ctl('name').value).toBe('welcome.txt');
    press(d, 'ok');
    expect(t.xfer).toMatchObject({ kind: 'recv', path: 'C:\\DOCS\\WELCOME.TXT' });
    const size = t.xfer!.total;
    run(e, 1);
    expect(t.xfer!.done).toBeGreaterThan(150);
    expect(t.xfer!.done).toBeLessThan(260); // 2400 baud is about 230 bytes a second
    run(e, size / 200 + 1);
    expect(t.xfer).toBeNull();
    expect(ui.readFile('C:\\DOCS\\WELCOME.TXT')).toContain('One line, one 486 in a cupboard');
    expect(ui.fs.file('C:\\DOCS\\WELCOME.TXT')!.size).toBe(size);
    run(e, 3);
    expect(t.text).toContain('WELCOME.TXT sent.');
    typeKeys(e, '\n');
    run(e, 2);
    typeKeys(e, 'g');
    run(e, 3);
    expect(t.text.trimEnd().endsWith('NO CARRIER')).toBe(true);
    expect(t.bbs).toBeNull();
    ui.draw(NULL_GFX);
  });

  test('at the wrong speed the board is unreadable', () => {
    const { e, ui } = windows();
    const t = start<Terminal>(e, ui, 'TERMINAL.EXE BACKROOM.TRM');
    t.s.baud = 9600;
    typeKeys(e, 'atdt5550199\n');
    run(e, 14);
    expect(t.modem).toBe('online');
    expect(t.text).not.toContain('BACK ROOM');
    expect(t.text.length).toBeGreaterThan(40);
    t.onMenu('hangup');
    expect(t.bbs).toBeNull();
  });
});

describe('Solitaire', () => {
  const card = (r: number, s: number, up = true): Card => ({ r, s, up });

  test('the deal: 28 cards in seven piles, top cards face up, 24 in the stock', () => {
    const g = new Klondike(lcg(3), true, 'standard');
    expect(g.tab.map((p) => p.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(g.tab.every((p) => p[p.length - 1].up && p.slice(0, -1).every((c) => !c.up))).toBe(true);
    expect(g.stock).toHaveLength(24);
    const all = [...g.stock, ...g.tab.flat()].map((c) => c.s * 13 + c.r);
    expect(new Set(all).size).toBe(52);
  });

  test('building rules: alternating colours down on the piles, same suit up on the foundations', () => {
    const g = new Klondike(lcg(3), false, 'standard');
    g.tab = [[card(9, 3)], [card(8, 2)], [card(8, 0)], [], [card(13, 1)], [card(1, 2)], [card(5, 0, false)]];
    expect(g.canMove({ kind: 'tab', i: 1, at: 0 }, { kind: 'tab', i: 0, at: 1 })).toBe(true); // red 8 on black 9
    expect(g.canMove({ kind: 'tab', i: 2, at: 0 }, { kind: 'tab', i: 0, at: 1 })).toBe(false); // black on black
    expect(g.canMove({ kind: 'tab', i: 1, at: 0 }, { kind: 'tab', i: 3, at: 0 })).toBe(false); // only a king on an empty pile
    expect(g.canMove({ kind: 'tab', i: 4, at: 0 }, { kind: 'tab', i: 3, at: 0 })).toBe(true);
    expect(g.canMove({ kind: 'tab', i: 6, at: 0 }, { kind: 'tab', i: 0, at: 1 })).toBe(false); // face down
    expect(g.toFoundation({ kind: 'tab', i: 5, at: 0 })).toBe(true);
    expect(g.found[0]).toEqual([card(1, 2)]);
    expect(g.score).toBe(10);
    expect(g.fitsFound(card(2, 2), 0)).toBe(true);
    expect(g.fitsFound(card(2, 1), 0)).toBe(false);
    expect(g.flip(6)).toBe(true);
    expect(g.score).toBe(15);
  });

  test('Draw Three turns three cards; Standard charges for extra passes, Vegas limits them', () => {
    const g = new Klondike(lcg(3), true, 'standard');
    g.deal();
    expect([g.waste.length, g.fan, g.stock.length]).toEqual([3, 3, 21]);
    const one = new Klondike(lcg(3), false, 'standard');
    one.score = 150;
    for (let i = 0; i < 24; i++) one.deal();
    expect(one.stock).toHaveLength(0);
    one.deal(); // turn the waste over
    expect(one.stock).toHaveLength(24);
    expect(one.score).toBe(50);
    const vegas = new Klondike(lcg(3), false, 'vegas');
    expect(vegas.score).toBe(-52);
    for (let i = 0; i < 24; i++) vegas.deal();
    expect(vegas.canRecycle).toBe(false);
    expect(vegas.deal()).toBe(false);
    vegas.tab[0] = [card(1, 0)];
    vegas.toFoundation({ kind: 'tab', i: 0, at: 0 });
    expect(vegas.score).toBe(-47);
  });

  test('the window: clicking the stock deals, Undo takes it back, and a finished game bounces the cards', () => {
    const { e, ui } = windows();
    const sol = new Solitaire(ui, lcg(11));
    ui.host.add(sol.frame);
    ui.draw(NULL_GFX);
    const r = sol.frame.client();
    const at = (kind: MouseEv['kind'], x: number, y: number) => sol.onMouse({ kind, x: r.x + x, y: r.y + y, btn: 0, r, shift: false, ctrl: false });
    at('down', 40, 50);
    at('up', 40, 50);
    expect(sol.game.waste).toHaveLength(3);
    sol.onMenu('undo');
    expect(sol.game.waste).toHaveLength(0);
    // set up the last move of a game: everything home except the king of spades
    sol.game.stock = [];
    sol.game.waste = [];
    sol.game.found = [0, 1, 2, 3].map((s) => Array.from({ length: s === 3 ? 12 : 13 }, (_, i) => card(i + 1, s)));
    sol.game.tab = [[card(13, 3)], [], [], [], [], [], []];
    at('dbl', 11 + 30, 6 + 96 + 12 + 20);
    expect(sol.game.won).toBe(true);
    expect(sol.finished).toBe(true);
    ui.draw(NULL_GFX);
    run(e, 5);
    const home = sol.game.found.reduce((n, f) => n + f.length, 0);
    expect(home).toBeLessThan(52); // cards are leaving the foundations one by one
    expect(home).toBeGreaterThan(30);
    ui.draw(NULL_GFX);
    at('down', 300, 200); // a click ends the show
    expect(dlg(ui, 'Solitaire').spec.ctls[0].text).toBe('Deal Again?');
    press(dlg(ui), 'yes');
    expect(sol.finished).toBe(false);
    expect(sol.game.stock).toHaveLength(24);
  });

  test('dragging a card between piles follows the rules', () => {
    const { ui } = windows();
    const sol = new Solitaire(ui, lcg(11));
    ui.host.add(sol.frame);
    sol.game.tab = [[card(9, 3)], [card(8, 2)], [card(8, 0)], [], [], [], []];
    const r = sol.frame.client();
    const at = (kind: MouseEv['kind'], x: number, y: number) => sol.onMouse({ kind, x: r.x + x, y: r.y + y, btn: 0, r, shift: false, ctrl: false });
    const pile = (i: number) => 11 + i * 82 + 30;
    at('down', pile(2), 140);
    at('move', pile(0), 150);
    ui.draw(NULL_GFX);
    at('up', pile(0), 150);
    expect(sol.game.tab[0]).toHaveLength(1); // black 8 on black 9 is refused
    at('down', pile(1), 140);
    at('move', pile(0), 150);
    at('up', pile(0), 150);
    expect(sol.game.tab[0].map((c) => c.r)).toEqual([9, 8]);
    expect(sol.game.tab[1]).toHaveLength(0);
  });
});
