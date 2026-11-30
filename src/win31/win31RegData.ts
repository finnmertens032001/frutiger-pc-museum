/** REG.DAT: the registration database of file types. Pure. */
import { scramble } from './win31WriteDoc';

const MAGIC = 'SHCC3.10';
export const REG_PATH = 'C:\\WINDOWS\\REG.DAT';

/** Keys under HKEY_CLASSES_ROOT, such as ".txt" or "txtfile\\shell\\open\\command", and their values. */
export type Registry = Record<string, string>;

export const REG_SEED: Registry = {
  '.txt': 'txtfile',
  txtfile: 'Text File',
  'txtfile\\shell\\open\\command': 'notepad.exe %1',
  'txtfile\\shell\\print\\command': 'notepad.exe /p %1',
  '.wri': 'wrifile',
  wrifile: 'Write Document',
  'wrifile\\shell\\open\\command': 'write.exe %1',
  'wrifile\\shell\\print\\command': 'write.exe /p %1',
  '.bmp': 'PBrush',
  '.pcx': 'PBrush',
  PBrush: 'Paintbrush Picture',
  'PBrush\\shell\\open\\command': 'pbrush.exe %1',
  'PBrush\\shell\\print\\command': 'pbrush.exe /p %1',
  '.crd': 'crdfile',
  crdfile: 'Card File',
  'crdfile\\shell\\open\\command': 'cardfile.exe %1',
  '.cal': 'calfile',
  calfile: 'Calendar File',
  'calfile\\shell\\open\\command': 'calendar.exe %1',
  '.trm': 'trmfile',
  trmfile: 'Terminal Settings',
  'trmfile\\shell\\open\\command': 'terminal.exe %1',
  '.rec': 'recfile',
  recfile: 'Recorder File',
  'recfile\\shell\\open\\command': 'recorder.exe %1',
  '.wav': 'SoundRec',
  SoundRec: 'Sound',
  'SoundRec\\shell\\open\\command': 'SoundRec.exe %1',
  'SoundRec\\shell\\play\\command': 'SoundRec.exe /play /close %1',
  '.mid': 'MPlayer',
  MPlayer: 'Media Clip',
  'MPlayer\\shell\\open\\command': 'mplayer.exe %1',
  '.reg': 'regedit',
  regedit: 'Registration Entries',
  'regedit\\shell\\open\\command': 'regedit.exe %1',
  '.hlp': 'hlpfile',
  hlpfile: 'Help File',
  'hlpfile\\shell\\open\\command': 'winhelp.exe %1',
};

export const encodeReg = (r: Registry): string => MAGIC + scramble(JSON.stringify(r));

export function decodeReg(raw: string | null): Registry | null {
  if (!raw?.startsWith(MAGIC)) return null;
  try {
    return JSON.parse(scramble(raw.slice(MAGIC.length))) as Registry;
  } catch {
    return null;
  }
}

/** The program a document opens with according to REG.DAT, or ''. */
export function regOpenCommand(r: Registry | null, ext: string): string {
  const cls = r?.[`.${ext.toLowerCase()}`];
  return cls ? (r?.[`${cls}\\shell\\open\\command`] ?? '') : '';
}

