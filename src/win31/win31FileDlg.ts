import { Dialog, msgBox } from './win31Dialog';
import { joinPath, parsePath, pathOf } from './win31Fs';
import { matchWild } from './win31Vfs';
import type { Desktop } from './win31Wm';

export interface FileDialogOptions {
  title: string;
  /** Save As: the file may be new, and an existing one asks before it is replaced. */
  save?: boolean;
  /** [description, pattern] pairs for List Files of Type, e.g. ['Text Files (*.TXT)', '*.TXT'] */
  filters: Array<[string, string]>;
  dir?: string;
  name?: string;
  onOk: (path: string) => void;
}

const DRIVES = ['A', 'C', 'D'];

/** The Windows 3.1 Open / Save As dialog: file list, directory list, file type and drive. */
export function fileDialog(ui: Desktop, o: FileDialogOptions): Dialog {
  let loc = parsePath(o.dir ?? 'C:\\WINDOWS') ?? { drive: 'C', parts: ['WINDOWS'] };
  if (!ui.fs.dir(pathOf(loc.drive, loc.parts))) loc = { drive: 'C', parts: [] };
  let pattern = o.filters[0]?.[1] ?? '*.*';
  let dirPaths: string[] = [];

  const d = new Dialog(ui, {
    title: o.title,
    w: 424,
    h: 250,
    focus: 'name',
    ctls: [
      { t: 'label', x: 10, y: 8, text: 'File &Name:' },
      { t: 'edit', id: 'name', x: 10, y: 26, w: 156, value: o.name ?? pattern.toLowerCase(), max: 80 },
      { t: 'list', id: 'files', x: 10, y: 54, w: 156, h: 132, items: [], sel: -1, top: 0 },
      { t: 'label', x: 180, y: 8, text: '&Directories:' },
      { t: 'label', id: 'path', x: 180, y: 28, text: '', plain: true },
      { t: 'list', id: 'dirs', x: 180, y: 54, w: 156, h: 132, items: [], sel: 0, top: 0 },
      { t: 'label', x: 10, y: 196, text: 'List Files of &Type:' },
      { t: 'combo', id: 'type', x: 10, y: 214, w: 156, items: o.filters.map((f) => f[0]), sel: 0 },
      { t: 'label', x: 180, y: 196, text: 'Dri&ves:' },
      { t: 'combo', id: 'drive', x: 180, y: 214, w: 156, items: [], sel: 0 },
      { t: 'button', id: 'ok', x: 348, y: 26, w: 66, h: 24, text: 'OK', def: true },
      { t: 'button', id: 'cancel', x: 348, y: 56, w: 66, h: 24, text: 'Cancel', cancel: true },
    ],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      else if (id === 'files') {
        const c = d.ctl('files');
        const name = (c.items ?? [])[c.sel ?? -1];
        if (name) d.ctl('name').value = name;
      } else if (id === 'type') {
        pattern = o.filters[d.selected('type')]?.[1] ?? '*.*';
        d.ctl('name').value = pattern.toLowerCase();
        refresh();
      } else if (id === 'drive') {
        const drive = DRIVES[d.selected('drive')] ?? 'C';
        const err = ui.fs.driveError(drive);
        if (err) {
          msgBox(ui, o.title, err, 'excl', ['OK']);
          d.ctl('drive').sel = DRIVES.indexOf(loc.drive);
        } else {
          loc = { drive, parts: [] };
          refresh();
        }
      } else if (id === 'ok') {
        accept();
      }
    },
  });

  function refresh(): void {
    const here = pathOf(loc.drive, loc.parts);
    const dir = ui.fs.dir(here);
    d.ctl('path').text = here.toLowerCase();
    const files = d.ctl('files');
    files.items = Object.keys(dir?.files ?? {})
      .filter((n) => pattern.split(';').some((p) => matchWild(p.trim(), n, false)) && !/[HS]/.test(dir?.files[n].attr ?? ''))
      .sort()
      .map((n) => n.toLowerCase());
    files.sel = -1;
    files.top = 0;
    // the chain down to this directory, then what is inside it
    const chain = [`${loc.drive.toLowerCase()}:\\`, ...loc.parts.map((p, i) => `${' '.repeat((i + 1) * 2)}${p.toLowerCase()}`)];
    const subs = Object.keys(dir?.dirs ?? {}).sort();
    dirPaths = [pathOf(loc.drive, []), ...loc.parts.map((_, i) => pathOf(loc.drive, loc.parts.slice(0, i + 1))), ...subs.map((s) => joinPath(here, s))];
    const dirs = d.ctl('dirs');
    dirs.items = [...chain, ...subs.map((s) => `${' '.repeat((loc.parts.length + 1) * 2)}${s.toLowerCase()}`)];
    dirs.sel = loc.parts.length;
    dirs.top = Math.max(0, loc.parts.length - 2);
    const drv = d.ctl('drive');
    drv.items = DRIVES.map((x) => {
      const v = ui.fs.vol(x);
      return `${x.toLowerCase()}: ${v?.label.toLowerCase() ?? ''}`.trim();
    });
    drv.sel = DRIVES.indexOf(loc.drive);
    ui.invalidate();
  }

  function accept(): void {
    // Enter on the directory list opens the highlighted directory
    if (d.spec.ctls[d.focus]?.id === 'dirs') {
      const p = parsePath(dirPaths[d.selected('dirs')] ?? '');
      if (p) {
        loc = p;
        refresh();
      }
      return;
    }
    const typed = d.text('name');
    if (!typed) return;
    if (/[*?]/.test(typed)) {
      pattern = typed.toUpperCase();
      refresh();
      return;
    }
    const here = pathOf(loc.drive, loc.parts);
    let full = /^[A-Za-z]:/.test(typed) ? typed.toUpperCase() : typed.startsWith('\\') ? `${loc.drive}:${typed.toUpperCase()}` : joinPath(here, typed.toUpperCase());
    const asDir = parsePath(full);
    if (asDir && ui.fs.isDir(full)) {
      loc = asDir;
      d.ctl('name').value = pattern.toLowerCase();
      refresh();
      return;
    }
    const leaf = full.slice(full.lastIndexOf('\\') + 1);
    const ext = /\*\.([A-Z0-9]{1,3})$/.exec(pattern.split(';')[0] ?? '');
    if (!leaf.includes('.') && ext) full += `.${ext[1]}`;
    if (!ui.fs.isDir(full.slice(0, full.lastIndexOf('\\')) || `${loc.drive}:\\`)) {
      msgBox(ui, o.title, `${full}\nPath does not exist.\n\nPlease verify that the correct path is given.`, 'excl', ['OK']);
      return;
    }
    const exists = !!ui.fs.file(full);
    const done = () => {
      d.close();
      o.onOk(full);
    };
    if (o.save) {
      if (exists) msgBox(ui, o.title, `${full}\nThis file already exists.\n\nReplace existing file?`, 'excl', ['Yes', 'No'], (b) => b === 'Yes' && done());
      else done();
    } else if (!exists) {
      msgBox(ui, o.title, `${full}\nCannot find this file.\n\nPlease verify that the correct path and filename are given.`, 'excl', ['OK']);
    } else {
      done();
    }
  }

  refresh();
  return d;
}
