/** The document Write edits: paragraphs of styled characters, embedded pictures, tabs and page layout. Pure. */
import { packPic, Pic, unpackPic } from './win31Bitmap';

export interface CharStyle {
  family: string;
  pt: number;
  b: boolean;
  i: boolean;
  u: boolean;
  /** 1 superscript, -1 subscript */
  pos: number;
}

export type Align = 'left' | 'center' | 'right' | 'justify';

export interface Para {
  text: string;
  /** Index into Doc.styles for each character of `text`. */
  st: number[];
  align: Align;
  spacing: number;
  /** Indents in inches. */
  left: number;
  right: number;
  first: number;
  /** A picture paragraph holds the single character PIC_CHAR. */
  pic?: Pic;
  picX?: number;
  /** A package from Object Packager: the command its icon runs when it is opened. */
  link?: string;
}

export interface Doc {
  styles: CharStyle[];
  paras: Para[];
  /** Tab stops in inches from the left margin; beyond them a tab moves to the next half inch. */
  tabs: number[];
  header: string;
  footer: string;
  headerFirst: boolean;
  footerFirst: boolean;
  startPage: number;
  margins: { l: number; r: number; t: number; b: number };
}

export const PIC_CHAR = '\ufffc';
export const DEFAULT_STYLE: CharStyle = { family: 'Arial', pt: 10, b: false, i: false, u: false, pos: 0 };

export function newPara(like?: Para): Para {
  return { text: '', st: [], align: like?.align ?? 'left', spacing: like?.spacing ?? 1, left: like?.left ?? 0, right: like?.right ?? 0, first: like?.first ?? 0 };
}

export function newDoc(): Doc {
  return { styles: [{ ...DEFAULT_STYLE }], paras: [newPara()], tabs: [], header: '', footer: '', headerFirst: false, footerFirst: false, startPage: 1, margins: { l: 1.25, r: 1.25, t: 1, b: 1 } };
}

const sameStyle = (a: CharStyle, b: CharStyle): boolean => a.family === b.family && a.pt === b.pt && a.b === b.b && a.i === b.i && a.u === b.u && a.pos === b.pos;

/** The index of a style in the document, adding it when it is new. */
export function styleId(doc: Doc, s: CharStyle): number {
  const i = doc.styles.findIndex((x) => sameStyle(x, s));
  if (i >= 0) return i;
  doc.styles.push({ ...s });
  return doc.styles.length - 1;
}

export function picPara(pic: Pic, like?: Para): Para {
  return { ...newPara(like), text: PIC_CHAR, st: [0], pic, picX: 0 };
}

/** A document of unformatted text (opening a .TXT file, or building the Read Me). */
export function plainDoc(text: string): Doc {
  const d = newDoc();
  d.paras = text.split('\n').map((ln) => ({ ...newPara(), text: ln, st: new Array<number>(ln.length).fill(0) }));
  return d;
}

export function cloneDoc(d: Doc): Doc {
  return { ...d, styles: d.styles.map((s) => ({ ...s })), paras: d.paras.map((p) => ({ ...p, st: p.st.slice() })), tabs: d.tabs.slice(), margins: { ...d.margins } };
}

export function docText(d: Doc): string {
  return d.paras.map((p) => (p.pic ? '' : p.text)).join('\n');
}

const MAGIC = '1\u00be\u00ab';
const SPLIT = '\u00ff\n';
/** Turns text into the unreadable upper half of the character set and back (file formats that are not plain text). */
export const scramble = (s: string): string => Array.from(s, (c) => String.fromCharCode(c.charCodeAt(0) ^ 0x80)).join('');

type Packed = { a: Align; s: number; l: number; r: number; f: number; runs: Array<[number, number]>; pic?: string; x?: number; k?: string };

