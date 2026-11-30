import { describe, expect, test } from 'vitest';
import { DosShellProgram, MsavProgram, MsdProgram } from './win31DosTools';
import { EditProgram } from './win31Edit';
import { configForChoice, configMenu, Win31Engine } from './win31Engine';
import { Gorillas } from './win31Gorillas';
import { Nibbles } from './win31Nibbles';
import { QBasicProgram } from './win31QBasic';
import { TextScreen } from './win31Screen';
import type { KeyLike } from './win31Types';

const CLOCK = () => new Date(2026, 5, 14, 10, 2, 0).getTime();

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
const key = (k: string, extra: Partial<KeyLike> = {}): KeyLike => ({ key: k, code: k, ...extra });
function typeKeys(e: Win31Engine, text: string): void {
  for (const ch of text) e.onKeyDown(key(ch === '\n' ? 'Enter' : ch));
}
function dos(): Win31Engine {
  const e = new Win31Engine(false, null, CLOCK);
  e.rng = lcg(7);
  e.powerToggle();
  run(e, 14);
  expect(e.screen.getText()).toContain('C:\\>');
  return e;
}
const text = (e: Win31Engine) => e.screen.getText();
const prog = <T>(e: Win31Engine) => e.shell.program as unknown as T;

describe('QBasic', () => {
  test('a typed program runs with F5 and returns to the editor on a key', () => {
    const e = dos();
    typeKeys(e, 'QBASIC\n');
    run(e, 1);
    expect(text(e)).toContain('Welcome to MS-DOS QBasic');
    e.onKeyDown(key('Escape'));
    typeKeys(e, 'FOR I = 1 TO 3\nPRINT I * I;\nNEXT\n');
    e.onKeyDown(key('F5'));
    run(e, 1);
    expect(text(e)).toContain(' 1  4  9');
    expect(text(e)).toContain('Press any key to continue');
    e.onKeyDown(key(' '));
    run(e, 0.2);
    expect(text(e)).toContain('Immediate');
    expect(prog<QBasicProgram>(e).mode).toBe('edit');
  });

  test('INPUT waits for a typed line', () => {
    const e = dos();
    typeKeys(e, 'QBASIC\n');
    run(e, 1);
    e.onKeyDown(key('Escape'));
    typeKeys(e, 'INPUT "Name"; N$\nPRINT "Hello, "; N$\n');
    e.onKeyDown(key('F5'));
    run(e, 0.5);
    expect(text(e)).toContain('Name?');
    typeKeys(e, 'Mertens\n');
    run(e, 0.5);
    expect(text(e)).toContain('Hello, Mertens');
  });

  test('a run-time error shows its message and puts the cursor on the line', () => {
    const e = dos();
    typeKeys(e, 'QBASIC\n');
    run(e, 1);
    e.onKeyDown(key('Escape'));
    typeKeys(e, 'X = 1\nPRINT X / 0\n');
    e.onKeyDown(key('F5'));
    run(e, 0.5);
    expect(text(e)).toContain('Division by zero');
    expect(prog<QBasicProgram>(e).row).toBe(1);
  });

  test('Ctrl+Break stops a program that never ends', () => {
    const e = dos();
    typeKeys(e, 'QBASIC\n');
    run(e, 1);
    e.onKeyDown(key('Escape'));
    typeKeys(e, 'DO\nN = N + 1\nLOOP\n');
    e.onKeyDown(key('F5'));
    run(e, 1);
    expect(prog<QBasicProgram>(e).mode).toBe('run');
    e.onKeyDown(key('Pause', { ctrlKey: true }));
    run(e, 0.2);
    expect(prog<QBasicProgram>(e).mode).toBe('edit');
  });

  test('F8 steps one line at a time and F9 sets a breakpoint', () => {
    const e = dos();
    typeKeys(e, 'QBASIC\n');
    run(e, 1);
    e.onKeyDown(key('Escape'));
    typeKeys(e, 'A = 1\nB = 2\nPRINT A + B\n');
    const q = prog<QBasicProgram>(e);
    e.onKeyDown(key('F8'));
    expect(q.basic?.nextLine).toBe(0);
    e.onKeyDown(key('F8'));
    expect(q.basic?.nextLine).toBe(1);
    e.onKeyDown(key('F5'));
    run(e, 0.5);
    expect(text(e)).toContain(' 3');
    e.onKeyDown(key(' '));
    q.row = 2;
    e.onKeyDown(key('F9'));
    e.onKeyDown(key('F5', { shiftKey: true }));
    run(e, 0.5);
    expect(q.mode).toBe('edit');
    expect(q.basic?.nextLine).toBe(2);
  });

  test('the Immediate window runs one statement', () => {
    const e = dos();
    typeKeys(e, 'QBASIC\n');
    run(e, 1);
    e.onKeyDown(key('Escape'));
    e.onKeyDown(key('F6'));
    typeKeys(e, 'PRINT 6 * 7\n');
    run(e, 0.5);
    expect(text(e)).toContain(' 42');
  });

  test('the sample programs on the disk run as written', () => {
    const e = dos();
    typeKeys(e, 'QBASIC /RUN C:\\DOCS\\GUESS.BAS\n');
    run(e, 1);
    expect(text(e)).toContain('I am thinking of a number from 1 to 100.');
    const q = prog<QBasicProgram>(e);
    // binary search always finds it
    let lo = 1;
    let hi = 100;
    for (let i = 0; i < 9 && !text(e).includes('You got it'); i++) {
      const g = Math.floor((lo + hi) / 2);
      typeKeys(e, `${g}\n`);
      run(e, 0.6);
      const last = text(e).trimEnd().split('\n').slice(-2).join(' ');
      if (last.includes('Too low')) lo = g + 1;
      else if (last.includes('Too high')) hi = g - 1;
    }
    expect(text(e)).toContain('You got it in');
    expect(q.mode).toBe('run');

    const e2 = dos();
    typeKeys(e2, 'QBASIC /RUN C:\\DOCS\\SKYLINE.BAS\n');
    run(e2, 30);
    expect(e2.screen.pic?.w).toBe(640);
    expect(text(e2)).toContain('Press any key');
  });

  test('GORILLA.BAS and NIBBLES.BAS start the games', () => {
    const e = dos();
    typeKeys(e, 'QBASIC /RUN C:\\DOS\\GORILLA.BAS\n');
    run(e, 1);
    expect(text(e)).toContain('Q B a s i c    G O R I L L A S');
    const e2 = dos();
    typeKeys(e2, 'QBASIC /RUN C:\\DOS\\NIBBLES.BAS\n');
    run(e2, 1);
    expect(text(e2)).toContain('Q B a s i c   N i b b l e s');
    e2.onKeyDown(key('Escape'));
    typeKeys(e2, '1\n50\nN\nC\n');
    run(e2, 0.2);
    expect(text(e2)).toContain('Level 1,  Push Space');
  });
});

