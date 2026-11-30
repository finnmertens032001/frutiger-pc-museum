/** Reading and editing Windows .INI text: [Section] headers, Key=Value lines, ';' comments. Names match without regard to case. */

function sectionRange(lines: string[], section: string): [number, number] | null {
  const want = `[${section.toLowerCase()}]`;
  const start = lines.findIndex((l) => l.trim().toLowerCase() === want);
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].trim().startsWith('[')) {
      end = i;
      break;
    }
  }
  return [start, end];
}

function keyOf(line: string): string | null {
  const t = line.trim();
  const eq = t.indexOf('=');
  return eq <= 0 || t.startsWith(';') ? null : t.slice(0, eq).trim();
}

export function iniSection(text: string, section: string): Array<[string, string]> {
  const lines = text.split('\n');
  const range = sectionRange(lines, section);
  if (!range) return [];
  const out: Array<[string, string]> = [];
  for (let i = range[0] + 1; i < range[1]; i++) {
    const k = keyOf(lines[i]);
    if (k) out.push([k, lines[i].slice(lines[i].indexOf('=') + 1).trim()]);
  }
  return out;
}

export function iniGet(text: string, section: string, key: string): string | null {
  const hit = iniSection(text, section).find(([k]) => k.toLowerCase() === key.toLowerCase());
  return hit ? hit[1] : null;
}

/** Sets a value (creating the section when needed); a null value removes the key. */
export function iniSet(text: string, section: string, key: string, value: string | null): string {
  const lines = text.length > 0 ? text.split('\n') : [];
  let range = sectionRange(lines, section);
  if (!range) {
    if (value === null) return text;
    if (lines.length > 0 && lines[lines.length - 1].trim() !== '') lines.push('');
    lines.push(`[${section}]`);
    range = [lines.length - 1, lines.length];
  }
  for (let i = range[0] + 1; i < range[1]; i++) {
    if (keyOf(lines[i])?.toLowerCase() === key.toLowerCase()) {
      if (value === null) lines.splice(i, 1);
      else lines[i] = `${key}=${value}`;
      return lines.join('\n');
    }
  }
  if (value !== null) {
    let at = range[1];
    while (at > range[0] + 1 && lines[at - 1].trim() === '') at--;
    lines.splice(at, 0, `${key}=${value}`);
  }
  return lines.join('\n');
}
