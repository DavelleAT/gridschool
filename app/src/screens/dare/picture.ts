// The picture that goes with a dare, drawn on the phone: the board's colors and the time, no numbers. One solve: every
// square they filled, pale to deep in the order it went in. A reply: whose each square was, whoever had been going for
// less time when they filled it. Always the light colors: whoever gets it may have either.
// Making one is quick enough to do in the tap itself (nothing here waits), so there's always one that's right.
import { useEffect, useState } from 'react';
import { fillOrder, firstThere, inOurFonts, type Solve } from '../../engine';
import { hintWords, timeOf } from './dareModel';

/** tokens.css's own, light (dareModel.test.ts holds them together). */
export const PICTURE_COLORS = {
  ink: '#08221a',
  field: '#22cb90',
  open: '#e0116b',
  line: '#c4d8ce',
  cell: '#ffffff',
} as const;
const PALE = '#ffd3e5';
const W = 1080,
  H = 1350,
  GAP = 9;

const mix = (a: string, b: string, k: number): string => {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [rgb(a), rgb(b)];
  return `rgb(${x.map((v, i) => Math.round(v + ((y[i] ?? 0) - v) * k)).join()})`;
};
function diamond(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  x.beginPath();
  x.moveTo(cx, cy - r);
  x.lineTo(cx + r, cy);
  x.lineTo(cx, cy + r);
  x.lineTo(cx - r, cy);
  x.fill();
}

/** '' where nothing can be drawn. `second`: the reply. */
export function drawPicture(given: readonly number[], first: Solve, second?: Solve): string {
  const { ink, field, open, line, cell } = PICTURE_COLORS;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const x = canvas.getContext('2d');
  if (!x) return '';
  const c = (W - 2 * GAP) / 9;
  const at = (k: number) => k * c + Math.floor(k / 3) * GAP;
  x.fillStyle = ink;
  x.fillRect(0, 0, W, W + GAP);
  const whose = second ? firstThere(given, first, second) : null;
  // a reply with only one of the two orders shows that one; with none, every square is as deep
  const shade = whose ? null : (fillOrder(given, first.at) ?? (second ? fillOrder(given, second.at) : null));
  const green = !!second && !fillOrder(given, first.at);
  given.forEach((n, i) => {
    const l = at(i % 9),
      t = at(Math.floor(i / 9));
    x.fillStyle = cell;
    x.fillRect(l, t, c + 0.5, c + 0.5);
    x.fillStyle = line;
    if (i % 3 !== 2) x.fillRect(l + c - 2, t, 2, c);
    if (Math.floor(i / 9) % 3 !== 2) x.fillRect(l, t + c - 2, c, 2);
    if (n) return;
    if (whose?.[i] === 0) {
      x.fillStyle = open;
      diamond(x, l + c / 2, t + c / 2, c * 0.5);
      return;
    }
    x.fillStyle = whose
      ? field
      : mix(green ? cell : PALE, green ? field : open, green ? 0.2 + (shade?.[i] ?? 1) * 0.8 : (shade?.[i] ?? 1));
    x.fillRect(l, t, c + 0.5, c + 0.5);
  });
  const y = W + GAP,
    h = H - y;
  const put = (s: Solve, left: number, width: number, fill: string, on: string) => {
    x.fillStyle = fill;
    x.fillRect(left, y, width, h);
    x.fillStyle = on;
    x.textBaseline = 'alphabetic';
    const time = timeOf(s.secs);
    let size = second ? 128 : 178;
    x.letterSpacing = '-0.06em';
    do {
      x.font = `800 ${String(size)}px Unbounded, system-ui`;
      size -= 4;
    } while (size > 20 && x.measureText(time).width > width - 88);
    x.fillText(time, left + 40, y + h - 46);
    x.letterSpacing = '0px';
    const say = [s.name, hintWords(s)].filter(Boolean).join(', ');
    x.font = `700 42px ${inOurFonts(s.name) ? 'Figtree, ' : ''}system-ui`;
    if (say) x.fillText(say.slice(0, 1).toUpperCase() + say.slice(1), left + 44, y + 62, width - 88);
  };
  if (second) {
    put(first, 0, (W - GAP) / 2, open, '#ffffff');
    put(second, (W + GAP) / 2, (W - GAP) / 2, field, ink);
    x.fillStyle = ink;
    x.fillRect((W - GAP) / 2, y, GAP, h);
  } else put(first, 0, W, open, '#ffffff');
  return canvas.toDataURL('image/png');
}
export function fileOf(dataUrl: string): File | null {
  const text = dataUrl.split(',')[1];
  if (!text) return null;
  return new File([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))], 'sudoku.png', { type: 'image/png' });
}

/**
 * The picture for what's about to be sent: drawn ahead, once the fonts are here, and again when the name changes.
 * `take`: the file, in the tap; drawn there when the one ahead isn't of this name yet.
 */
export function usePicture(
  given: readonly number[],
  first: Solve | null,
  second?: Solve,
): { url: string; take: () => File | null } {
  const [made, setMade] = useState({ key: '', url: '' });
  const key = JSON.stringify([given, first, second ?? null]);
  useEffect(() => {
    let live = true;
    const [g, a, b] = JSON.parse(key) as [number[], Solve | null, Solve | null];
    if (!a) return;
    // jsdom has no fonts
    const fonts = (document as Partial<Document>).fonts;
    void Promise.allSettled(
      ['800 100px Unbounded', '700 40px Figtree'].map((f) => fonts?.load(f) ?? Promise.resolve([])),
    ).then(() => {
      if (live) setMade({ key, url: drawPicture(g, a, b ?? undefined) });
    });
    return () => {
      live = false;
    };
  }, [key]);
  return {
    url: made.url,
    take: () => (first ? fileOf(made.key === key ? made.url : drawPicture(given, first, second)) : null),
  };
}
