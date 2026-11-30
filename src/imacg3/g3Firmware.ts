/**
 * Open Firmware on the iMac: the text screen behind Command-Option-O-F.
 * A small device tree, the configuration variables and the handful of words the brief asks for.
 */
export type FirmwareAction = 'boot' | 'reset' | 'shutdown';

interface Node {
  name: string;
  /** Address shown by ls. */
  ph: number;
  kids: Node[];
}

function n(name: string, ...kids: Node[]): Node {
  return { name, ph: 0, kids };
}

function tree(): Node {
  const root = n(
    '/',
    n('cpus', n('PowerPC,750@0', n('l2-cache'))),
    n('chosen'),
    n('memory@0'),
    n('openprom', n('client-services')),
    n('rom@ff800000', n('boot-rom@fff00000'), n('macos')),
    n('options'),
    n('aliases'),
    n('packages', n('deblocker'), n('disk-label'), n('obp-tftp'), n('mac-parts'), n('mac-files'), n('hfs-plus-files'), n('fat-files'), n('iso-9660-files'), n('xcoff-loader'), n('terminal-emulator')),
    n(
      'pci@80000000',
      n('pci-bridge@d', n('ATY,GT-C@2'), n('usb@4', n('hub@1', n('keyboard@1'), n('mouse@2')))),
      n(
        'mac-io@10',
        n('interrupt-controller@40'),
        n('via-cuda@16000', n('adb', n('keyboard'), n('mouse')), n('pram'), n('rtc'), n('power-mgt')),
        n('escc@13000', n('ch-a@13020'), n('ch-b@13000')),
        n('davbus@14000', n('sound')),
        n('ata-3@20000', n('disk')),
        n('ata-4@21000', n('cdrom')),
        n('ethernet@11000'),
        n('nvram@60000')
      )
    )
  );
  let ph = 0xff828000;
  const walk = (x: Node) => {
    x.ph = ph;
    ph += 0x1a8 + ((x.name.length * 0x38) & 0x1f8);
    x.kids.forEach(walk);
  };
  walk(root);
  return root;
}

export const FIRMWARE_ALIASES: [string, string][] = [
  ['pci', '/pci@80000000'],
  ['mac-io', '/pci@80000000/mac-io@10'],
  ['hd', '/pci@80000000/mac-io@10/ata-3@20000/disk@0'],
  ['cd', '/pci@80000000/mac-io@10/ata-4@21000/cdrom@0'],
  ['enet', '/pci@80000000/mac-io@10/ethernet@11000'],
  ['screen', '/pci@80000000/pci-bridge@d/ATY,GT-C@2'],
  ['keyboard', '/pci@80000000/pci-bridge@d/usb@4/hub@1/keyboard@1'],
  ['mouse', '/pci@80000000/pci-bridge@d/usb@4/hub@1/mouse@2'],
  ['scca', '/pci@80000000/mac-io@10/escc@13000/ch-a@13020'],
  ['sound', '/pci@80000000/mac-io@10/davbus@14000/sound'],
  ['nvram', '/pci@80000000/mac-io@10/nvram@60000'],
];

/** name, current value, default value */
export const FIRMWARE_ENV: [string, string, string][] = [
  ['little-endian?', 'false', 'false'],
  ['real-mode?', 'false', 'false'],
  ['auto-boot?', 'true', 'true'],
  ['diag-switch?', 'false', 'false'],
  ['fcode-debug?', 'false', 'false'],
  ['oem-banner?', 'false', 'false'],
  ['oem-logo?', 'false', 'false'],
  ['use-nvramrc?', 'false', 'false'],
  ['real-base', '-1', '-1'],
  ['real-size', '-1', '-1'],
  ['virt-base', '-1', '-1'],
  ['virt-size', '-1', '-1'],
  ['load-base', '0x800000', '0x800000'],
  ['pci-probe-list', '-1', '-1'],
  ['screen-#columns', '100', '100'],
  ['screen-#rows', '40', '40'],
  ['selftest-#megs', '0', '0'],
  ['boot-device', 'hd:,\\\\:tbxi', 'hd:,\\\\:tbxi'],
  ['boot-file', '', ''],
  ['boot-screen', '', ''],
  ['console-screen', '', ''],
  ['diag-device', 'enet', 'enet'],
  ['diag-file', '', ''],
  ['input-device', 'keyboard', 'keyboard'],
  ['output-device', 'screen', 'screen'],
  ['mouse-device', 'mouse', 'mouse'],
  ['oem-banner', '', ''],
  ['oem-logo', '', ''],
  ['nvramrc', '', ''],
  ['boot-command', 'mac-boot', 'mac-boot'],
];

export const FIRMWARE_COLS = 100;
export const FIRMWARE_ROWS = 40;

