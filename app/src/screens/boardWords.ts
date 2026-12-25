// For tests: what words may point at on a board, and what they name that isn't there. A hint, a question or a reason
// never names a color, a shape or a line the board doesn't show.
import type { BoardProps } from '../ui/board/Board';

const NEVER = /\b(red|blue|orange|purple|yellow|gold|amber|violet|teal|sun|dashed|hatched|shaded|ringed)\b/i;
type Shown = Pick<BoardProps, 'awake' | 'beams' | 'marks' | 'noteMarks'>;

/** What a player can point at on this board, by the words that may be used for it. */
function shows(v: Shown | null, wrong: number): Record<string, boolean> {
  const marks = Object.values(v?.marks ?? {})
    .flat()
    .join();
  const notes = Object.values(v?.noteMarks ?? {})
    .flatMap((m) => Object.values(m ?? {}))
    .join();
  const struck = /cut|keep/.test(notes);
  return {
    green: !!v && (!!v.awake?.length || !!v.beams?.some((b) => !b.outline) || /proof|circle/.test(marks)),
    pink: /alone|open|fill|diamond/.test(marks),
    'pink square': /alone|open|fill/.test(marks),
    circle: marks.includes('circle'),
    diamond: marks.includes('diamond'),
    outlined: !!v?.beams?.some((b) => b.outline) || marks.includes('ring'),
    // only notes are crossed out: a wrong number is flipped
    'crossed out': struck,
    'wrong number': wrong > 0,
    struck,
    flipped: /no|keep/.test(notes),
    highlighted: notes.includes('seen'),
    'marked squares': /proof|circle|diamond/.test(marks),
  };
}
const NAMES: [RegExp, string][] = [
  [/\bgreen\b/i, 'green'],
  [/\bpink\b/i, 'pink'],
  [/\bpink squares?\b/i, 'pink square'],
  [/\bcircles?\b/i, 'circle'],
  [/\bdiamonds?\b/i, 'diamond'],
  [/\boutlined?\b/i, 'outlined'],
  [/\bcrossed[- ]out\b/i, 'crossed out'],
  [/\bstruck\b/i, 'struck'],
  [/\bflipped\b/i, 'flipped'],
  [/\bof your numbers (isn|aren)’t right\b/i, 'wrong number'],
  [/\bhighlighted\b/i, 'highlighted'],
  [/\bmarked squares\b/i, 'marked squares'],
];
/** What the words name that the board doesn't show. */
export function missing(text: string, v: Shown | null, wrong = 0): string[] {
  const on = shows(v, wrong);
  return [NEVER.exec(text)?.[0] ?? '', ...NAMES.flatMap(([re, k]) => (re.test(text) && !on[k] ? [k] : []))].filter(
    Boolean,
  );
}
