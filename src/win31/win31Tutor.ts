/** The Windows Tutorial (WINTUTOR.EXE): a mouse lesson that checks each action, card practice, and three pages on windows. */
import { bevel, C, drawButton, Gfx, inRect, Rect, rectOutline, theme, tw, wrapText } from './win31Gfx';
import { CARD_H, CARD_W, faceBitmap } from './win31Sol';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, MouseEv } from './win31Wm';

type Step = 'intro' | 'move' | 'click' | 'double' | 'drag' | 'mouseDone' | 'win1' | 'win2' | 'win3' | 'end';

const TEXT: Record<Step, [string, string]> = {
  intro: ['Windows Tutorial', 'This Tutorial has two lessons.\n\nIf you want to learn how to use the mouse, or would like a refresher, type M.\n\nIf you are already at home with the mouse, type W to begin the Windows Basics lesson.\n\nTo leave the Tutorial at any time, press ESC.'],
  move: ['Moving the Mouse Pointer', 'Slide the mouse across the desk. The arrow on the screen, the pointer, moves the same way.\n\nMove the pointer until its tip is inside the box.'],
  click: ['Clicking', 'To click, point at something, then press and release the left mouse button once.\n\nClick the button below.'],
  double: ['Double-Clicking', 'To double-click, press and release the left mouse button twice, quickly, without moving the mouse.\n\nDouble-click the icon below to open it.'],
  drag: ['Dragging', 'To drag, point at something, hold the left mouse button down, move the mouse, and let go.\n\nDrag the ace onto the empty outline, just as you will in Solitaire.'],
  mouseDone: ['Well Done', 'You can move, click, double-click and drag. That is everything the mouse does in Windows.\n\nType W to go on to Windows Basics, or press ESC to leave the Tutorial.'],
  win1: ['The Parts of a Window', 'Everything in Windows happens inside a window like the one drawn here.\n\nDrag the title bar to move a window. Drag a border or corner to change its size. The arrows at the right of the title bar shrink the window to an icon or enlarge it to fill the screen.\n\nPress ENTER to continue.'],
  win2: ['Menus and Dialog Boxes', 'Click a name on the menu bar to open its menu, then click a command. A command followed by three dots opens a dialog box, which asks for more information.\n\nIn a dialog box, a check box turns one option on or off, and only one option button in a group can be selected. OK carries out the command; Cancel forgets it.\n\nPress ENTER to continue.'],
  win3: ['Program Manager', 'Program Manager holds your applications in groups. Double-click a group icon to open it, and double-click a program icon to start the program.\n\nTo switch between running programs, click the window you want, or press CTRL+ESC for the Task List.\n\nTo leave Windows, choose Exit Windows from Program Manager\u2019s File menu.\n\nPress ENTER to continue.'],
  end: ['End of the Tutorial', 'You have finished the Tutorial. To practise, play a game of Solitaire: it uses every mouse action you have learned.\n\nPress ESC to return to Program Manager.'],
};

const ACE = { r: 1, s: 3, up: true };

export class Tutorial implements Content {
  public frame: Frame;
  public step: Step = 'intro';
  private pressed = false;
  private opened = false;
  private card: { x: number; y: number; dx: number; dy: number; held: boolean } = { x: 0, y: 0, dx: 0, dy: 0, held: false };
  private wait = 0;

  constructor(private ui: Desktop) {
    this.frame = new Frame(this, { title: 'Windows Tutorial', icon: 'tutor', state: 'max', resizable: false, canMin: false, canMax: false });
  }

  public go(s: Step): void {
    this.step = s;
    this.pressed = false;
    this.opened = false;
    this.wait = 0;
    this.card = { x: 0, y: 0, dx: 0, dy: 0, held: false };
    this.ui.invalidate();
  }

  /** Where the thing to act on is, for the current step. */
  public target(r: Rect): Rect {
    const cx = r.x + Math.floor(r.w / 2);
    const y = r.y + 250;
    switch (this.step) {
      case 'move':
        return { x: cx - 50, y, w: 100, h: 70 };
      case 'click':
        return { x: cx - 60, y: y + 10, w: 120, h: 30 };
      case 'double':
        return { x: cx - 16, y: y + 10, w: 32, h: 32 };
      case 'drag':
        return { x: cx + 60, y, w: CARD_W, h: CARD_H };
      default:
        return { x: 0, y: 0, w: 0, h: 0 };
    }
  }