/** A .WRI file: a header, the formatting block, then the plain text (which is what TYPE shows). */
export function encodeWri(d: Doc): string {
  const paras: Packed[] = d.paras.map((p) => {
    const runs: Array<[number, number]> = [];
    for (const s of p.st) {
      const last = runs[runs.length - 1];
      if (last && last[0] === s) last[1]++;
      else runs.push([s, 1]);
    }
    const out: Packed = { a: p.align, s: p.spacing, l: p.left, r: p.right, f: p.first, runs };
    if (p.pic) {
      out.pic = packPic(p.pic);
      out.x = p.picX ?? 0;
      if (p.link) out.k = p.link;
    }
    return out;
  });
  const fmt = { styles: d.styles, tabs: d.tabs, header: d.header, footer: d.footer, hf: d.headerFirst, ff: d.footerFirst, start: d.startPage, m: d.margins, paras };
  return MAGIC + scramble(JSON.stringify(fmt)) + SPLIT + d.paras.map((p) => p.text).join('\n');
}

export const isWri = (raw: string): boolean => raw.startsWith(MAGIC);

export function decodeWri(raw: string): Doc | null {
  if (!isWri(raw)) return null;
  const cut = raw.indexOf(SPLIT);
  if (cut < 0) return null;
  try {
    const fmt = JSON.parse(scramble(raw.slice(MAGIC.length, cut)));
    const texts = raw.slice(cut + SPLIT.length).split('\n');
    const d = newDoc();
    d.styles = fmt.styles;
    d.tabs = fmt.tabs ?? [];
    d.header = fmt.header ?? '';
    d.footer = fmt.footer ?? '';
    d.headerFirst = !!fmt.hf;
    d.footerFirst = !!fmt.ff;
    d.startPage = fmt.start ?? 1;
    d.margins = fmt.m ?? d.margins;
    d.paras = (fmt.paras as Packed[]).map((p, i) => {
      const text = texts[i] ?? '';
      const st: number[] = [];
      for (const [s, n] of p.runs) for (let k = 0; k < n; k++) st.push(s < d.styles.length ? s : 0);
      while (st.length < text.length) st.push(st[st.length - 1] ?? 0);
      const para: Para = { text, st: st.slice(0, text.length), align: p.a, spacing: p.s, left: p.l, right: p.r, first: p.f };
      const pic = p.pic ? unpackPic(p.pic) : null;
      if (pic) {
        para.pic = pic;
        para.picX = p.x ?? 0;
        if (p.k) para.link = p.k;
        para.text = PIC_CHAR;
        para.st = [0];
      }
      return para;
    });
    if (!d.paras.length || !d.styles.length) return null;
    return d;
  } catch {
    return null;
  }
}

/** Bytes the document takes on disk: 128-byte pages of header, text, formatting and pictures. */
export function wriBytes(d: Doc): number {
  const text = d.paras.reduce((n, p) => n + (p.pic ? 40 + Math.ceil((p.pic.w * p.pic.h) / 2) : p.text.length) + 2, 0);
  const runs = d.paras.reduce((n, p) => n + new Set(p.st).size, 0);
  const page = (n: number) => Math.ceil(n / 128) * 128;
  return 128 + page(text) + page(runs * 12 + 8) + page(d.paras.length * 10 + 8) + 128 * 3;
}

/** Builds a formatted document from simple marks: "# " heading, "## " subheading, "*word*" bold. Used for the Read Me. */
export function markupDoc(src: string): Doc {
  const d = newDoc();
  const body = styleId(d, { ...DEFAULT_STYLE, family: 'Times New Roman', pt: 10 });
  const bold = styleId(d, { ...d.styles[body], b: true });
  const h1 = styleId(d, { ...DEFAULT_STYLE, family: 'Arial', pt: 14, b: true });
  const h2 = styleId(d, { ...DEFAULT_STYLE, family: 'Arial', pt: 12, b: true });
  d.paras = src.split('\n').map((ln) => {
    const p = newPara();
    let base = body;
    let s = ln;
    if (s.startsWith('## ')) {
      base = h2;
      s = s.slice(3);
    } else if (s.startsWith('# ')) {
      base = h1;
      s = s.slice(2);
      p.align = 'center';
    }
    let on = false;
    for (const ch of s) {
      if (ch === '*' && base === body) {
        on = !on;
        continue;
      }
      p.text += ch;
      p.st.push(on ? bold : base);
    }
    return p;
  });
  return d;
}
