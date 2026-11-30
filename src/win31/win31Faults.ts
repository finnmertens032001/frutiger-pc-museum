/** What went wrong on a Windows 3.1 PC: General Protection Faults, application errors, programs that stop responding, and running out of memory. */
import { Dialog, msgBox } from './win31Dialog';
import { Desktop, Frame, WINDIR } from './win31Wm';

const MODULES = ['USER.EXE', 'GDI.EXE', 'KRNL386.EXE', 'MMSYSTEM.DLL', 'COMMDLG.DLL'];

const hex4 = (n: number): string => Math.floor(n).toString(16).toUpperCase().padStart(4, '0');

/** The program a fault lands on: the active one, never Program Manager unless nothing else is running. */
export function victim(ui: Desktop): Frame | null {
  const tasks = ui.tasks().filter((f) => !f.dialog || f.task);
  return tasks.find((f) => f !== ui.shellFrame) ?? ui.shellFrame ?? null;
}

const exeOf = (f: Frame): string => (f.exe || 'PROGRAM.EXE').replace(/\.EXE$/, '');

function watson(ui: Desktop, f: Frame, text: string): void {
  // Dr. Watson, when it is running, writes what it saw to its log
  if (!ui.host.frames.some((x) => x.exe === 'DRWATSON.EXE')) return;
  const path = `${WINDIR}\\DRWATSON.LOG`;
  const now = ui.sys.now();
  const stamp = `${now.toDateString()} ${now.toTimeString().slice(0, 8)}`;
  const entry = ['', `Start Dr. Watson Report - ${stamp}`, `Dr. Watson 0.80 Failure Report - ${stamp}`, `${exeOf(f)} had a 'Exceed Segment Bounds (13)' fault at ${text}`, '$tag$' + exeOf(f) + '$Exceed Segment Bounds (13)$' + text, '', 'System Info', 'Windows version 3.10', 'Retail build', 'Windows Build 3.1', 'CPU 80486 with 80x87', 'Enhanced mode', `${ui.freeMemKb()}Kb free memory`, `${ui.freeResources()}% free system resources`, '', `Stop Dr. Watson Report - ${stamp}`].join('\n');
  ui.writeFile(path, (ui.readFile(path) ?? '') + entry + '\n');
}

/** "<PROGRAM> caused a General Protection Fault in module <MODULE> at 0001:1234." Close ends the program. */
export function gpf(ui: Desktop, rnd: () => number, f: Frame | null = victim(ui)): Dialog | null {
  if (!f) return null;
  const module = rnd() < 0.4 ? f.exe || 'USER.EXE' : MODULES[Math.floor(rnd() * MODULES.length)];
  const at = `${hex4(1 + rnd() * 30)}:${hex4(rnd() * 65535)}`;
  ui.sys.sound('chord');
  watson(ui, f, `${module} ${at}`);
  const d = msgBox(ui, 'Application Error', `${exeOf(f)} caused a General Protection Fault in module ${module} at ${at}.`, 'stop', ['Close'], () => ui.kill(f), null);
  d.frame.title = exeOf(f);
  return d;
}

/** The older "Unrecoverable Application Error". */
export function uae(ui: Desktop, f: Frame | null = victim(ui)): Dialog | null {
  if (!f) return null;
  ui.sys.sound('chord');
  return msgBox(ui, 'Application Error', `${exeOf(f)} has caused an error in Windows.\nUnrecoverable Application Error.\n\nTerminating current application.`, 'stop', ['OK'], () => ui.kill(f), null);
}

/** The program stops answering; in Windows 3.1 that freezes everything until Ctrl+Alt+Del. */
export function hang(ui: Desktop, f: Frame | null = victim(ui)): void {
  if (!f || f === ui.shellFrame) return;
  ui.hung = f;
  ui.invalidate();
}

export function outOfMemory(ui: Desktop): Dialog {
  ui.sys.sound('chord');
  return msgBox(ui, 'Application Execution Error', 'Insufficient memory to run this application.\n\nQuit one or more Windows applications and then try again.', 'stop', ['OK'], undefined, null);
}

/** The service menu: sets off each kind of failure on purpose. */
export function faultMenu(ui: Desktop, rnd: () => number, random: boolean, setRandom: (on: boolean) => void): Dialog {
  const d = new Dialog(ui, {
    title: 'Service Menu',
    w: 330,
    h: 206,
    owner: null,
    ctls: [
      { t: 'label', x: 12, y: 10, text: 'Cause a failure in the program on top:', plain: true },
      { t: 'button', id: 'gpf', x: 20, y: 32, w: 290, h: 24, text: '&General Protection Fault', def: true },
      { t: 'button', id: 'uae', x: 20, y: 60, w: 290, h: 24, text: '&Unrecoverable Application Error' },
      { t: 'button', id: 'hang', x: 20, y: 88, w: 290, h: 24, text: '&Stop responding (then press Ctrl+Alt+Del)' },
      { t: 'button', id: 'mem', x: 20, y: 116, w: 290, h: 24, text: '&Out of memory' },
      { t: 'check', id: 'random', x: 20, y: 150, text: '&Let failures happen by themselves now and then', on: random },
      { t: 'button', id: 'cancel', x: 125, y: 174, w: 80, h: 24, text: 'Close', cancel: true },
    ],
    onCmd: (id) => {
      if (id === 'random') {
        setRandom(d.checked('random'));
        return;
      }
      if (!['gpf', 'uae', 'hang', 'mem', 'cancel'].includes(id)) return;
      d.close();
      if (id === 'gpf') gpf(ui, rnd);
      else if (id === 'uae') uae(ui);
      else if (id === 'hang') hang(ui);
      else if (id === 'mem') outOfMemory(ui);
    },
  });
  return d;
}