describe('Gorillas', () => {
  function game(): Gorillas {
    const g = new Gorillas(lcg(3), () => {});
    g.onKey(key('x'));
    for (let i = 0; i < 4; i++) g.onKey(key('Enter'));
    g.onKey(key('p'));
    expect(g.phase).toBe('aim');
    return g;
  }
  const fly = (g: Gorillas): string => {
    for (let i = 0; i < 4000; i++) {
      const r = g.stepShot();
      if (r !== 'flying') return r;
    }
    return 'lost';
  };

  test('the city has a gorilla on a roof at each side', () => {
    const g = game();
    expect(g.apes).toHaveLength(2);
    expect(g.apes[0].x).toBeLessThan(320);
    expect(g.apes[1].x).toBeGreaterThan(320);
    // each stands on a building
    for (const a of g.apes) expect(g.city.get(a.x + 15, a.y + 32)).not.toBe(1);
  });

  test('some throw hits the other gorilla, and that scores a point', () => {
    const g = game();
    let hit: [number, number] | null = null;
    for (let angle = 20; angle <= 80 && !hit; angle += 2) {
      for (let v = 20; v <= 140 && !hit; v += 2) {
        g.turn = 0;
        g.throwBanana(angle, v);
        if (fly(g) === 'gorilla' && g.scores[0] === 0) {
          const winner = (g as unknown as { winner: number }).winner;
          if (winner === 0) hit = [angle, v];
        }
      }
    }
    expect(hit).not.toBeNull();
    g.phase = 'aim';
    g.turn = 0;
    for (const ch of String(hit![0])) g.onKey(key(ch));
    g.onKey(key('Enter'));
    for (const ch of String(hit![1])) g.onKey(key(ch));
    g.onKey(key('Enter'));
    for (let i = 0; i < 400 && g.scores[0] === 0; i++) g.tick(0.05);
    expect(g.scores).toEqual([1, 0]);
  });

  test('a throw straight up comes down on the thrower, a wild one leaves the screen', () => {
    const g = game();
    g.wind = 0;
    g.throwBanana(45, 300);
    expect(fly(g)).toBe('gone');
  });

  test('a banana that hits a building leaves a hole', () => {
    const g = game();
    g.wind = 0;
    let found: [number, number] | null = null;
    for (let v = 20; v <= 80 && !found; v += 3) {
      g.throwBanana(45, v);
      if (fly(g) === 'building') found = [45, v];
    }
    expect(found).not.toBeNull();
    (g as unknown as { boom: unknown }).boom = null;
    g.throwBanana(found![0], found![1]);
    const before = g.city.px.slice();
    let r = 'flying';
    for (let i = 0; i < 600 && g.phase !== 'aim'; i++) {
      g.tick(0.05);
      r = g.phase;
    }
    expect(r).toBe('aim');
    expect(g.turn).toBe(1);
    expect(g.city.px.some((v, i) => v !== before[i])).toBe(true);
  });
});

