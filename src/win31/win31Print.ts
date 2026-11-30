/** Printing: the "Printing" box every program shows, the Print Manager queue, and the printer that is not there. */
import { Dialog, msgBox } from './win31Dialog';
import type { Desktop } from './win31Wm';

export interface PrintJob {
  /** "Write - LETTER.WRI" */
  title: string;
  kb: number;
  sent: Date;
  /** Percent sent to the printer. */
  done: number;
}

export interface Spooler {
  jobs: PrintJob[];
  paused: boolean;
  stalled: boolean;
  /** Seconds the first job has waited for the printer to answer. */
  wait: number;
}

const spoolers = new WeakMap<Desktop, Spooler>();

export function spooler(ui: Desktop): Spooler {
  let s = spoolers.get(ui);
  if (!s) {
    s = { jobs: [], paused: false, stalled: false, wait: 0 };
    spoolers.set(ui, s);
  }
  return s;
}

/** "HP LaserJet III on LPT1:" from WIN.INI, or '' when no default printer is installed. */
export function defaultPrinter(ui: Desktop): string {
  const [name, , port] = ui.profile('WIN.INI', 'windows', 'device', '').split(',');
  return name ? `${name} on ${port ?? 'LPT1:'}` : '';
}

/** File > Print in any program: shows the progress box, then hands the pages to Print Manager. */
export function printDocument(ui: Desktop, app: string, doc: string, kb: number): void {
  const printer = defaultPrinter(ui);
  if (!printer) {
    msgBox(ui, app, 'No default printer.  Use Control Panel to install and select a default printer.', 'excl', ['OK']);
    return;
  }
  let t = 0;
  const d = new Dialog(ui, {
    title: app,
    w: 300,
    h: 110,
    ctls: [
      { t: 'label', x: 20, y: 14, text: `Printing\n\n${doc}\non the ${printer}`, plain: true },
      { t: 'button', id: 'cancel', x: 110, y: 78, w: 80, h: 24, text: 'Cancel', def: true, cancel: true },
    ],
    onCmd: (_id, dlg) => dlg.close(),
    onTick: (dt, dlg) => {
      t += dt;
      if (t < 1.4) return;
      dlg.close();
      ui.sys.sound('hdd_seek');
      spooler(ui).jobs.push({ title: `${app} - ${doc}`, kb: Math.max(1, Math.round(kb)), sent: ui.sys.now(), done: 0 });
    },
  });
  void d;
}

/** Runs the queue. Nothing is plugged into LPT1 in the museum, so the first job waits, then Windows complains. */
export function tickSpooler(ui: Desktop, dt: number): void {
  const s = spooler(ui);
  if (!s.jobs.length) {
    s.stalled = false;
    s.wait = 0;
    return;
  }
  if (s.paused || s.stalled) return;
  s.wait += dt;
  const timeout = Number(ui.profile('WIN.INI', 'windows', 'DeviceNotSelectedTimeout', '15')) || 15;
  if (s.wait < timeout) return;
  s.stalled = true;
  s.wait = 0;
  ui.invalidate();
  const port = defaultPrinter(ui).split(' on ')[1] ?? 'LPT1:';
  msgBox(
    ui,
    'Print Manager',
    `The printer on ${port.replace(':', '')} is offline or not selected.`,
    'excl',
    ['Retry', 'Cancel'],
    (b) => {
      if (b === 'Retry') s.stalled = false;
    },
    null
  );
}
