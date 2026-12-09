// WCAG 2.x contrast math for the tokens page and the token tests.

export type RGBA = [r: number, g: number, b: number, a: number];

/** Parses #rgb, #rrggbb, #rrggbbaa, rgb() and rgba(); null for anything else. */
export function parseColor(input: string): RGBA | null {
  const s = input.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (hex?.[1]) {
    let h = hex[1];
    if (h.length === 3) h = h.replace(/./g, (c) => c + c);
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(s);
  if (fn?.[1]) {
    const parts = fn[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const ch = (v: string) => (v.endsWith('%') ? (parseFloat(v) / 100) * 255 : parseFloat(v));
    const alpha =
      parts[3] === undefined ? 1 : parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
    const out: RGBA = [ch(parts[0] ?? ''), ch(parts[1] ?? ''), ch(parts[2] ?? ''), alpha];
    return out.some((v) => Number.isNaN(v)) ? null : out;
  }
  return null;
}

/** A see-through color laid over an opaque one. */
export function over(top: RGBA, under: RGBA): RGBA {
  const a = top[3];
  return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1];
}

export function luminance([r, g, b]: RGBA): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Contrast ratio of text on a background (1 to 21). A see-through text color is laid over the background first. */
export function contrast(fg: string, bg: string): number {
  const b = parseColor(bg);
  const f = parseColor(fg);
  if (!b || !f) throw new Error(`Can't read color: ${!f ? fg : bg}`);
  const fo = over(f, b);
  const [hi, lo] = [luminance(fo), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export type Rating = 'AAA' | 'AA' | 'AA large' | 'fail';
/** For text: 7 AAA, 4.5 AA, 3 large text (and UI parts) only. */
export function rate(ratio: number): Rating {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA large';
  return 'fail';
}