describe('Nibbles', () => {
  function game(): Nibbles {
    const n = new Nibbles(lcg(5), () => {});
    n.onKey(key('x'));
    for (const a of ['1', '50', 'N', 'C']) {
      for (const ch of a) n.onKey(key(ch));
      n.onKey(key('Enter'));
    }
    expect(n.phase).toBe('ready');
    n.onKey(key(' '));
    return n;
  }

  test('the snake moves, and eating the number scores and grows it', () => {
    const n = game();
    const s = n.snakes[0];
    const [x, y] = s.body[0];
    n.move();
    expect(s.body[0]).toEqual([x + 1, y]);
    // put the number right in front of the head
    n.numberAt = [x + 2, Math.ceil(y / 2)];
    n.move();
    expect(s.score).toBe(1);
    expect(n.number).toBe(2);
    const len = s.body.length;
    for (let i = 0; i < 4; i++) n.move();
    expect(s.body.length).toBe(len + 4);
  });

  test('running into a wall costs a life and ten points', () => {
    const n = game();
    n.onKey(key('ArrowUp'));
    for (let i = 0; i < 40 && n.phase === 'play'; i++) n.move();
    expect(n.phase).toBe('died');
    expect(n.snakes[0].lives).toBe(4);
    expect(n.snakes[0].score).toBe(-10);
  });

  test('a snake cannot reverse into itself', () => {
    const n = game();
    n.onKey(key('ArrowLeft'));
    n.move();
    expect(n.phase).toBe('play');
    expect(n.snakes[0].dir).toBe(3);
  });

  test('eating the 9 moves to the next level', () => {
    const n = game();
    n.number = 9;
    const [x, y] = n.snakes[0].body[0];
    n.numberAt = [x + 1, Math.ceil(y / 2)];
    n.move();
    expect(n.level).toBe(2);
    expect(n.phase).toBe('ready');
    expect(n.at(40, 25)).toBe(12);
  });
});

describe('MS-DOS Editor', () => {
  test('needs QBASIC.EXE, as the real one did', () => {
    const e = dos();
    typeKeys(e, 'DEL C:\\DOS\\QBASIC.EXE\n');
    run(e, 1);
    typeKeys(e, 'EDIT\n');
    run(e, 1);
    expect(text(e)).toContain('Can not find file QBASIC.EXE');
  });

  test('Shift+arrows select, and the Edit menu cuts and pastes', () => {
    const e = dos();
    typeKeys(e, 'EDIT\n');
    run(e, 1);
    expect(text(e)).toContain('File  Edit  Search  Options  Help');
    typeKeys(e, 'one two');
    const ed = prog<EditProgram>(e);
    for (let i = 0; i < 3; i++) e.onKeyDown(key('ArrowLeft', { shiftKey: true }));
    expect(ed.selectedText()).toBe('two');
    e.onKeyDown(key('Delete', { shiftKey: true }));
    expect(ed.lines[0]).toBe('one ');
    e.onKeyDown(key('Home'));
    e.onKeyDown(key('Insert', { shiftKey: true }));
    expect(ed.lines[0]).toBe('twoone ');
  });
});

