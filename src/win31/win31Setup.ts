/** Windows Setup (SETUP.EXE): the hardware Windows is set up for, adding MS-DOS programs to Program Manager, and removing components. */
import { aboutBox, Ctl, Dialog, msgBox } from './win31Dialog';
import { C, Gfx, Rect, theme } from './win31Gfx';
import { parseGroup, PmItem, serializeGroup } from './win31Progman';
import { Content, Desktop, Frame, Menu, WINDIR } from './win31Wm';

const SETTINGS: Array<[string, string, string[]]> = [
  ['Display', 'VGA', ['VGA', 'EGA', '8514/a', 'Super VGA (800x600, 16 colors)', 'VGA with Monochrome display']],
  ['Keyboard', 'Enhanced 101 or 102 key US and Non US keyboards', ['Enhanced 101 or 102 key US and Non US keyboards', 'AT&T \u2018301\u2019 keyboard', 'Olivetti 83 key keyboard']],
  ['Mouse', 'Microsoft, or IBM PS/2', ['Microsoft, or IBM PS/2', 'Logitech', 'Mouse Systems serial mouse on COM2', 'No mouse or other pointing device']],
  ['Network', 'No Network Installed', ['No Network Installed', 'Microsoft LAN Manager (version 2.1 Enhanced)', 'Novell NetWare (shell versions 3.26 and above)']],
];

/** MS-DOS programs Setup knows how to make an icon for, when it finds them on the hard disk. */
const KNOWN_APPS: Array<[string, string, string]> = [
  ['EDIT.COM', 'MS-DOS Editor', 'dos'],
  ['QBASIC.EXE', 'Microsoft QBasic', 'dos'],
  ['MSD.EXE', 'Microsoft Diagnostics', 'dos'],
  ['DOSSHELL.EXE', 'MS-DOS Shell', 'dos'],
  ['MSAV.EXE', 'Microsoft Anti-Virus', 'dos'],
];

export interface Component {
  name: string;
  disk: number;
  /** File names in the Windows directory (wildcards allowed). */
  files: RegExp;
}

export const COMPONENTS: Component[] = [
  { name: 'Readme Files', disk: 5, files: /^README\.WRI$/ },
  { name: 'Accessories', disk: 4, files: /^(WRITE|PBRUSH|TERMINAL|NOTEPAD|RECORDER|CARDFILE|CALENDAR|CALC|CLOCK|PACKAGER|CHARMAP|MPLAYER|SOUNDREC)\.(EXE|HLP|DLL)$/ },
  { name: 'Games', disk: 4, files: /^(SOL|WINMINE)\.(EXE|HLP)$/ },
  { name: 'Wallpapers, Misc.', disk: 5, files: /\.(BMP|WAV|MID)$/ },
];

export class WinSetup implements Content {
  public frame: Frame;

  constructor(private ui: Desktop) {
    this.frame = new Frame(this, { title: 'Windows Setup', icon: 'setup', x: 110, y: 120, w: 440, h: 140, resizable: false, canMax: false });
  }

