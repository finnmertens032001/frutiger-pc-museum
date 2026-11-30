/** Program Information Files: how Windows runs an MS-DOS program. Pure. */
import { scramble } from './win31WriteDoc';

export interface Pif {
  program: string;
  title: string;
  params: string;
  dir: string;
  video: 'text' | 'low' | 'high';
  memReq: number;
  memDesired: number;
  emsReq: number;
  emsLimit: number;
  xmsReq: number;
  xmsLimit: number;
  windowed: boolean;
  background: boolean;
  exclusive: boolean;
  closeOnExit: boolean;
  bgPriority: number;
  fgPriority: number;
  detectIdle: boolean;
  fastPaste: boolean;
  allowClose: boolean;
}

export const defaultPif = (): Pif => ({
  program: '',
  title: '',
  params: '',
  dir: '',
  video: 'text',
  memReq: 128,
  memDesired: 640,
  emsReq: 0,
  emsLimit: 1024,
  xmsReq: 0,
  xmsLimit: 1024,
  windowed: false,
  background: false,
  exclusive: false,
  closeOnExit: true,
  bgPriority: 50,
  fgPriority: 100,
  detectIdle: true,
  fastPaste: true,
  allowClose: false,
});

const MAGIC = 'PIF\u00ff';
/** Every .PIF is the same size on disk. */
export const PIF_BYTES = 545;

export function encodePif(p: Pif): string {
  return MAGIC + scramble(JSON.stringify(p));
}

/** Reads a .PIF. The two that came with Windows hold no data of their own: both start COMMAND.COM. */
export function decodePif(raw: string, name: string): Pif | null {
  if (raw === '') {
    const up = name.toUpperCase();
    if (up === 'DOSPRMPT.PIF') return { ...defaultPif(), program: 'COMMAND.COM', title: 'MS-DOS Prompt', memReq: 256 };
    if (up === '_DEFAULT.PIF') return { ...defaultPif(), program: '_DEFAULT.BAT' };
    return null;
  }
  if (!raw.startsWith(MAGIC)) return null;
  try {
    return { ...defaultPif(), ...JSON.parse(scramble(raw.slice(MAGIC.length))) };
  } catch {
    return null;
  }
}

/** The MS-DOS command a PIF starts, or null for a plain prompt. */
export function pifCommand(p: Pif): string | null {
  const prog = p.program.trim().toUpperCase();
  if (!prog || /(^|\\)COMMAND\.COM$/.test(prog) || prog === '_DEFAULT.BAT') return null;
  return `${prog} ${p.params}`.trim();
}
