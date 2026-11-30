/** Terminal's settings and the .TRM file that stores them. Pure. */
import { scramble } from './win31WriteDoc';

export interface TermSettings {
  phone: string;
  timeout: number;
  redial: boolean;
  signal: boolean;
  emulation: 'tty' | 'vt100' | 'vt52';
  lineWrap: boolean;
  localEcho: boolean;
  sound: boolean;
  crIn: boolean;
  crOut: boolean;
  columns: number;
  block: boolean;
  blink: boolean;
  bufferLines: number;
  winKeys: boolean;
  baud: number;
  dataBits: number;
  stopBits: string;
  parity: string;
  flow: string;
  port: string;
  dialPrefix: string;
  dialSuffix: string;
  hangup: string;
  originate: string;
  textFlow: string;
  binary: string;
  keys: Array<[string, string]>;
  showKeys: boolean;
}

export const defaultSettings = (): TermSettings => ({
  phone: '',
  timeout: 30,
  redial: false,
  signal: false,
  emulation: 'vt100',
  lineWrap: true,
  localEcho: false,
  sound: true,
  crIn: false,
  crOut: false,
  columns: 80,
  block: true,
  blink: true,
  bufferLines: 100,
  winKeys: true,
  baud: 1200,
  dataBits: 8,
  stopBits: '1',
  parity: 'None',
  flow: 'Xon/Xoff',
  port: 'None',
  dialPrefix: 'ATDT',
  dialSuffix: '',
  hangup: '+++ATH',
  originate: 'ATQ0V1E1S0=0',
  textFlow: 'Standard Flow Control',
  binary: 'XModem/CRC',
  keys: Array.from({ length: 8 }, () => ['', ''] as [string, string]),
  showKeys: false,
});

const MAGIC = 'TRM\u00ff';

export function encodeTrm(s: TermSettings): string {
  return MAGIC + scramble(JSON.stringify(s));
}

export function decodeTrm(raw: string): TermSettings | null {
  if (!raw.startsWith(MAGIC)) return null;
  try {
    return { ...defaultSettings(), ...JSON.parse(scramble(raw.slice(MAGIC.length))) };
  } catch {
    return null;
  }
}