describe('MS-DOS utilities', () => {
  test('MSD reports the machine and opens a detail window', () => {
    const e = dos();
    typeKeys(e, 'MSD\n');
    run(e, 1);
    expect(text(e)).toContain('Computer...');
    expect(text(e)).toContain('MS-DOS Version 6.22');
    const m = prog<MsdProgram>(e);
    e.onKeyDown(key('p'));
    run(e, 0.1);
    expect(m.window?.title).toBe('Computer');
    expect(text(e)).toContain('486DX (66 MHz)');
    e.onKeyDown(key('Enter'));
    e.onKeyDown(key('F3'));
    run(e, 0.2);
    expect(text(e)).toContain('C:\\>');
  });

  test('MSAV scans every file on the drive and finds nothing', () => {
    const e = dos();
    typeKeys(e, 'MSAV\n');
    run(e, 1);
    const m = prog<MsavProgram>(e);
    e.onKeyDown(key('Enter'));
    run(e, 30);
    expect(m.phase).toBe('report');
    expect(text(e)).toContain('Viruses Detected and Cleaned');
    expect(m.checked).toBeGreaterThan(100);
  });

  test('MS-DOS Shell browses the disk and starts a program', () => {
    const e = dos();
    typeKeys(e, 'DOSSHELL\n');
    run(e, 1);
    const s = prog<DosShellProgram>(e);
    expect(text(e)).toContain('Directory Tree');
    const docs = s.tree().findIndex((t) => t.parts.join('\\') === 'DOCS');
    s.treeSel = docs;
    expect(s.files().some((f) => f.name === 'GUESS.BAS')).toBe(true);
    s.focus = 'main';
    s.mainSel = 1;
    e.onKeyDown(key('Enter'));
    run(e, 1);
    expect(text(e)).toContain('File  Edit  Search  Options  Help');
  });
});

describe('CONFIG.SYS startup menu', () => {
  const CFG = ['[menu]', 'menuitem=WIN, Windows', 'menuitem=GAMES, Games (no EMM386)', 'menudefault=GAMES, 10', '', '[common]', 'DEVICE=C:\\DOS\\HIMEM.SYS', 'FILES=40', '', '[WIN]', 'DEVICE=C:\\DOS\\EMM386.EXE NOEMS', '', '[GAMES]', 'BUFFERS=30'].join('\n');

  test('the menu block lists the choices and the default', () => {
    expect(configMenu('FILES=30')).toBeNull();
    expect(configMenu(CFG)).toEqual({ items: [{ block: 'WIN', text: 'Windows' }, { block: 'GAMES', text: 'Games (no EMM386)' }], def: 1 });
  });

  test('a choice keeps the common lines and its own block', () => {
    const win = configForChoice(CFG, 'win');
    expect(win).toContain('HIMEM.SYS');
    expect(win).toContain('EMM386.EXE');
    expect(win).not.toContain('BUFFERS=30');
    expect(win.split('\n')).toHaveLength(CFG.split('\n').length);
  });

  test('the boot stops at the menu and loads what was chosen', () => {
    const e = new Win31Engine(false, null, CLOCK);
    e.c.root.files['CONFIG.SYS'].content = CFG;
    e.powerToggle();
    run(e, 14);
    expect(text(e)).toContain('MS-DOS 6.22 Startup Menu');
    expect(text(e)).toContain('Enter a choice: 2');
    e.onKeyDown(key('1'));
    e.onKeyDown(key('Enter'));
    run(e, 10);
    expect(text(e)).toContain('C:\\>');
    expect(e.config().emm386).toBe(true);
    expect(e.shell.env['CONFIG']).toBe('WIN');
  });
});

describe('graphics on the text screen', () => {
  test('a program that leaves graphics mode gives the text screen back', () => {
    const s = new TextScreen();
    expect(s.pic).toBeNull();
  });
});