  private cardHome(r: Rect): Rect {
    return { x: r.x + Math.floor(r.w / 2) - 130, y: r.y + 250, w: CARD_W, h: CARD_H };
  }

  public tick(dt: number): void {
    if (this.step === 'double' && this.opened) {
      this.wait += dt;
      if (this.wait > 1.2) this.go('drag');
    }
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, C.teal);
    const [title, text] = TEXT[this.step];
    const bx = r.x + 60;
    const bw = r.w - 120;
    const lines = wrapText(text, bw - 40, 'sys');
    const bh = 60 + lines.length * 17;
    g.fill(bx + 6, r.y + 36, bw, bh, C.black);
    g.fill(bx, r.y + 30, bw, bh, C.white);
    rectOutline(g, bx, r.y + 30, bw, bh, C.black);
    g.fill(bx + 1, r.y + 31, bw - 2, 26, C.navy);
    g.text(bx + Math.floor((bw - tw(title)) / 2), r.y + 36, title, C.white);
    lines.forEach((ln, i) => g.text(bx + 20, r.y + 70 + i * 17, ln, C.black));
    const t = this.target(r);
    if (this.step === 'move') {
      g.fill(t.x, t.y, t.w, t.h, C.yellow);
      rectOutline(g, t.x, t.y, t.w, t.h, C.black);
    } else if (this.step === 'click') {
      drawButton(g, t, 'Click here', { pressed: this.pressed, def: true });
    } else if (this.step === 'double') {
      if (this.opened) {
        g.fill(t.x - 70, t.y - 20, 172, 96, C.white);
        rectOutline(g, t.x - 70, t.y - 20, 172, 96, C.black);
        g.fill(t.x - 69, t.y - 19, 170, 18, C.navy);
        g.text(t.x - 40, t.y - 18, 'Opened!', C.white);
        g.text(t.x - 54, t.y + 22, 'That is a double-click.', C.black, 'sans');
      } else {
        g.icon(t.x, t.y, 'notepad');
        g.text(t.x + 16 - Math.floor(tw('Notepad', 'sans') / 2), t.y + 36, 'Notepad', C.white, 'sans');
      }
    } else if (this.step === 'drag') {
      g.dotted(t.x, t.y, t.w, t.h, C.white);
      g.dotted(t.x + 1, t.y + 1, t.w - 2, t.h - 2, C.white);
      const home = this.cardHome(r);
      g.blit(faceBitmap(ACE), this.card.held ? r.x + this.card.x - this.card.dx : home.x, this.card.held ? r.y + this.card.y - this.card.dy : home.y);
    } else if (this.step === 'win1') this.drawWindowDiagram(g, r);
    else if (this.step === 'win2') this.drawDialogDiagram(g, r);
  }

  private drawWindowDiagram(g: Gfx, r: Rect): void {
    const x = r.x + 190;
    const y = r.y + 250;
    const w = 240;
    const h = 130;
    g.fill(x, y, w, h, theme.face);
    rectOutline(g, x, y, w, h, C.black);
    g.fill(x + 4, y + 4, w - 8, 18, C.navy);
    g.fill(x + 4, y + 4, 18, 18, theme.face);
    g.fill(x + 7, y + 12, 12, 3, C.black);
    for (const k of [0, 1]) {
      const bx = x + w - 4 - 18 * (k + 1);
      g.fill(bx, y + 4, 18, 18, theme.face);
      bevel(g, bx, y + 4, 18, 18, true);
      for (let i = 0; i < 4; i++) g.fill(bx + 8 - (k ? 3 - i : i), y + 10 + i, k ? 7 - i * 2 : 1 + i * 2, 1, C.black);
    }
    g.text(x + 90, y + 5, 'Notepad', C.white);
    g.fill(x + 4, y + 23, w - 8, 18, C.white);
    g.text(x + 10, y + 24, 'File   Edit   Search', C.black);
    g.fill(x + 4, y + 42, w - 24, h - 46, C.white);
    g.checker(x + w - 20, y + 42, 16, h - 46, theme.face, C.white);
    const label = (text: string, lx: number, ly: number, tx: number, ty: number) => {
      g.text(lx, ly, text, C.white, 'sans');
      g.line(lx + (lx < x ? tw(text, 'sans') + 2 : -2), ly + 7, tx, ty, C.white);
    };
    label('Control-menu box', r.x + 60, y - 14, x + 12, y + 12);
    label('Title bar', r.x + 100, y + 30, x + 80, y + 14);
    label('Menu bar', r.x + 100, y + 60, x + 30, y + 32);
    label('Window border', r.x + 76, y + 110, x + 1, y + 100);
    label('Minimize and Maximize buttons', x + w + 24, y - 14, x + w - 22, y + 12);
    label('Scroll bar', x + w + 40, y + 70, x + w - 12, y + 80);
  }

  private drawDialogDiagram(g: Gfx, r: Rect): void {
    const x = r.x + 200;
    const y = r.y + 270;
    g.fill(x, y, 240, 110, theme.face);
    rectOutline(g, x, y, 240, 110, C.navy);
    rectOutline(g, x + 1, y + 1, 238, 108, C.navy);
    g.fill(x + 4, y + 4, 232, 18, C.navy);
    g.text(x + 100, y + 5, 'Find', C.white);
    rectOutline(g, x + 14, y + 34, 12, 12, C.black);
    g.line(x + 15, y + 35, x + 24, y + 44, C.black);
    g.line(x + 24, y + 35, x + 15, y + 44, C.black);
    g.text(x + 32, y + 32, 'Match Case', C.black);
    for (const [i, name] of [[0, 'Up'], [1, 'Down']] as Array<[number, string]>) {
      rectOutline(g, x + 14, y + 56 + i * 20, 12, 12, C.black);
      if (i === 1) g.fill(x + 17, y + 79, 6, 6, C.black);
      g.text(x + 32, y + 54 + i * 20, name, C.black);
    }
    drawButton(g, { x: x + 150, y: y + 34, w: 76, h: 24 }, 'OK', { def: true });
    drawButton(g, { x: x + 150, y: y + 64, w: 76, h: 24 }, 'Cancel');
  }

  public onHover(x: number, y: number, r: Rect): void {
    if (this.step === 'move' && inRect(this.target(r), x, y)) this.go('click');
  }

  public onMouse(ev: MouseEv): void {
    const r = ev.r;
    const t = this.target(r);
    this.ui.invalidate();
    if (this.step === 'move') {
      if (inRect(t, ev.x, ev.y)) this.go('click');
    } else if (this.step === 'click') {
      if (ev.kind === 'down' || ev.kind === 'dbl') this.pressed = inRect(t, ev.x, ev.y);
      else if (ev.kind === 'up') {
        const ok = this.pressed && inRect(t, ev.x, ev.y);
        this.pressed = false;
        if (ok) this.go('double');
      }
    } else if (this.step === 'double') {
      if (ev.kind === 'dbl' && inRect({ x: t.x - 10, y: t.y - 4, w: 52, h: 54 }, ev.x, ev.y)) {
        this.opened = true;
        this.ui.sys.sound('click');
      }
    } else if (this.step === 'drag') {
      const home = this.cardHome(r);
      if ((ev.kind === 'down' || ev.kind === 'dbl') && inRect(home, ev.x, ev.y)) this.card = { x: ev.x - r.x, y: ev.y - r.y, dx: ev.x - home.x, dy: ev.y - home.y, held: true };
      else if (ev.kind === 'move' && this.card.held) Object.assign(this.card, { x: ev.x - r.x, y: ev.y - r.y });
      else if (ev.kind === 'up' && this.card.held) {
        const cx = ev.x - this.card.dx + CARD_W / 2;
        const cy = ev.y - this.card.dy + CARD_H / 2;
        this.card.held = false;
        if (inRect(t, cx, cy)) this.go('mouseDone');
      }
    }
  }

  public wantsEscape(): boolean {
    return true;
  }

  public onKey(e: KeyLike): boolean {
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') this.ui.host.close(this.frame);
    else if (k === 'm' && (this.step === 'intro' || this.step === 'end')) this.go('move');
    else if (k === 'w' && (this.step === 'intro' || this.step === 'mouseDone')) this.go('win1');
    else if (e.key === 'Enter' && this.step === 'win1') this.go('win2');
    else if (e.key === 'Enter' && this.step === 'win2') this.go('win3');
    else if (e.key === 'Enter' && this.step === 'win3') this.go('end');
    else return false;
    return true;
  }
}