  public menus(): Menu[] {
    return [
      {
        label: '&Options',
        items: [
          { label: '&Change System Settings...', id: 'change' },
          { label: '&Set Up Applications...', id: 'apps' },
          { label: '&Add/Remove Windows Components...', id: 'components' },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      { label: '&Help', items: [{ label: '&About Setup...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    if (id === 'change') this.changeDialog();
    else if (id === 'apps') this.appsDialog();
    else if (id === 'components') this.componentsDialog();
    else if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'about') aboutBox(this.ui, 'Setup', 'setup');
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.window);
    SETTINGS.forEach(([name, value], i) => {
      g.text(r.x + 14, r.y + 12 + i * 20, `${name}:`, C.black);
      g.text(r.x + 100, r.y + 12 + i * 20, value, C.black);
    });
  }

  /** Setup wants one of the Windows installation disks. The museum has none, so it can only ask. */
  public askForDisk(n: number, then: () => void): void {
    const d = new Dialog(this.ui, {
      title: 'Windows Setup',
      w: 460,
      h: 126,
      focus: 'path',
      ctls: [
        { t: 'label', x: 14, y: 10, text: `Please insert the following disk:\nMicrosoft Windows 3.1 Disk #${n}`, plain: true },
        { t: 'label', x: 14, y: 54, text: 'If the files on this disk can be found at another\nlocation, type its drive or directory below.', plain: true },
        { t: 'edit', id: 'path', x: 14, y: 94, w: 300, value: 'A:\\', max: 60, selAll: true },
        { t: 'button', id: 'ok', x: 380, y: 10, w: 70, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 380, y: 40, w: 70, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const where = this.ui.fullPath(d.text('path') || 'A:\\');
        const err = this.ui.fs.driveError(where[0]);
        const found = !err && this.ui.fs.exists(`${where.replace(/\\$/, '')}\\DISK${n}`);
        if (found) {
          d.close();
          then();
          return;
        }
        msgBox(this.ui, 'Windows Setup', err ?? `Setup cannot find Microsoft Windows 3.1 Disk #${n} in ${where}.\n\nMake sure the correct disk is in the drive.`, 'excl', ['OK']);
      },
    });
  }

  private changeDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Change System Settings',
      w: 440,
      h: 136,
      focus: 's0',
      ctls: [
        ...SETTINGS.flatMap(([name, , options], i): Ctl[] => [
          { t: 'label', x: 10, y: 15 + i * 28, text: `&${name}:` },
          { t: 'combo', id: `s${i}`, x: 84, y: 12 + i * 28, w: 270, items: options, sel: 0 },
        ]),
        { t: 'button', id: 'ok', x: 366, y: 10, w: 64, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 366, y: 40, w: 64, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const changed = SETTINGS.findIndex((_, i) => d.selected(`s${i}`) > 0);
        d.close();
        // a different driver has to come from the installation disks
        if (changed >= 0) this.askForDisk(changed === 0 ? 2 : 1, () => undefined);
      },
    });
  }

  /** MS-DOS programs on the hard disk that have no icon in Program Manager yet. */
  public findApps(): Array<[string, string, string]> {
    const out: Array<[string, string, string]> = [];
    for (const dir of ['C:\\DOS', 'C:\\', WINDIR]) {
      for (const [file, title, icon] of KNOWN_APPS) {
        const path = `${dir.replace(/\\$/, '')}\\${file}`;
        if (this.ui.fileExists(path) && !out.some((o) => o[1] === title)) out.push([path, title, icon]);
      }
    }
    return out;
  }

  public addToGroup(apps: Array<[string, string, string]>): number {
    const file = `${WINDIR}\\APPLICAT.GRP`;
    const data = parseGroup(this.ui.readFile(file) ?? '') ?? { title: 'Applications', rect: [104, 104, 300, 150] as [number, number, number, number], state: 'min' as const, items: [] };
    let added = 0;
    for (const [path, title, icon] of apps) {
      if (data.items.some((i) => i.title === title)) continue;
      const n = data.items.length;
      const item: PmItem = { title, cmd: path, dir: '', icon, x: 16 + (n % 3) * 76, y: 8 + Math.floor(n / 3) * 72, min: false, hot: '' };
      data.items.push(item);
      added++;
    }
    if (added) this.ui.writeFile(file, serializeGroup(data));
    return added;
  }

  private appsDialog(): void {
    const found = this.findApps();
    const d = new Dialog(this.ui, {
      title: 'Set Up Applications',
      w: 400,
      h: 190,
      focus: 'list',
      ctls: [
        { t: 'label', x: 10, y: 8, text: found.length ? 'Setup found these applications on drive C:.\nSelect the ones to add to the Applications group.' : 'Setup did not find any applications it recognizes\non drive C:.', plain: true },
        { t: 'list', id: 'list', x: 10, y: 48, w: 290, h: 100, items: found.map((f) => f[1]), sel: found.length ? 0 : -1, top: 0 },
        { t: 'button', id: 'add', x: 312, y: 48, w: 78, h: 24, text: '&Add ->', def: true, grayed: !found.length },
        { t: 'button', id: 'all', x: 312, y: 78, w: 78, h: 24, text: 'Add A&ll', grayed: !found.length },
        { t: 'button', id: 'cancel', x: 312, y: 124, w: 78, h: 24, text: 'Cancel', cancel: true },
        { t: 'label', id: 'path', x: 10, y: 160, text: found[0]?.[0] ?? '', plain: true },
      ],
      onCmd: (id) => {
        if (id === 'list') {
          d.ctl('path').text = found[d.selected('list')]?.[0] ?? '';
          return;
        }
        if (id === 'cancel') {
          d.close();
          return;
        }
        const pick = id === 'all' ? found : found.slice(d.selected('list'), d.selected('list') + 1);
        d.close();
        const n = this.addToGroup(pick);
        msgBox(this.ui, 'Windows Setup', n ? `${n} application${n === 1 ? ' was' : 's were'} added to the Applications group.\n\nThe icons appear the next time Program Manager starts.` : 'The applications you selected already have icons.', 'info', ['OK']);
      },
    });
  }

  /** Files of a component that are on the disk now, and the bytes they take. */
  public installed(c: Component): { files: string[]; bytes: number } {
    const dir = this.ui.fs.dir(WINDIR);
    const files = Object.keys(dir?.files ?? {}).filter((n) => c.files.test(n));
    return { files, bytes: files.reduce((n, f) => n + (dir?.files[f].size ?? 0), 0) };
  }

  public remove(c: Component): void {
    for (const f of this.installed(c).files) this.ui.deleteFile(`${WINDIR}\\${f}`);
  }

  private componentsDialog(): void {
    const state = COMPONENTS.map((c) => this.installed(c));
    const d = new Dialog(this.ui, {
      title: 'Windows Setup',
      w: 420,
      h: 60 + COMPONENTS.length * 22 + 44,
      ctls: [
        { t: 'label', x: 10, y: 8, text: 'To remove a component, clear its check box.\nTo install a component, check its check box.', plain: true },
        { t: 'label', x: 30, y: 44, text: 'Component', plain: true },
        { t: 'label', x: 250, y: 44, text: 'Bytes Used', plain: true },
        ...COMPONENTS.flatMap((c, i): Ctl[] => [
          { t: 'check', id: `c${i}`, x: 10, y: 64 + i * 22, text: c.name, on: state[i].files.length > 0 },
          { t: 'label', x: 250, y: 64 + i * 22, text: state[i].bytes.toLocaleString('en-US'), plain: true },
        ]),
        { t: 'button', id: 'ok', x: 340, y: 8, w: 70, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 340, y: 38, w: 70, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const drop = COMPONENTS.filter((_, i) => state[i].files.length > 0 && !d.checked(`c${i}`));
        const add = COMPONENTS.filter((_, i) => state[i].files.length === 0 && d.checked(`c${i}`));
        d.close();
        const install = () => {
          if (add.length) this.askForDisk(add[0].disk, () => undefined);
        };
        if (!drop.length) {
          install();
          return;
        }
        msgBox(this.ui, 'Windows Setup', `You have chosen to remove: ${drop.map((c) => c.name).join(', ')}.\n\nThe files will be deleted from the hard disk. Putting them back needs the Windows installation disks. Are you sure?`, 'excl', ['Yes', 'No'], (b) => {
          if (b !== 'Yes') return;
          for (const c of drop) this.remove(c);
          this.ui.sys.sound('hdd_seek');
          install();
        });
      },
    });
  }
}
