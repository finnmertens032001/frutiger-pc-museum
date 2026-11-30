import { MacBeepSound, macAudio } from '../audio/macAudio';
import {
  createMacPaintBuffer,
  decodeMacPaintBits,
  encodeMacPaintBits,
  flipPaintHorizontal,
  invertPaintBuffer,
  paintBrushDot,
  paintFloodFill,
  paintLine,
  paintOvalShape,
  paintRectShape,
  paintSpray,
} from './macPaintTools';
import { DESKTOP_PRESET_PATTERNS, MAC_PATTERNS_38 } from './macPatterns';
import { createPuzzle, movePuzzleTile } from './macPuzzle';
import {
  MacAppId,
  MacBootPhase,
  MacControlPanelSettings,
  MacCursorKind,
  MacDesktopIcon,
  MacFloppyId,
  MacFontName,
  MacHitRegion,
  MacLabelTag,
  MacPaintTool,
  MacScrapbookItem,
  MacTextStyle,
  MacVfsNode,
  MacVfsState,
  MacViewMode,
  MacWindow,
} from './macTypes';
import {
  createMacFolder,
  duplicateMacNode,
  emptyMacTrash,
  eraseMacFloppy,
  listMacChildren,
  loadMacVfs,
  mountMacFloppy,
  moveMacNodeToTrash,
  putAwayFromTrash,
  renameMacNode,
  saveMacVfs,
  setMacNodeLabel,
  writeMacFile,
} from './macVfs';
import { createShufflePuck, movePlayerPaddle, stepShufflePuck } from './shufflepuck';

export const MAC_WIDTH = 512;
export const MAC_HEIGHT = 342;
export const MAC_MENU_H = 20;

const SETTINGS_KEY = 'mac_plus_settings_v1';
const ICONS_KEY = 'mac_plus_icons_v1';
const NOTEPAD_KEY = 'mac_plus_notepad_v1';
const SCRAPBOOK_KEY = 'mac_plus_scrapbook_v1';

export interface MacMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  separator?: boolean;
}

export interface MacMenuDef {
  id: string;
  label: string;
  x: number;
  w: number;
  items: MacMenuItem[];
}

export interface MacFloppyDriveState {
  insertedDiskId: MacFloppyId | null;
  busyUntil: number;
  ejectingUntil: number;
}

const DEFAULT_SETTINGS: MacControlPanelSettings = {
  desktopPattern: [...DESKTOP_PRESET_PATTERNS[0].bytes],
  mouseSpeed: 2,
  doubleClickSpeed: 2,
  menuBlink: 2,
  volume: 5,
  beepSound: 'simple',
  ramCacheKb: 64,
  multiFinder: false,
  timeOffsetMinutes: 0,
  brightness: 1.0,
  contrast: 1.06,
  scanlines: 0.18,
  curvature: 0.35,
  phosphorGlow: 0.06,
  sharpness: 0.85,
  phosphorTint: 'p4',
};

function defaultDesktopIcons(floppyName: string | null): MacDesktopIcon[] {
  const icons: MacDesktopIcon[] = [
    { id: 'mac_hd', label: 'Macintosh HD', path: 'Macintosh HD', icon: 'hd', x: 436, y: 34 },
  ];
  if (floppyName) {
    icons.push({
      id: 'mac_floppy',
      label: floppyName,
      path: 'Floppy:',
      icon: 'floppy',
      x: 436,
      y: 96,
    });
  }
  icons.push({
    id: 'mac_trash',
    label: 'Trash',
    path: 'Trash',
    icon: 'trash_empty',
    x: 436,
    y: 280,
  });
  return icons;
}

function defaultScrapbook(): MacScrapbookItem[] {
  const buf = createMacPaintBuffer(128, 72);
  paintRectShape(buf, 128, 72, 14, 10, 114, 62, false, 2, MAC_PATTERNS_38[1]);
  paintOvalShape(buf, 128, 72, 34, 18, 94, 54, true, 2, MAC_PATTERNS_38[17]);
  return [
    {
      id: 'clip_1',
      kind: 'bitmap',
      title: '1-Bit Badge',
      data: encodeMacPaintBits(128, 72, buf),
    },
    {
      id: 'clip_2',
      kind: 'text',
      title: '1986 Quote',
      data: 'Macintosh Plus\n1MB RAM · 8MHz 68000\nSystem Software 6.0.8',
    },
  ];
}

export class MacEngine {
  public bootPhase: MacBootPhase = 'startup';
  public bootTimer = 0;
  public dirty = true;

  public cursorX = 256;
  public cursorY = 171;
  public cursorKind: MacCursorKind = 'arrow';

  public vfs: MacVfsState;
  public settings: MacControlPanelSettings;
  public desktopIcons: MacDesktopIcon[] = [];
  public selectedDesktopIconId: string | null = null;
  public selectedDesktopIds: Set<string> = new Set();

  public windows: MacWindow[] = [];
  public activeWindowId: string | null = null;
  public zCounter = 20;

  public openMenuId: string | null = null;
  public menuBlinkUntil = 0;
  public menuBlinkRect: { x: number; y: number; w: number; h: number } | null = null;

  public floppy: MacFloppyDriveState = {
    insertedDiskId: 'sys6_tools',
    busyUntil: 0,
    ejectingUntil: 0,
  };
  public diskActivityUntil = 0;

  public notepadPages: string[] = Array.from({ length: 8 }, (_, i) =>
    i === 0 ? 'Macintosh Note Pad\n\nClick the folded corner at lower-left to flip pages.' : ''
  );
  public scrapbook: MacScrapbookItem[] = defaultScrapbook();
  public clipboardText = '';
  public clipboardPaint: { w: number; h: number; bits: Uint8Array } | null = null;

  public keyCapsPressed: Set<string> = new Set();
  public bombError: { id: number; message: string } | null = null;

  public renameState: {
    targetPath: string;
    isDesktop: boolean;
    text: string;
  } | null = null;

  public dragState:
    | { kind: 'win_move'; winId: string; startX: number; startY: number; origX: number; origY: number }
    | { kind: 'win_grow'; winId: string; startX: number; startY: number; origW: number; origH: number }
    | { kind: 'icon'; iconId: string; startX: number; startY: number; origX: number; origY: number; moved: boolean }
    | { kind: 'marquee'; startX: number; startY: number; curX: number; curY: number; winId: string | null }
    | null = null;

  public activeRegion: MacHitRegion | null = null;
  public hitRegions: MacHitRegion[] = [];
  private chimePlayed = false;
  private alarmBeepedMinute = -1;

  constructor(autostart = false) {
    this.settings = this.loadSettings();
    macAudio.setVolume(this.settings.volume);
    this.vfs = loadMacVfs();
    this.notepadPages = this.loadNotepad();
    this.scrapbook = this.loadScrapbook();

    const insertedName = this.vfs.nodes['Floppy:']?.name ?? null;
    this.desktopIcons = this.loadDesktopIcons(insertedName);
    this.syncFloppyIconState();

    if (autostart) {
      this.skipBoot();
    } else {
      this.bootPhase = 'startup';
      this.bootTimer = 0;
    }
  }

  private loadSettings(): MacControlPanelSettings {
    if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_SETTINGS };
    try {
      const raw = window.localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<MacControlPanelSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        desktopPattern:
          Array.isArray(parsed.desktopPattern) && parsed.desktopPattern.length === 8
            ? parsed.desktopPattern
            : [...DEFAULT_SETTINGS.desktopPattern],
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  public saveSettings(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  private loadDesktopIcons(floppyName: string | null): MacDesktopIcon[] {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(ICONS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as MacDesktopIcon[];
          if (Array.isArray(parsed) && parsed.length >= 2) {
            return parsed;
          }
        }
      } catch {
        // fallback
      }
    }
    return defaultDesktopIcons(floppyName);
  }