export class Firmware {
  public lines: string[] = [];
  public input = '';
  private root = tree();
  private cwd: Node[] = [];
  private depth = 0;

  constructor() {
    this.cwd = [this.root];
    this.print('');
    this.print('Apple iMac,1 3.0f2 BootROM built on 08/05/98 at 15:31:14');
    this.print('Copyright 1994-1998 Apple Computer, Inc.');
    this.print('All Rights Reserved');
    this.print('');
    this.print('Welcome to Open Firmware.');
    this.print('To continue booting, type "mac-boot" and press return.');
    this.print('To shut down, type "shut-down" and press return.');
    this.print('');
    this.print(' ok');
  }

  /** The prompt shows how many numbers are on the stack; these words never leave any. */
  public get prompt(): string {
    return `${this.depth} > `;
  }

  private print(text: string): void {
    for (const raw of text.split('\n')) {
      let line = raw;
      while (line.length > FIRMWARE_COLS) {
        this.lines.push(line.slice(0, FIRMWARE_COLS));
        line = line.slice(FIRMWARE_COLS);
      }
      this.lines.push(line);
    }
    // the screen scrolls: one row is kept for the prompt
    while (this.lines.length > FIRMWARE_ROWS - 1) this.lines.shift();
  }

  public path(): string {
    return this.cwd.length === 1 ? '/' : '/' + this.cwd.slice(1).map((x) => x.name).join('/');
  }

  private find(path: string): Node[] | null {
    const alias = FIRMWARE_ALIASES.find(([a]) => a === path);
    let p = alias ? alias[1] : path;
    let at: Node[];
    if (p.startsWith('/')) at = [this.root];
    else if (p === '..') return this.cwd.length > 1 ? this.cwd.slice(0, -1) : this.cwd;
    else at = [...this.cwd];
    for (const part of p.split('/').filter(Boolean)) {
      const here = at[at.length - 1];
      // a unit address may be left off, and disk@0 names the disk under its controller
      const bare = part.replace(/@.*$/, '');
      const kid = here.kids.find((k) => k.name === part) ?? here.kids.find((k) => k.name.replace(/@.*$/, '') === bare);
      if (!kid) return null;
      at.push(kid);
    }
    return at;
  }

  public key(k: string): FirmwareAction | null {
    if (k === 'Enter') {
      const line = this.input;
      this.input = '';
      return this.exec(line);
    }
    if (k === 'Backspace') this.input = this.input.slice(0, -1);
    else if (k.length === 1 && this.input.length < FIRMWARE_COLS - 6) this.input += k;
    return null;
  }

  /** Runs one typed line. Words run left to right, as in Forth; the first unknown word stops the line. */
  public exec(line: string): FirmwareAction | null {
    this.print(this.prompt + line);
    const words = line.trim().split(/\s+/).filter(Boolean);
    let action: FirmwareAction | null = null;
    let failed = false;
    for (let i = 0; i < words.length && !failed && !action; i++) {
      const w = words[i].toLowerCase();
      switch (w) {
        case 'printenv': {
          const only = words[i + 1];
          const rows = FIRMWARE_ENV.filter(([name]) => !only || name === only);
          if (only && rows.length) i++;
          const list = rows.length ? rows : FIRMWARE_ENV;
          this.print('-------------- Partition: common -------- Signature: 0x1275 ---------------');
          for (const [name, cur, def] of list) this.print(`${name.padEnd(24)}${cur.padEnd(20)}${def}`);
          break;
        }
        case 'devalias':
          for (const [a, p] of FIRMWARE_ALIASES) this.print(`${a.padEnd(20)}${p}`);
          break;
        case 'dev': {
          const target = words[++i];
          const found = target ? this.find(target) : null;
          if (!found) {
            this.print(target ? `can't OPEN: ${target}` : 'dev: no device given');
            failed = true;
          } else this.cwd = found;
          break;
        }
        case 'ls': {
          const show = (x: Node, indent: number) => {
            this.print(`${x.ph.toString(16).padStart(8, '0')}: ${' '.repeat(indent)}/${x.name}`);
            x.kids.forEach((k) => show(k, indent + 2));
          };
          this.cwd[this.cwd.length - 1].kids.forEach((k) => show(k, 0));
          break;
        }
        case 'pwd':
          this.print(this.path());
          break;
        case 'boot':
        case 'mac-boot':
        case 'bye':
          action = 'boot';
          break;
        case 'reset-all':
          action = 'reset';
          break;
        case 'shut-down':
          action = 'shutdown';
          break;
        default:
          this.print(`${words[i]}, unknown word`);
          failed = true;
      }
    }
    if (!action) this.print(failed ? '' : ' ok');
    if (failed) this.lines.pop();
    return action;
  }
}
