// The font files are cut down to the characters the app uses (fonts.css). This reads the two files themselves and
// fails when a word on a screen has a character one of them doesn't, which would show in some other font.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { inOurFonts } from '../engine';

const APP = join(import.meta.dirname, '../..');

/** The characters in a WOFF2 file: its table list, then the character map out of the compressed tables. */
function charsIn(file: string): Set<number> {
  const b = readFileSync(join(APP, 'public/fonts', file));
  let at = 48;
  const base128 = (): number => {
    let v = 0;
    for (;;) {
      const x = b.readUInt8(at++);
      v = v * 128 + (x & 127);
      if (!(x & 128)) return v;
    }
  };
  let offset = 0;
  let cmapAt = -1;
  for (let k = 0; k < b.readUInt16BE(12); k++) {
    const flags = b.readUInt8(at++);
    const tag = flags & 63;
    if (tag === 63) at += 4; // a table with its name written out
    const length = base128();
    // glyf (10) and loca (11) are stored transformed unless marked otherwise; other tables only when marked
    const version = flags >> 6;
    const transformed = tag === 10 || tag === 11 ? version !== 3 : version !== 0;
    if (tag === 0) cmapAt = offset; // cmap
    offset += transformed ? base128() : length;
  }
  const size = b.readUInt32BE(20);
  const cmap = brotliDecompressSync(b.subarray(at, at + size)).subarray(cmapAt);
  const out = new Set<number>();
  for (let k = 0; k < cmap.readUInt16BE(2); k++) {
    const t = cmap.subarray(cmap.readUInt32BE(4 + k * 8 + 4));
    if (t.readUInt16BE(0) !== 4) continue;
    const segs = t.readUInt16BE(6);
    for (let s = 0; s < segs; s += 2)
      for (let c = t.readUInt16BE(16 + segs + s); c <= t.readUInt16BE(14 + s) && c < 0xffff; c++) out.add(c);
  }
  return out;
}

/** Every character written in the app's own code, comments left out. */
function used(): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (dir: string) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, d.name);
      if (d.isDirectory()) {
        if (!/^(dev|__)/.test(d.name)) walk(p);
      } else if (/\.tsx?$/.test(d.name) && !d.name.includes('.test.')) {
        const text = readFileSync(p, 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/(^|\s)\/\/.*$/gm, '');
        for (const c of text) if (c >= ' ') out.set(c, p.slice(APP.length + 1));
      }
    }
  };
  walk(join(APP, 'src'));
  return out;
}

describe.each(['unbounded.woff2', 'figtree.woff2'])('%s', (file) => {
  it('has every character the screens use', () => {
    const have = charsIn(file);
    expect(have.has(0x41), 'the file was read').toBe(true);
    expect([...used()].filter(([c]) => !have.has(c.codePointAt(0) ?? 0))).toEqual([]);
  });
  // a name can have any letter: inOurFonts says which names need the phone's own font
  it('has every letter a name is shown in', () => {
    const have = charsIn(file);
    const said = Array.from({ length: 0x3000 }, (_, c) => c).filter((c) => inOurFonts(String.fromCharCode(c)));
    expect(said.length).toBeGreaterThan(90);
    expect(said.filter((c) => !have.has(c))).toEqual([]);
  });
});