  private saveDesktopIcons(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(ICONS_KEY, JSON.stringify(this.desktopIcons));
    } catch {
      // ignore
    }
  }

  private loadNotepad(): string[] {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(NOTEPAD_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as string[];
          if (Array.isArray(parsed) && parsed.length === 8) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [...this.notepadPages];
  }

  private saveNotepad(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(NOTEPAD_KEY, JSON.stringify(this.notepadPages));
      } catch {
        // ignore
      }
    }
  }

  private loadScrapbook(): MacScrapbookItem[] {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(SCRAPBOOK_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as MacScrapbookItem[];
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return defaultScrapbook();
  }

  private saveScrapbook(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(SCRAPBOOK_KEY, JSON.stringify(this.scrapbook));
    } catch {
      // ignore
    }
  }

  public get activeWindow(): MacWindow | null {
    return this.windows.find((w) => w.id === this.activeWindowId) ?? null;
  }

  public isTrashFull(): boolean {
    return listMacChildren(this.vfs, 'Trash').length > 0;
  }

  public syncFloppyIconState(): void {
    const floppyNode = this.vfs.nodes['Floppy:'];
    const existingIdx = this.desktopIcons.findIndex((i) => i.id === 'mac_floppy');
    if (floppyNode) {
      if (existingIdx === -1) {
        this.desktopIcons.splice(1, 0, {
          id: 'mac_floppy',
          label: floppyNode.name,
          path: 'Floppy:',
          icon: 'floppy',
          x: 436,
          y: 96,
        });
      } else {
        this.desktopIcons[existingIdx].label = floppyNode.name;
      }
    } else if (existingIdx !== -1) {
      this.desktopIcons.splice(existingIdx, 1);
    }
    const trash = this.desktopIcons.find((i) => i.id === 'mac_trash');
    if (trash) {
      trash.icon = this.isTrashFull() ? 'trash_full' : 'trash_empty';
    }
  }

  public getMacClockDate(): Date {
    return new Date(Date.now() + this.settings.timeOffsetMinutes * 60000);
  }

  public powerSwitchToggle(): void {
    if (this.bootPhase === 'off' || this.bootPhase === 'shutdown') {
      this.bootPhase = 'startup';
      this.bootTimer = 0;
      this.chimePlayed = false;
      this.bombError = null;
      this.openMenuId = null;
    } else {
      this.bootPhase = 'off';
      this.bombError = null;
      this.openMenuId = null;
    }
    this.dirty = true;
  }

  public reboot(): void {
    this.bombError = null;
    this.openMenuId = null;
    this.renameState = null;
    this.bootPhase = 'startup';
    this.bootTimer = 0;
    this.chimePlayed = false;
    this.dirty = true;
  }

  public shutDown(): void {
    this.openMenuId = null;
    this.renameState = null;
    this.windows = [];
    this.activeWindowId = null;
    this.bootPhase = 'shutdown';
    this.dirty = true;
  }

  public skipBoot(): void {
    this.bootPhase = 'desktop';
    this.bombError = null;
    if (this.windows.length === 0) {
      this.openFolder('Macintosh HD');
    }
    this.dirty = true;
  }

  public triggerBombCrash(id = 2, message = 'Sorry, a system error occurred.'): void {
    macAudio.playBombError();
    this.openMenuId = null;
    this.bombError = { id, message };
    this.dirty = true;
  }

  public insertFloppyDisk(diskId: MacFloppyId): void {
    const now = performance.now();
    this.floppy.insertedDiskId = diskId;
    this.floppy.busyUntil = now + 1150;
    this.diskActivityUntil = now + 1150;
    this.vfs = mountMacFloppy(this.vfs, diskId);
    saveMacVfs(this.vfs);
    this.syncFloppyIconState();
    this.saveDesktopIcons();
    macAudio.playFloppyInsertAndRead(1050);
    if (this.bootPhase === 'desktop') {
      this.openFolder('Floppy:');
    }
    this.dirty = true;
  }

  public ejectFloppyDisk(): void {
    if (!this.floppy.insertedDiskId) return;
    const now = performance.now();
    this.floppy.insertedDiskId = null;
    this.floppy.ejectingUntil = now + 550;
    this.diskActivityUntil = now + 550;
    this.vfs = mountMacFloppy(this.vfs, null);
    saveMacVfs(this.vfs);
    // Close any windows browsing Floppy:
    this.windows = this.windows.filter((w) => !w.finder || !w.finder.folderPath.startsWith('Floppy:'));
    if (this.activeWindowId && !this.windows.some((w) => w.id === this.activeWindowId)) {
      this.activeWindowId = this.windows[this.windows.length - 1]?.id ?? null;
    }
    this.syncFloppyIconState();
    this.saveDesktopIcons();
    macAudio.playFloppyEject();
    this.dirty = true;
  }

  public tick(dt: number): void {
    const now = performance.now();
    if (this.bootPhase === 'startup') {
      this.bootTimer += dt;
      if (!this.chimePlayed && this.bootTimer >= 0.08) {
        this.chimePlayed = true;
        macAudio.playStartupChime();
      }
      if (this.bootTimer >= 0.45) {
        this.bootPhase = 'happymac';
        this.bootTimer = 0;
        this.dirty = true;
      }
      return;
    }

    if (this.bootPhase === 'happymac') {
      this.bootTimer += dt;
      if (this.bootTimer >= 0.85) {
        this.bootPhase = 'welcome';
        this.bootTimer = 0;
        this.dirty = true;
      }
      return;
    }

    if (this.bootPhase === 'welcome') {
      this.bootTimer += dt;
      if (this.bootTimer >= 0.95) {
        this.bootPhase = 'desktop';
        this.bootTimer = 0;
        if (this.windows.length === 0) {
          this.openFolder('Macintosh HD');
        }
        this.dirty = true;
      }
      return;
    }

    if (this.bootPhase !== 'desktop') return;

    if (this.menuBlinkUntil > 0 && now >= this.menuBlinkUntil) {
      this.menuBlinkUntil = 0;
      this.menuBlinkRect = null;
      this.dirty = true;
    }

    // Step ShufflePuck 86 if open and active
    const spWin = this.windows.find((w) => w.app === 'shufflepuck' && w.shufflepuck);
    if (spWin?.shufflepuck && !this.bombError) {
      const res = stepShufflePuck(spWin.shufflepuck.game, dt);
      spWin.shufflepuck.game = res.next;
      if (res.hitPaddle) macAudio.playPaddleHit(false);
      else if (res.hitWall) macAudio.playPaddleHit(true);
      else if (res.scored) macAudio.playSystemBeep('clink');
      this.dirty = true;
    }

    // Alarm clock check every minute
    const alarmWin = this.windows.find((w) => w.app === 'alarm' && w.alarm?.alarmEnabled);
    if (alarmWin?.alarm) {
      const d = this.getMacClockDate();
      const mins = d.getHours() * 60 + d.getMinutes();
      const targetMins = alarmWin.alarm.alarmHour * 60 + alarmWin.alarm.alarmMinute;
      if (mins === targetMins && this.alarmBeepedMinute !== mins) {
        this.alarmBeepedMinute = mins;
        macAudio.playSystemBeep(this.settings.beepSound);
      }
    }
  }

  public getMenuBarDefs(): MacMenuDef[] {
    const active = this.activeWindow;
    const isSingleTaskApp =
      !this.settings.multiFinder &&
      active &&
      (active.app === 'macpaint' || active.app === 'macwrite' || active.app === 'shufflepuck');

    const selectedFinderPath =
      active?.finder?.selectedPaths[0] ??
      this.desktopIcons.find((d) => d.id === this.selectedDesktopIconId)?.path ??
      null;
    const selectedNode = selectedFinderPath ? this.vfs.nodes[selectedFinderPath] : undefined;
    const inTrash = Boolean(selectedFinderPath?.startsWith('Trash:'));

    const appleItems: MacMenuItem[] = [
      { id: 'apple:about', label: 'About This Macintosh...' },
      { id: 'sep0', label: '', separator: true },
      { id: 'apple:alarm', label: 'Alarm Clock' },
      { id: 'apple:calculator', label: 'Calculator' },
      { id: 'apple:chooser', label: 'Chooser' },
      { id: 'apple:controlpanel', label: 'Control Panel' },
      { id: 'apple:keycaps', label: 'Key Caps' },
      { id: 'apple:notepad', label: 'Note Pad' },
      { id: 'apple:puzzle', label: 'Puzzle' },
      { id: 'apple:scrapbook', label: 'Scrapbook' },
      { id: 'sep1', label: '', separator: true },
      { id: 'apple:bomb', label: 'Simulate System Error (Bomb)...' },
    ];

    const fileItems: MacMenuItem[] =
      active?.app === 'macpaint' || active?.app === 'macwrite'
        ? [
            { id: 'file:new_doc', label: 'New', shortcut: '⌘N' },
            { id: 'file:open_doc', label: 'Open...', shortcut: '⌘O' },
            { id: 'file:save_doc', label: 'Save', shortcut: '⌘S' },
            { id: 'file:saveas_doc', label: 'Save As...' },
            { id: 'sep_f1', label: '', separator: true },
            { id: 'file:close', label: 'Close', shortcut: '⌘W' },
            { id: 'file:quit_app', label: 'Quit', shortcut: '⌘Q' },
          ]
        : [
            { id: 'file:new_folder', label: 'New Folder', shortcut: '⌘N', disabled: !active?.finder },
            { id: 'file:open', label: 'Open', shortcut: '⌘O', disabled: !selectedFinderPath },
            { id: 'file:close', label: 'Close', shortcut: '⌘W', disabled: !active },
            { id: 'sep_f2', label: '', separator: true },
            {
              id: 'file:duplicate',
              label: 'Duplicate',
              shortcut: '⌘D',
              disabled: !selectedNode || selectedNode.type === 'dir' || !selectedNode.parentPath,
            },
            {
              id: 'file:rename',
              label: 'Rename',
              disabled: !selectedNode || selectedNode.path === 'Trash' || Boolean(selectedNode.locked),
            },
            { id: 'file:getinfo', label: 'Get Info', shortcut: '⌘I', disabled: !selectedNode },
            { id: 'file:putaway', label: 'Put Away', shortcut: '⌘Y', disabled: !inTrash },
            // Explicitly NO "Make Alias" — System 6.0.8 did not have aliases (introduced in System 7)
          ];

    const editItems: MacMenuItem[] = [
      { id: 'edit:undo', label: 'Undo', shortcut: '⌘Z', disabled: active?.app !== 'macpaint' || !active.macpaint?.undoBits },
      { id: 'sep_e1', label: '', separator: true },
      { id: 'edit:cut', label: 'Cut', shortcut: '⌘X' },
      { id: 'edit:copy', label: 'Copy', shortcut: '⌘C' },
      { id: 'edit:paste', label: 'Paste', shortcut: '⌘V' },
      { id: 'edit:clear', label: 'Clear' },
      { id: 'sep_e2', label: '', separator: true },
      { id: 'edit:selectall', label: 'Select All', shortcut: '⌘A' },
    ];

    const menus: MacMenuDef[] = [
      { id: 'apple', label: '', x: 8, w: 26, items: appleItems },
      { id: 'file', label: 'File', x: 34, w: 36, items: fileItems },
      { id: 'edit', label: 'Edit', x: 70, w: 36, items: editItems },
    ];

    if (active?.app === 'macpaint') {
      menus.push({
        id: 'goodies',
        label: 'Goodies',
        x: 106,
        w: 58,
        items: [
          { id: 'paint:fatbits', label: 'FatBits', checked: Boolean(active.macpaint?.fatBits) },
          { id: 'paint:invert', label: 'Invert Canvas' },
          { id: 'paint:flip_h', label: 'Flip Horizontal' },
          { id: 'paint:clear', label: 'Clear Canvas' },
        ],
      });
    } else if (active?.app === 'macwrite') {
      const mw = active.macwrite!;
      menus.push({
        id: 'font',
        label: 'Font',
        x: 106,
        w: 42,
        items: (['Chicago', 'Geneva', 'Monaco', 'New York'] as MacFontName[]).map((f) => ({
          id: `font:${f}`,
          label: f,
          checked: mw.font === f,
        })),
      });
      menus.push({
        id: 'style',
        label: 'Style',
        x: 148,
        w: 44,
        items: [
          { id: 'style:plain', label: 'Plain Text', checked: mw.style === 'plain' },
          { id: 'style:bold', label: 'Bold', checked: mw.style === 'bold' },
          { id: 'style:italic', label: 'Italic', checked: mw.style === 'italic' },
          { id: 'style:underline', label: 'Underline', checked: mw.style === 'underline' },
          { id: 'sep_s', label: '', separator: true },
          ...([9, 10, 12, 14, 18] as const).map((sz) => ({
            id: `size:${sz}`,
            label: `${sz} point`,
            checked: mw.fontSize === sz,
          })),
        ],
      });
    } else if (!isSingleTaskApp) {
      const vm: MacViewMode = active?.finder?.viewMode ?? 'icon';
      const curLabel: MacLabelTag = selectedNode?.label ?? 'None';
      menus.push({
        id: 'view',
        label: 'View',
        x: 106,
        w: 42,
        items: [
          { id: 'view:small_icon', label: 'by Small Icon', checked: vm === 'small_icon' },
          { id: 'view:icon', label: 'by Icon', checked: vm === 'icon' },
          { id: 'view:name', label: 'by Name', checked: vm === 'name' },
          { id: 'view:date', label: 'by Date', checked: vm === 'date' },
          { id: 'view:size', label: 'by Size', checked: vm === 'size' },
          { id: 'view:kind', label: 'by Kind', checked: vm === 'kind' },
        ],
      });
      menus.push({
        id: 'label',
        label: 'Label',
        x: 148,
        w: 44,
        items: (
          ['None', 'Essential', 'Hot', 'In Progress', 'Cool', 'Personal', 'Project 1', 'Project 2'] as MacLabelTag[]
        ).map((tag) => ({
          id: `label:${tag}`,
          label: tag,
          checked: curLabel === tag,
          disabled: !selectedNode,
        })),
      });
      menus.push({
        id: 'special',
        label: 'Special',
        x: 192,
        w: 54,
        items: [
          { id: 'special:cleanup', label: active?.finder ? 'Clean Up Window' : 'Clean Up Desktop' },
          { id: 'special:emptytrash', label: 'Empty Trash', disabled: !this.isTrashFull() },
          { id: 'special:erasedisk', label: 'Erase Disk...', disabled: !this.floppy.insertedDiskId },
          { id: 'special:eject', label: 'Eject', shortcut: '⌘E', disabled: !this.floppy.insertedDiskId },
          { id: 'sep_sp1', label: '', separator: true },
          { id: 'special:multifinder', label: 'MultiFinder', checked: this.settings.multiFinder },
          { id: 'sep_sp2', label: '', separator: true },
          { id: 'special:restart', label: 'Restart' },
          { id: 'special:shutdown', label: 'Shut Down' },
        ],
      });
    }

    return menus;
  }

  public executeMenuAction(id: string): void {
    const active = this.activeWindow;
    if (id.startsWith('apple:')) {
      const target = id.slice(6);
      if (target === 'bomb') {
        this.triggerBombCrash(2, 'Sorry, a system error occurred.');
      } else {
        this.openApp(target as MacAppId);
      }
      return;
    }

    if (id === 'file:new_folder' && active?.finder) {
      const res = createMacFolder(this.vfs, active.finder.folderPath);
      this.vfs = res.vfs;
      saveMacVfs(this.vfs);
      active.finder.selectedPaths = [res.path];
      this.renameState = { targetPath: res.path, isDesktop: false, text: 'Empty Folder' };
      this.dirty = true;
      return;
    }
    if (id === 'file:open') {
      const p =
        active?.finder?.selectedPaths[0] ??
        this.desktopIcons.find((d) => d.id === this.selectedDesktopIconId)?.path;
      if (p) this.openVfsPath(p);
      return;
    }
    if (id === 'file:close' && active) {
      this.closeWindow(active.id);
      return;
    }
    if (id === 'file:quit_app' && active) {
      this.closeWindow(active.id);
      if (!this.settings.multiFinder && this.windows.length === 0) {
        this.openFolder('Macintosh HD');
      }
      return;
    }
    if (id === 'file:duplicate') {
      const p = active?.finder?.selectedPaths[0];
      if (p) {
        const res = duplicateMacNode(this.vfs, p);
        this.vfs = res.vfs;
        saveMacVfs(this.vfs);
        if (res.newPath && active.finder) {
          active.finder.selectedPaths = [res.newPath];
        }
        this.dirty = true;
      }
      return;
    }
    if (id === 'file:rename') {
      const deskIcon = this.desktopIcons.find((d) => d.id === this.selectedDesktopIconId);
      const p = active?.finder?.selectedPaths[0] ?? deskIcon?.path;
      if (p && p !== 'Trash' && this.vfs.nodes[p] && !this.vfs.nodes[p].locked) {
        this.renameState = {
          targetPath: p,
          isDesktop: Boolean(!active?.finder && deskIcon),
          text: this.vfs.nodes[p].name,
        };
        this.dirty = true;
      }
      return;
    }
    if (id === 'file:getinfo') {
      const p =
        active?.finder?.selectedPaths[0] ??
        this.desktopIcons.find((d) => d.id === this.selectedDesktopIconId)?.path;
      if (p && this.vfs.nodes[p]) {
        this.openGetInfo(p);
      }
      return;
    }
    if (id === 'file:putaway') {
      const p = active?.finder?.selectedPaths[0];
      if (p && p.startsWith('Trash:')) {
        this.vfs = putAwayFromTrash(this.vfs, p);
        saveMacVfs(this.vfs);
        this.syncFloppyIconState();
        this.dirty = true;
      }
      return;
    }

    if (id === 'file:new_doc' && active) {
      if (active.app === 'macpaint' && active.macpaint) {
        active.macpaint.undoBits = new Uint8Array(active.macpaint.bits);
        active.macpaint.bits.fill(0);
        active.macpaint.filePath = null;
        active.macpaint.selection = null;
        active.title = 'Untitled';
        active.macpaint.dirty = false;
      } else if (active.app === 'macwrite' && active.macwrite) {
        active.macwrite.text = '';
        active.macwrite.cursor = 0;
        active.macwrite.filePath = null;
        active.title = 'Untitled';
        active.macwrite.dirty = false;
      }
      this.dirty = true;
      return;
    }
    if (id === 'file:open_doc' && active && (active.app === 'macpaint' || active.app === 'macwrite')) {
      this.openFileDialog('open', active.app, active.id);
      return;
    }
    if (id === 'file:save_doc' && active) {
      if (active.app === 'macpaint' && active.macpaint) {
        if (active.macpaint.filePath) {
          this.saveMacPaintToPath(active, active.macpaint.filePath);
        } else {
          this.openFileDialog('save', 'macpaint', active.id);
        }
      } else if (active.app === 'macwrite' && active.macwrite) {
        if (active.macwrite.filePath) {
          this.saveMacWriteToPath(active, active.macwrite.filePath);
        } else {
          this.openFileDialog('save', 'macwrite', active.id);
        }
      }
      return;
    }
    if (id === 'file:saveas_doc' && active && (active.app === 'macpaint' || active.app === 'macwrite')) {
      this.openFileDialog('save', active.app, active.id);
      return;
    }

    // Edit actions
    if (id === 'edit:undo' && active?.macpaint?.undoBits) {
      const tmp = active.macpaint.bits;
      active.macpaint.bits = active.macpaint.undoBits;
      active.macpaint.undoBits = tmp;
      this.dirty = true;
      return;
    }
    if (id === 'edit:copy') {
      if (active?.app === 'macpaint' && active.macpaint?.selection) {
        const s = active.macpaint.selection;
        this.clipboardPaint = { w: s.w, h: s.h, bits: new Uint8Array(s.bits) };
      } else if (active?.app === 'macwrite' && active.macwrite) {
        this.clipboardText = active.macwrite.text;
      } else if (active?.app === 'notepad' && active.notepad) {
        this.clipboardText = active.notepad.pages[active.notepad.page] ?? '';
      } else if (active?.app === 'scrapbook' && active.scrapbook) {
        const item = this.scrapbook[active.scrapbook.index];
        if (item?.kind === 'text') this.clipboardText = item.data;
        else if (item?.kind === 'bitmap') {
          const dec = decodeMacPaintBits(item.data);
          if (dec) this.clipboardPaint = dec;
        }
      }
      return;
    }
    if (id === 'edit:cut' && active?.app === 'macpaint' && active.macpaint?.selection) {
      const mp = active.macpaint;
      const s = mp.selection!;
      mp.undoBits = new Uint8Array(mp.bits);
      this.clipboardPaint = { w: s.w, h: s.h, bits: new Uint8Array(s.bits) };
      for (let sy = 0; sy < s.h; sy++) {
        for (let sx = 0; sx < s.w; sx++) {
          const px = s.x + sx;
          const py = s.y + sy;
          if (px >= 0 && py >= 0 && px < mp.width && py < mp.height) {
            if (!s.mask || s.mask[sy * s.w + sx]) {
              mp.bits[py * mp.width + px] = 0;
            }
          }
        }
      }
      mp.selection = null;
      this.dirty = true;
      return;
    }
    if (id === 'edit:paste') {
      if (active?.app === 'macpaint' && active.macpaint && this.clipboardPaint) {
        const mp = active.macpaint;
        mp.undoBits = new Uint8Array(mp.bits);
        mp.selection = {
          x: 24,
          y: 24,
          w: this.clipboardPaint.w,
          h: this.clipboardPaint.h,
          bits: new Uint8Array(this.clipboardPaint.bits),
        };
        this.stampPaintSelection(mp);
        this.dirty = true;
      } else if (active?.app === 'macwrite' && active.macwrite && this.clipboardText) {
        const mw = active.macwrite;
        mw.text = mw.text.slice(0, mw.cursor) + this.clipboardText + mw.text.slice(mw.cursor);
        mw.cursor += this.clipboardText.length;
        this.dirty = true;
      } else if (active?.app === 'scrapbook' && active.scrapbook) {
        if (this.clipboardPaint) {
          this.scrapbook.push({
            id: `clip_${Date.now()}`,
            kind: 'bitmap',
            title: 'Pasted Graphic',
            data: encodeMacPaintBits(this.clipboardPaint.w, this.clipboardPaint.h, this.clipboardPaint.bits),
          });
          active.scrapbook.index = this.scrapbook.length - 1;
          this.saveScrapbook();
          this.dirty = true;
        } else if (this.clipboardText) {
          this.scrapbook.push({
            id: `clip_${Date.now()}`,
            kind: 'text',
            title: 'Pasted Text',
            data: this.clipboardText,
          });
          active.scrapbook.index = this.scrapbook.length - 1;
          this.saveScrapbook();
          this.dirty = true;
        }
      }
      return;
    }
    if (id === 'edit:clear' && active?.app === 'macpaint' && active.macpaint) {
      active.macpaint.undoBits = new Uint8Array(active.macpaint.bits);
      active.macpaint.bits.fill(0);
      active.macpaint.selection = null;
      this.dirty = true;
      return;
    }

    // MacPaint Goodies
    if (id === 'paint:fatbits' && active?.macpaint) {
      active.macpaint.fatBits = !active.macpaint.fatBits;
      this.dirty = true;
      return;
    }
    if (id === 'paint:invert' && active?.macpaint) {
      active.macpaint.undoBits = new Uint8Array(active.macpaint.bits);
      invertPaintBuffer(active.macpaint.bits);
      this.dirty = true;
      return;
    }
    if (id === 'paint:flip_h' && active?.macpaint) {
      active.macpaint.undoBits = new Uint8Array(active.macpaint.bits);
      flipPaintHorizontal(active.macpaint.bits, active.macpaint.width, active.macpaint.height);
      this.dirty = true;
      return;
    }
    if (id === 'paint:clear' && active?.macpaint) {
      active.macpaint.undoBits = new Uint8Array(active.macpaint.bits);
      active.macpaint.bits.fill(0);
      this.dirty = true;
      return;
    }

    // MacWrite Font / Size / Style
    if (id.startsWith('font:') && active?.macwrite) {
      active.macwrite.font = id.slice(5) as MacFontName;
      this.dirty = true;
      return;
    }
    if (id.startsWith('style:') && active?.macwrite) {
      active.macwrite.style = id.slice(6) as MacTextStyle;
      this.dirty = true;
      return;
    }
    if (id.startsWith('size:') && active?.macwrite) {
      active.macwrite.fontSize = Number(id.slice(5)) as 9 | 10 | 12 | 14 | 18;
      this.dirty = true;
      return;
    }

    // Finder Views / Labels / Special
    if (id.startsWith('view:')) {
      const mode = id.slice(5) as MacViewMode;
      if (active?.finder) {
        active.finder.viewMode = mode;
        this.dirty = true;
      }
      return;
    }
    if (id.startsWith('label:')) {
      const tag = id.slice(6) as MacLabelTag;
      const p =
        active?.finder?.selectedPaths[0] ??
        this.desktopIcons.find((d) => d.id === this.selectedDesktopIconId)?.path;
      if (p) {
        this.vfs = setMacNodeLabel(this.vfs, p, tag);
        saveMacVfs(this.vfs);
        this.dirty = true;
      }
      return;
    }
    if (id === 'special:cleanup') {
      const hd = this.desktopIcons.find((i) => i.id === 'mac_hd');
      const fl = this.desktopIcons.find((i) => i.id === 'mac_floppy');
      const tr = this.desktopIcons.find((i) => i.id === 'mac_trash');
      if (hd) { hd.x = 436; hd.y = 34; }
      if (fl) { fl.x = 436; fl.y = 96; }
      if (tr) { tr.x = 436; tr.y = 280; }
      this.saveDesktopIcons();
      this.dirty = true;
      return;
    }
    if (id === 'special:emptytrash') {
      this.vfs = emptyMacTrash(this.vfs);
      saveMacVfs(this.vfs);
      this.syncFloppyIconState();
      macAudio.playSystemBeep(this.settings.beepSound);
      this.dirty = true;
      return;
    }
    if (id === 'special:erasedisk' && this.floppy.insertedDiskId) {
      this.openEraseDisk();
      return;
    }
    if (id === 'special:eject') {
      this.ejectFloppyDisk();
      return;
    }
    if (id === 'special:multifinder') {
      this.settings.multiFinder = !this.settings.multiFinder;
      this.saveSettings();
      this.dirty = true;
      return;
    }
    if (id === 'special:restart') {
      this.reboot();
      return;
    }
    if (id === 'special:shutdown') {
      this.shutDown();
    }
  }

  public openVfsPath(path: string): void {
    const node = this.vfs.nodes[path];
    if (!node) return;
    if (node.type === 'dir') {
      this.openFolder(path);
      return;
    }
    if (node.content.startsWith('APP:')) {
      this.openApp(node.content.slice(4) as MacAppId);
      return;
    }
    if (node.kind === 'MacPaint Document') {
      this.openApp('macpaint', { filePath: path });
      return;
    }
    if (node.kind === 'TeachText Document') {
      this.openApp('macwrite', { filePath: path });
      return;
    }
    this.openGetInfo(path);
  }

  public openFolder(folderPath: string): void {
    const existing = this.windows.find((w) => w.app === 'finder' && w.finder?.folderPath === folderPath);
    if (existing) {
      this.focusWindow(existing.id);
      return;
    }
    const node = this.vfs.nodes[folderPath];
    const offset = (this.windows.length % 5) * 16;
    const win: MacWindow = {
      id: `win_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      app: 'finder',
      title: node?.name ?? folderPath,
      x: 24 + offset,
      y: 34 + offset,
      w: 360,
      h: 230,
      minW: 190,
      minH: 130,
      zIndex: ++this.zCounter,
      hasClose: true,
      hasZoom: true,
      hasGrow: true,
      finder: {
        folderPath,
        viewMode: 'icon',
        selectedPaths: [],
        scrollY: 0,
      },
    };
    this.windows.push(win);
    this.focusWindow(win.id);
  }

  public openGetInfo(targetPath: string): void {
    const node = this.vfs.nodes[targetPath];
    if (!node) return;
    const win: MacWindow = {
      id: `info_${Date.now()}`,
      app: 'getinfo',
      title: `${node.name} Info`,
      x: 118,
      y: 48,
      w: 248,
      h: 220,
      minW: 248,
      minH: 220,
      zIndex: ++this.zCounter,
      hasClose: true,
      hasZoom: false,
      hasGrow: false,
      getinfo: { targetPath, commentInput: node.comments ?? '' },
    };
    this.windows.push(win);
    this.focusWindow(win.id);
  }

  public openEraseDisk(): void {
    const fNode = this.vfs.nodes['Floppy:'];
    if (!fNode) return;
    const win: MacWindow = {
      id: `erase_${Date.now()}`,
      app: 'erasedisk',
      title: 'Erase Disk',
      x: 120,
      y: 96,
      w: 272,
      h: 126,
      minW: 272,
      minH: 126,
      zIndex: ++this.zCounter,
      hasClose: true,
      hasZoom: false,
      hasGrow: false,
      erasedisk: { targetPath: 'Floppy:', diskName: fNode.name },
    };
    this.windows.push(win);
    this.focusWindow(win.id);
  }

  public openFileDialog(mode: 'open' | 'save', targetApp: 'macpaint' | 'macwrite', targetWinId: string): void {
    const win: MacWindow = {
      id: `fdlg_${Date.now()}`,
      app: 'filedialog',
      title: mode === 'open' ? 'Open File' : 'Save File As',
      x: 100,
      y: 66,
      w: 312,
      h: 204,
      minW: 312,
      minH: 204,
      zIndex: ++this.zCounter,
      hasClose: true,
      hasZoom: false,
      hasGrow: false,
      filedialog: {
        mode,
        targetApp,
        targetWinId,
        currentDir: 'Macintosh HD:Documents',
        fileName: targetApp === 'macpaint' ? 'Artwork.paint' : 'Untitled Note',
        selectedPath: null,
      },
    };
    this.windows.push(win);
    this.focusWindow(win.id);
  }

  public openApp(app: MacAppId, opts?: { filePath?: string }): void {
    // Single-tasking System 6 hides Finder windows when opening major applications unless MultiFinder is on
    const isMajorApp = app === 'macpaint' || app === 'macwrite' || app === 'shufflepuck';
    if (isMajorApp && !this.settings.multiFinder) {
      this.windows = this.windows.filter((w) => w.id === 'keep_none');
    }

    const existing = this.windows.find((w) => w.app === app && !opts?.filePath);
    if (existing) {
      this.focusWindow(existing.id);
      return;
    }

    const id = `${app}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    let win: MacWindow;

    switch (app) {
      case 'about':
        win = {
          id,
          app,
          title: 'About the Finder',
          x: 92,
          y: 72,
          w: 328,
          h: 176,
          minW: 328,
          minH: 176,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: false,
          hasGrow: false,
        };
        break;

      case 'calculator':
        win = {
          id,
          app,
          title: 'Calculator',
          x: 178,
          y: 52,
          w: 152,
          h: 214,
          minW: 152,
          minH: 214,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: false,
          hasGrow: false,
          calculator: { display: '0', acc: null, op: null, resetNext: false },
        };
        break;

      case 'alarm':
        win = {
          id,
          app,
          title: 'Alarm Clock',
          x: 156,
          y: 66,
          w: 204,
          h: 112,
          minW: 204,
          minH: 52,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: false,
          hasGrow: false,
          alarm: { expanded: true, alarmEnabled: false, alarmHour: 9, alarmMinute: 0, mode: 'clock' },
        };
        break;

      case 'notepad':
        win = {
          id,
          app,
          title: 'Note Pad',
          x: 128,
          y: 48,
          w: 244,
          h: 222,
          minW: 244,
          minH: 222,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: false,
          hasGrow: false,
          notepad: { page: 0, pages: [...this.notepadPages], cursor: this.notepadPages[0]?.length ?? 0 },
        };
        break;

      case 'scrapbook':
        win = {
          id,
          app,
          title: 'Scrapbook',
          x: 108,
          y: 44,
          w: 296,
          h: 234,
          minW: 296,
          minH: 234,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: false,
          hasGrow: false,
          scrapbook: { index: 0 },
        };
        break;

      case 'keycaps':
        win = {
          id,
          app,
          title: 'Key Caps',
          x: 68,
          y: 56,
          w: 376,
          h: 210,
          minW: 376,
          minH: 210,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: false,
          hasGrow: false,
          keycaps: { shift: false, option: false, caps: false, sampleText: 'Macintosh Plus 1986' },
        };
        break;

      case 'puzzle': {
        const p = createPuzzle(38);
        win = {
          id,
          app,
          title: 'Puzzle',
          x: 162,
          y: 56,
          w: 186,
          h: 216,
          minW: 186,
          minH: 216,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: false,
          hasGrow: false,
          puzzle: p,
        };
        break;
      }

      case 'chooser':
        win = {
          id,
          app,
          title: 'Chooser',
          x: 84,
          y: 48,
          w: 344,
          h: 228,
          minW: 344,
          minH: 228,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: false,
          hasGrow: false,
          chooser: { appleTalk: true, selectedDriver: 'ImageWriter', port: 'Printer' },
        };
        break;

      case 'controlpanel':
        win = {
          id,
          app,
          title: 'Control Panel',
          x: 72,
          y: 40,
          w: 368,
          h: 252,
          minW: 368,
          minH: 252,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: false,
          hasGrow: false,
          controlPanel: {
            section: 'general',
            editingPattern: [...this.settings.desktopPattern],
            patternPresetIdx: 0,
          },
        };
        break;

      case 'macpaint': {
        let bits = createMacPaintBuffer(340, 230);
        let title = 'Untitled';
        let filePath: string | null = null;
        if (opts?.filePath && this.vfs.nodes[opts.filePath]) {
          const dec = decodeMacPaintBits(this.vfs.nodes[opts.filePath].content);
          if (dec && dec.w === 340 && dec.h === 230) {
            bits = dec.bits;
          }
          title = this.vfs.nodes[opts.filePath].name;
          filePath = opts.filePath;
        }
        win = {
          id,
          app,
          title,
          x: 12,
          y: 26,
          w: 486,
          h: 306,
          minW: 400,
          minH: 260,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: true,
          hasGrow: true,
          macpaint: {
            filePath,
            width: 340,
            height: 230,
            bits,
            previewBits: null,
            tool: 'pencil',
            patternIndex: 1, // Black
            lineWidth: 1,
            fatBits: false,
            fatScrollX: 120,
            fatScrollY: 80,
            scrollX: 0,
            scrollY: 0,
            isDrawing: false,
            startX: 0,
            startY: 0,
            lastX: 0,
            lastY: 0,
            selection: null,
            undoBits: null,
            dirty: false,
          },
        };
        break;
      }

      case 'macwrite': {
        let text = 'Dear Macintosh Owner,\n\nTry changing Font, Style, or Alignment above!';
        let font: MacFontName = 'New York';
        let fontSize: 9 | 10 | 12 | 14 | 18 = 12;
        let style: MacTextStyle = 'plain';
        let align: 'left' | 'center' | 'right' = 'left';
        let title = 'Untitled';
        let filePath: string | null = null;
        if (opts?.filePath && this.vfs.nodes[opts.filePath]) {
          const node = this.vfs.nodes[opts.filePath];
          title = node.name;
          filePath = opts.filePath;
          try {
            const p = JSON.parse(node.content) as {
              text?: string;
              font?: MacFontName;
              size?: 9 | 10 | 12 | 14 | 18;
              style?: MacTextStyle;
              align?: 'left' | 'center' | 'right';
            };
            if (typeof p.text === 'string') text = p.text;
            if (p.font) font = p.font;
            if (p.size) fontSize = p.size;
            if (p.style) style = p.style;
            if (p.align) align = p.align;
          } catch {
            text = node.content;
          }
        }
        win = {
          id,
          app,
          title,
          x: 34,
          y: 30,
          w: 444,
          h: 288,
          minW: 320,
          minH: 200,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: true,
          hasGrow: true,
          macwrite: {
            filePath,
            text,
            cursor: text.length,
            font,
            fontSize,
            style,
            align,
            scrollLine: 0,
            dirty: false,
          },
        };
        break;
      }

      case 'shufflepuck':
        win = {
          id,
          app,
          title: 'ShufflePuck 86',
          x: 96,
          y: 34,
          w: 316,
          h: 274,
          minW: 316,
          minH: 274,
          zIndex: ++this.zCounter,
          hasClose: true,
          hasZoom: false,
          hasGrow: false,
          shufflepuck: { game: createShufflePuck() },
        };
        break;

      default:
        return;
    }

    this.windows.push(win);
    this.focusWindow(win.id);
  }

  public focusWindow(id: string): void {
    const w = this.windows.find((win) => win.id === id);
    if (!w) return;
    w.zIndex = ++this.zCounter;
    this.activeWindowId = id;
    this.dirty = true;
  }

  public closeWindow(id: string): void {
    this.windows = this.windows.filter((w) => w.id !== id);
    if (this.activeWindowId === id) {
      const sorted = [...this.windows].sort((a, b) => b.zIndex - a.zIndex);
      this.activeWindowId = sorted[0]?.id ?? null;
    }
    this.dirty = true;
  }

  public toggleZoomWindow(id: string): void {
    const w = this.windows.find((win) => win.id === id);
    if (!w || !w.hasZoom) return;
    if (w.zoomed && w.restoreRect) {
      w.x = w.restoreRect.x;
      w.y = w.restoreRect.y;
      w.w = w.restoreRect.w;
      w.h = w.restoreRect.h;
      w.zoomed = false;
    } else {
      w.restoreRect = { x: w.x, y: w.y, w: w.w, h: w.h };
      w.x = 4;
      w.y = MAC_MENU_H + 4;
      w.w = MAC_WIDTH - 8;
      w.h = MAC_HEIGHT - MAC_MENU_H - 8;
      w.zoomed = true;
    }
    this.dirty = true;
  }

  public saveMacPaintToPath(win: MacWindow, path: string): void {
    if (!win.macpaint) return;
    const idx = path.lastIndexOf(':');
    const parent = idx > 0 ? path.slice(0, idx) : 'Macintosh HD:Documents';
    const name = idx > 0 ? path.slice(idx + 1) : path;
    const encoded = encodeMacPaintBits(win.macpaint.width, win.macpaint.height, win.macpaint.bits);
    const res = writeMacFile(this.vfs, parent, name, 'MacPaint Document', encoded, 18);
    this.vfs = res.vfs;
    saveMacVfs(this.vfs);
    win.macpaint.filePath = res.path;
    win.macpaint.dirty = false;
    win.title = this.vfs.nodes[res.path]?.name ?? name;
    this.dirty = true;
  }

  public saveMacWriteToPath(win: MacWindow, path: string): void {
    if (!win.macwrite) return;
    const idx = path.lastIndexOf(':');
    const parent = idx > 0 ? path.slice(0, idx) : 'Macintosh HD:Documents';
    const name = idx > 0 ? path.slice(idx + 1) : path;
    const payload = JSON.stringify({
      font: win.macwrite.font,
      size: win.macwrite.fontSize,
      style: win.macwrite.style,
      align: win.macwrite.align,
      text: win.macwrite.text,
    });
    const res = writeMacFile(this.vfs, parent, name, 'TeachText Document', payload, 4);
    this.vfs = res.vfs;
    saveMacVfs(this.vfs);
    win.macwrite.filePath = res.path;
    win.macwrite.dirty = false;
    win.title = this.vfs.nodes[res.path]?.name ?? name;
    this.dirty = true;
  }

  private stampPaintSelection(mp: NonNullable<MacWindow['macpaint']>): void {
    const sel = mp.selection;
    if (!sel) return;
    for (let sy = 0; sy < sel.h; sy++) {
      for (let sx = 0; sx < sel.w; sx++) {
        const px = sel.x + sx;
        const py = sel.y + sy;
        if (px >= 0 && py >= 0 && px < mp.width && py < mp.height) {
          if (!sel.mask || sel.mask[sy * sel.w + sx]) {
            if (sel.bits[sy * sel.w + sx]) {
              mp.bits[py * mp.width + px] = 1;
            }
          }
        }
      }
    }
  }

  public applyCalculatorKey(win: MacWindow, key: string): void {
    const c = win.calculator;
    if (!c) return;
    if (key === 'C') {
      c.display = '0';
      c.acc = null;
      c.op = null;
      c.resetNext = false;
      return;
    }
    if (/^[0-9]$/.test(key)) {
      if (c.resetNext || c.display === '0') {
        c.display = key;
        c.resetNext = false;
      } else if (c.display.length < 11) {
        c.display += key;
      }
      return;
    }
    if (key === '.') {
      if (c.resetNext) {
        c.display = '0.';
        c.resetNext = false;
      } else if (!c.display.includes('.')) {
        c.display += '.';
      }
      return;
    }
    const cur = parseFloat(c.display) || 0;
    const evalPending = () => {
      if (c.acc === null || !c.op) return cur;
      if (c.op === '+') return c.acc + cur;
      if (c.op === '-') return c.acc - cur;
      if (c.op === '*') return c.acc * cur;
      if (c.op === '/') return cur === 0 ? 0 : c.acc / cur;
      return cur;
    };

    if (key === '=') {
      const res = evalPending();
      c.display = String(Number(res.toFixed(6))).slice(0, 12);
      c.acc = null;
      c.op = null;
      c.resetNext = true;
      return;
    }
    if (['+', '-', '*', '/'].includes(key)) {
      const res = evalPending();
      c.acc = res;
      c.op = key;
      c.display = String(Number(res.toFixed(6))).slice(0, 12);
      c.resetNext = true;
    }
  }

  public onPointerMove(x: number, y: number): void {
    const cx = Math.max(0, Math.min(MAC_WIDTH - 1, x));
    const cy = Math.max(0, Math.min(MAC_HEIGHT - 1, y));
    this.cursorX = cx;
    this.cursorY = cy;

    if (this.bootPhase !== 'desktop') return;

    const drag = this.dragState;
    if (drag) {
      if (drag.kind === 'win_move') {
        const w = this.windows.find((win) => win.id === drag.winId);
        if (w) {
          w.x = Math.max(-w.w + 48, Math.min(MAC_WIDTH - 28, drag.origX + (cx - drag.startX)));
          w.y = Math.max(MAC_MENU_H, Math.min(MAC_HEIGHT - 18, drag.origY + (cy - drag.startY)));
        }
      } else if (drag.kind === 'win_grow') {
        const w = this.windows.find((win) => win.id === drag.winId);
        if (w) {
          w.w = Math.max(w.minW, Math.min(MAC_WIDTH - w.x - 2, drag.origW + (cx - drag.startX)));
          w.h = Math.max(w.minH, Math.min(MAC_HEIGHT - w.y - 2, drag.origH + (cy - drag.startY)));
        }
      } else if (drag.kind === 'icon') {
        const dx = cx - drag.startX;
        const dy = cy - drag.startY;
        if (Math.hypot(dx, dy) > 3) drag.moved = true;
        const ic = this.desktopIcons.find((d) => d.id === drag.iconId);
        if (ic && drag.moved) {
          ic.x = Math.max(6, Math.min(MAC_WIDTH - 48, drag.origX + dx));
          ic.y = Math.max(MAC_MENU_H + 4, Math.min(MAC_HEIGHT - 44, drag.origY + dy));
        }
      } else if (drag.kind === 'marquee') {
        drag.curX = cx;
        drag.curY = cy;
      }
      this.dirty = true;
      return;
    }

    if (this.activeRegion?.onMove) {
      this.activeRegion.onMove(cx - this.activeRegion.x, cy - this.activeRegion.y);
      this.dirty = true;
      return;
    }

    // ShufflePuck tracks mouse seamlessly when pointer is inside table hit region
    const spReg = this.hitRegions.find(
      (r) =>
        r.id.startsWith('shufflepuck_table:') &&
        cx >= r.x &&
        cx <= r.x + r.w &&
        cy >= r.y &&
        cy <= r.y + r.h
    );
    if (spReg?.onMove) {
      spReg.onMove(cx - spReg.x, cy - spReg.y);
    }

    // Determine hover cursor
    let nextCursor: MacCursorKind = 'arrow';
    for (let i = this.hitRegions.length - 1; i >= 0; i--) {
      const r = this.hitRegions[i];
      if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h && r.cursor) {
        nextCursor = r.cursor;
        break;
      }
    }
    this.cursorKind = nextCursor;
    this.dirty = true;
  }

  public onPointerDown(x: number, y: number): void {
    const cx = Math.max(0, Math.min(MAC_WIDTH - 1, x));
    const cy = Math.max(0, Math.min(MAC_HEIGHT - 1, y));
    this.cursorX = cx;
    this.cursorY = cy;

    if (this.bootPhase === 'startup' || this.bootPhase === 'happymac' || this.bootPhase === 'welcome') {
      return;
    }
    if (this.bootPhase === 'shutdown' || this.bootPhase === 'off') {
      // Check shutdown Restart button
      for (let i = this.hitRegions.length - 1; i >= 0; i--) {
        const r = this.hitRegions[i];
        if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h && r.onDown) {
          r.onDown(cx - r.x, cy - r.y);
          return;
        }
      }
      return;
    }

    // Commit pending rename on outside click
    if (this.renameState) {
      this.commitRename();
    }

    // Bomb dialog traps all input except its Restart button
    if (this.bombError) {
      for (let i = this.hitRegions.length - 1; i >= 0; i--) {
        const r = this.hitRegions[i];
        if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h && r.onDown) {
          r.onDown(cx - r.x, cy - r.y);
          return;
        }
      }
      macAudio.playSystemBeep(this.settings.beepSound);
      return;
    }

    // Hit test top-most interactive regions (rendered in z-order back-to-front)
    for (let i = this.hitRegions.length - 1; i >= 0; i--) {
      const r = this.hitRegions[i];
      if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) {
        if (r.onDown) {
          this.activeRegion = r;
          r.onDown(cx - r.x, cy - r.y);
          this.dirty = true;
          return;
        }
      }
    }

    // Clicked open desktop background
    this.openMenuId = null;
    this.selectedDesktopIconId = null;
    this.selectedDesktopIds.clear();
    this.activeWindowId = null;
    this.dragState = { kind: 'marquee', startX: cx, startY: cy, curX: cx, curY: cy, winId: null };
    this.dirty = true;
  }

  public onDoubleClick(x: number, y: number): void {
    const cx = Math.max(0, Math.min(MAC_WIDTH - 1, x));
    const cy = Math.max(0, Math.min(MAC_HEIGHT - 1, y));
    if (this.bootPhase !== 'desktop' || this.bombError) return;

    for (let i = this.hitRegions.length - 1; i >= 0; i--) {
      const r = this.hitRegions[i];
      if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h && r.onDblClick) {
        r.onDblClick();
        this.dirty = true;
        return;
      }
    }
  }

  public onPointerUp(x: number, y: number): void {
    const cx = Math.max(0, Math.min(MAC_WIDTH - 1, x));
    const cy = Math.max(0, Math.min(MAC_HEIGHT - 1, y));
    this.cursorX = cx;
    this.cursorY = cy;

    const drag = this.dragState;
    if (drag) {
      if (drag.kind === 'icon' && drag.moved) {
        const dragged = this.desktopIcons.find((d) => d.id === drag.iconId);
        const trash = this.desktopIcons.find((d) => d.id === 'mac_trash');
        if (
          dragged &&
          trash &&
          dragged.id === 'mac_floppy' &&
          Math.hypot(dragged.x - trash.x, dragged.y - trash.y) < 36
        ) {
          // Dragging floppy onto Trash ejects disk on System 6!
          this.ejectFloppyDisk();
        } else {
          this.saveDesktopIcons();
        }
      } else if (drag.kind === 'marquee') {
        const minX = Math.min(drag.startX, drag.curX);
        const maxX = Math.max(drag.startX, drag.curX);
        const minY = Math.min(drag.startY, drag.curY);
        const maxY = Math.max(drag.startY, drag.curY);
        if (maxX - minX > 5 || maxY - minY > 5) {
          if (!drag.winId) {
            this.selectedDesktopIds.clear();
            for (const ic of this.desktopIcons) {
              if (ic.x + 28 >= minX && ic.x <= maxX && ic.y + 32 >= minY && ic.y <= maxY) {
                this.selectedDesktopIds.add(ic.id);
                this.selectedDesktopIconId = ic.id;
              }
            }
          }
        }
      }
      this.dragState = null;
      this.dirty = true;
    }

    if (this.activeRegion?.onUp) {
      this.activeRegion.onUp(cx - this.activeRegion.x, cy - this.activeRegion.y);
      this.dirty = true;
    }
    this.activeRegion = null;
  }

  public commitRename(): void {
    if (!this.renameState) return;
    const clean = this.renameState.text.trim();
    if (clean) {
      const res = renameMacNode(this.vfs, this.renameState.targetPath, clean);
      this.vfs = res.vfs;
      saveMacVfs(this.vfs);
      this.syncFloppyIconState();
      this.saveDesktopIcons();
    }
    this.renameState = null;
    this.dirty = true;
  }

  public onKeyDown(e: KeyboardEvent): boolean {
    if (this.bootPhase !== 'desktop') return false;

    this.keyCapsPressed.add(e.code);

    // Command shortcuts (Alt or Meta+key in browser so Ctrl/Cmd don't fight OS tabs)
    const isCmd = e.metaKey || e.ctrlKey;
    if (isCmd && !this.bombError) {
      const k = e.key.toLowerCase();
      if (k === 'e') { this.executeMenuAction('special:eject'); return true; }
      if (k === 'w') { this.executeMenuAction('file:close'); return true; }
      if (k === 'd') { this.executeMenuAction('file:duplicate'); return true; }
      if (k === 'i') { this.executeMenuAction('file:getinfo'); return true; }
      if (k === 's') { this.executeMenuAction('file:save_doc'); return true; }
      if (k === 'o') { this.executeMenuAction('file:open_doc'); return true; }
      if (k === 'z') { this.executeMenuAction('edit:undo'); return true; }
      if (k === 'c') { this.executeMenuAction('edit:copy'); return true; }
      if (k === 'v') { this.executeMenuAction('edit:paste'); return true; }
      if (k === 'x') { this.executeMenuAction('edit:cut'); return true; }
    }

    if (this.renameState) {
      if (e.key === 'Enter') {
        this.commitRename();
        return true;
      }
      if (e.key === 'Escape') {
        this.renameState = null;
        this.dirty = true;
        return true;
      }
      if (e.key === 'Backspace') {
        this.renameState.text = this.renameState.text.slice(0, -1);
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1) {
        this.renameState.text = (this.renameState.text + e.key).slice(0, 24);
        this.dirty = true;
        return true;
      }
      return false;
    }

    const active = this.activeWindow;
    if (!active) return false;

    if (active.app === 'filedialog' && active.filedialog && active.filedialog.mode === 'save') {
      if (e.key === 'Backspace') {
        active.filedialog.fileName = active.filedialog.fileName.slice(0, -1);
        this.dirty = true;
        return true;
      }
      if (e.key === 'Enter') {
        const targetWin = this.windows.find((w) => w.id === active.filedialog!.targetWinId);
        if (targetWin) {
          const full = `${active.filedialog.currentDir}:${active.filedialog.fileName.trim() || 'Untitled'}`;
          if (active.filedialog.targetApp === 'macpaint') this.saveMacPaintToPath(targetWin, full);
          else this.saveMacWriteToPath(targetWin, full);
        }
        this.closeWindow(active.id);
        return true;
      }
      if (e.key.length === 1) {
        active.filedialog.fileName = (active.filedialog.fileName + e.key).slice(0, 24);
        this.dirty = true;
        return true;
      }
    }

    if (active.app === 'macwrite' && active.macwrite) {
      const mw = active.macwrite;
      if (e.key === 'Backspace') {
        if (mw.cursor > 0) {
          mw.text = mw.text.slice(0, mw.cursor - 1) + mw.text.slice(mw.cursor);
          mw.cursor--;
          mw.dirty = true;
          this.dirty = true;
        }
        return true;
      }
      if (e.key === 'Enter') {
        mw.text = mw.text.slice(0, mw.cursor) + '\n' + mw.text.slice(mw.cursor);
        mw.cursor++;
        mw.dirty = true;
        this.dirty = true;
        return true;
      }
      if (e.key === 'ArrowLeft') {
        mw.cursor = Math.max(0, mw.cursor - 1);
        this.dirty = true;
        return true;
      }
      if (e.key === 'ArrowRight') {
        mw.cursor = Math.min(mw.text.length, mw.cursor + 1);
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1) {
        mw.text = mw.text.slice(0, mw.cursor) + e.key + mw.text.slice(mw.cursor);
        mw.cursor++;
        mw.dirty = true;
        this.dirty = true;
        return true;
      }
    }

    if (active.app === 'notepad' && active.notepad) {
      const np = active.notepad;
      const pageTxt = np.pages[np.page] ?? '';
      if (e.key === 'Backspace') {
        if (pageTxt.length > 0) {
          np.pages[np.page] = pageTxt.slice(0, -1);
          this.notepadPages[np.page] = np.pages[np.page];
          this.saveNotepad();
          this.dirty = true;
        }
        return true;
      }
      if (e.key === 'Enter') {
        np.pages[np.page] = pageTxt + '\n';
        this.notepadPages[np.page] = np.pages[np.page];
        this.saveNotepad();
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1 && pageTxt.length < 320) {
        np.pages[np.page] = pageTxt + e.key;
        this.notepadPages[np.page] = np.pages[np.page];
        this.saveNotepad();
        this.dirty = true;
        return true;
      }
    }

    if (active.app === 'calculator') {
      if (/^[0-9.+\-*/=]$/.test(e.key)) {
        this.applyCalculatorKey(active, e.key);
        this.dirty = true;
        return true;
      }
      if (e.key === 'Enter') {
        this.applyCalculatorKey(active, '=');
        this.dirty = true;
        return true;
      }
      if (e.key === 'Escape' || e.key.toLowerCase() === 'c') {
        this.applyCalculatorKey(active, 'C');
        this.dirty = true;
        return true;
      }
    }

    if (active.app === 'keycaps' && active.keycaps) {
      if (e.key === 'Backspace') {
        active.keycaps.sampleText = active.keycaps.sampleText.slice(0, -1);
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1) {
        active.keycaps.sampleText = (active.keycaps.sampleText + e.key).slice(-32);
        this.dirty = true;
        return true;
      }
    }

    return false;
  }

  public onKeyUp(e: KeyboardEvent): void {
    this.keyCapsPressed.delete(e.code);
    this.dirty = true;
  }

  // MacPaint helper invoked by renderer hitRegions
  public applyMacPaintDown(win: MacWindow, px: number, py: number): void {
    const mp = win.macpaint;
    if (!mp) return;
    const pat = MAC_PATTERNS_38[mp.patternIndex] ?? MAC_PATTERNS_38[1];

    if (mp.tool === 'bucket') {
      mp.undoBits = new Uint8Array(mp.bits);
      paintFloodFill(mp.bits, mp.width, mp.height, px, py, pat);
      mp.dirty = true;
      return;
    }

    mp.isDrawing = true;
    mp.startX = px;
    mp.startY = py;
    mp.lastX = px;
    mp.lastY = py;

    if (mp.tool === 'pencil' || mp.tool === 'brush' || mp.tool === 'eraser' || mp.tool === 'spray') {
      mp.undoBits = new Uint8Array(mp.bits);
      if (mp.tool === 'pencil') {
        const cur = mp.bits[Math.round(py) * mp.width + Math.round(px)];
        const val = cur ? 0 : 1;
        paintLine(mp.bits, mp.width, mp.height, px, py, px, py, 1, val ? MAC_PATTERNS_38[1] : MAC_PATTERNS_38[0], val === 0);
      } else if (mp.tool === 'brush') {
        paintBrushDot(mp.bits, mp.width, mp.height, px, py, mp.lineWidth + 1, pat, false);
      } else if (mp.tool === 'eraser') {
        paintBrushDot(mp.bits, mp.width, mp.height, px, py, 5, pat, true);
      } else if (mp.tool === 'spray') {
        paintSpray(mp.bits, mp.width, mp.height, px, py, pat);
      }
      mp.dirty = true;
    } else if (mp.tool === 'line' || mp.tool === 'rect' || mp.tool === 'rect_fill' || mp.tool === 'roundrect' || mp.tool === 'roundrect_fill' || mp.tool === 'oval' || mp.tool === 'oval_fill') {
      mp.undoBits = new Uint8Array(mp.bits);
      mp.previewBits = new Uint8Array(mp.bits);
    } else if (mp.tool === 'marquee' || mp.tool === 'lasso') {
      mp.selection = { x: Math.round(px), y: Math.round(py), w: 1, h: 1, bits: new Uint8Array(1) };
    }
  }

  public applyMacPaintMove(win: MacWindow, px: number, py: number): void {
    const mp = win.macpaint;
    if (!mp || !mp.isDrawing) return;
    const pat = MAC_PATTERNS_38[mp.patternIndex] ?? MAC_PATTERNS_38[1];

    if (mp.tool === 'pencil') {
      paintLine(mp.bits, mp.width, mp.height, mp.lastX, mp.lastY, px, py, 1, MAC_PATTERNS_38[1], false);
    } else if (mp.tool === 'brush') {
      paintLine(mp.bits, mp.width, mp.height, mp.lastX, mp.lastY, px, py, mp.lineWidth + 2, pat, false);
    } else if (mp.tool === 'eraser') {
      paintLine(mp.bits, mp.width, mp.height, mp.lastX, mp.lastY, px, py, 10, pat, true);
    } else if (mp.tool === 'spray') {
      paintSpray(mp.bits, mp.width, mp.height, px, py, pat);
    } else if (mp.previewBits) {
      mp.bits.set(mp.previewBits);
      if (mp.tool === 'line') {
        paintLine(mp.bits, mp.width, mp.height, mp.startX, mp.startY, px, py, mp.lineWidth, MAC_PATTERNS_38[1], false);
      } else if (mp.tool === 'rect' || mp.tool === 'rect_fill' || mp.tool === 'roundrect' || mp.tool === 'roundrect_fill') {
        paintRectShape(mp.bits, mp.width, mp.height, mp.startX, mp.startY, px, py, mp.tool.endsWith('_fill'), mp.lineWidth, pat);
      } else if (mp.tool === 'oval' || mp.tool === 'oval_fill') {
        paintOvalShape(mp.bits, mp.width, mp.height, mp.startX, mp.startY, px, py, mp.tool === 'oval_fill', mp.lineWidth, pat);
      }
    } else if (mp.tool === 'marquee' || mp.tool === 'lasso') {
      const minX = Math.max(0, Math.min(Math.round(mp.startX), Math.round(px)));
      const maxX = Math.min(mp.width - 1, Math.max(Math.round(mp.startX), Math.round(px)));
      const minY = Math.max(0, Math.min(Math.round(mp.startY), Math.round(py)));
      const maxY = Math.min(mp.height - 1, Math.max(Math.round(mp.startY), Math.round(py)));
      const sw = Math.max(1, maxX - minX + 1);
      const sh = Math.max(1, maxY - minY + 1);
      const selBits = new Uint8Array(sw * sh);
      for (let sy = 0; sy < sh; sy++) {
        for (let sx = 0; sx < sw; sx++) {
          selBits[sy * sw + sx] = mp.bits[(minY + sy) * mp.width + (minX + sx)];
        }
      }
      mp.selection = { x: minX, y: minY, w: sw, h: sh, bits: selBits };
    }

    mp.lastX = px;
    mp.lastY = py;
    mp.dirty = true;
  }

  public applyMacPaintUp(win: MacWindow): void {
    const mp = win.macpaint;
    if (!mp) return;
    mp.isDrawing = false;
    mp.previewBits = null;
  }

  public applyPuzzleTile(win: MacWindow, index: number): void {
    if (!win.puzzle) return;
    const next = movePuzzleTile(win.puzzle, index);
    if (next !== win.puzzle) {
      win.puzzle = next;
      macAudio.playKeyClick(false);
      if (next.solved) {
        macAudio.playSystemBeep(this.settings.beepSound);
      }
      this.dirty = true;
    }
  }

  public shufflePuzzleWin(win: MacWindow): void {
    win.puzzle = createPuzzle(42);
    this.dirty = true;
  }

  public applyControlPanelPattern(win: MacWindow, px: number, py: number): void {
    const cp = win.controlPanel;
    if (!cp) return;
    const row = cp.editingPattern[py] ?? 0;
    const bitMask = 1 << (7 - px);
    cp.editingPattern[py] = row ^ bitMask;
    this.settings.desktopPattern = [...cp.editingPattern];
    this.saveSettings();
    this.dirty = true;
  }

  public cycleBeepatternPreset(win: MacWindow, dir: number): void {
    const cp = win.controlPanel;
    if (!cp) return;
    cp.patternPresetIdx = (cp.patternPresetIdx + dir + DESKTOP_PRESET_PATTERNS.length) % DESKTOP_PRESET_PATTERNS.length;
    cp.editingPattern = [...DESKTOP_PRESET_PATTERNS[cp.patternPresetIdx].bytes];
    this.settings.desktopPattern = [...cp.editingPattern];
    this.saveSettings();
    this.dirty = true;
  }

  public setBeepSound(sound: MacBeepSound): void {
    this.settings.beepSound = sound;
    this.saveSettings();
    macAudio.playSystemBeep(sound);
    this.dirty = true;
  }

  public stepClockOffset(deltaMinutes: number): void {
    this.settings.timeOffsetMinutes += deltaMinutes;
    this.saveSettings();
    this.dirty = true;
  }

  public adjustBrightnessContrast(brightness: number, contrast: number): void {
    this.adjustCrtSettings({ brightness, contrast });
  }

  public adjustCrtSettings(
    partial: Partial<
      Pick<
        MacControlPanelSettings,
        'brightness' | 'contrast' | 'scanlines' | 'curvature' | 'phosphorGlow' | 'sharpness' | 'phosphorTint'
      >
    >
  ): void {
    if (partial.brightness !== undefined) {
      this.settings.brightness = Math.max(0.55, Math.min(1.35, partial.brightness));
    }
    if (partial.contrast !== undefined) {
      this.settings.contrast = Math.max(0.65, Math.min(1.45, partial.contrast));
    }
    if (partial.scanlines !== undefined) {
      this.settings.scanlines = Math.max(0, Math.min(1, partial.scanlines));
    }
    if (partial.curvature !== undefined) {
      this.settings.curvature = Math.max(0, Math.min(1, partial.curvature));
    }
    if (partial.phosphorGlow !== undefined) {
      this.settings.phosphorGlow = Math.max(0, Math.min(1, partial.phosphorGlow));
    }
    if (partial.sharpness !== undefined) {
      this.settings.sharpness = Math.max(0, Math.min(1, partial.sharpness));
    }
    if (partial.phosphorTint !== undefined) {
      this.settings.phosphorTint = partial.phosphorTint;
    }
    this.saveSettings();
    this.dirty = true;
  }

  public resetCrtSettings(): void {
    this.adjustCrtSettings({
      brightness: DEFAULT_SETTINGS.brightness,
      contrast: DEFAULT_SETTINGS.contrast,
      scanlines: DEFAULT_SETTINGS.scanlines,
      curvature: DEFAULT_SETTINGS.curvature,
      phosphorGlow: DEFAULT_SETTINGS.phosphorGlow,
      sharpness: DEFAULT_SETTINGS.sharpness,
      phosphorTint: DEFAULT_SETTINGS.phosphorTint,
    });
  }

  public toggleKeyCapsMod(mod: 'shift' | 'option' | 'caps', win: MacWindow): void {
    if (!win.keycaps) return;
    win.keycaps[mod] = !win.keycaps[mod];
    this.dirty = true;
  }

  public eraseInsertedFloppy(name: string): void {
    if (!this.floppy.insertedDiskId) return;
    this.vfs = eraseMacFloppy(this.vfs, name);
    saveMacVfs(this.vfs);
    this.syncFloppyIconState();
    this.saveDesktopIcons();
    macAudio.playFloppyInsertAndRead(900);
    this.dirty = true;
  }

  public trashVfsPath(path: string): void {
    this.vfs = moveMacNodeToTrash(this.vfs, path);
    saveMacVfs(this.vfs);
    for (const w of this.windows) {
      if (w.finder) {
        w.finder.selectedPaths = w.finder.selectedPaths.filter((p) => p !== path);
      }
    }
    this.syncFloppyIconState();
    this.saveDesktopIcons();
    macAudio.playKeyClick(true);
    this.dirty = true;
  }
}
