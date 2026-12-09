import { LONG_WALKTHROUGHS } from './curriculum';
import type { Technique } from './curriculum';
import { IDS } from './lessons';
import type { Board, CellDigit, Notes } from './types';
import { walkthroughLoaders } from './walkthrough-loaders';

export const TUT_SECS = {
  what: ['What it is', 'What'],
  why: ['Why it works', 'Why'],
  careful: ['Careful', 'Careful'],
  more: ['More examples', 'More'],
  tip: ['Tip', 'Tip'],
  short: ['In short', 'In short'],
} as const;
export type WalkthroughSection = keyof typeof TUT_SECS;
export interface WalkthroughView {
  b: Board;
  m: Notes;
  given: Board;
  corner: Notes | null;
  center: Notes | null;
  key: number[];
  answer: number[];
  picked: number[];
  outline: number[];
  links: CellDigit[];
  ruled: number[];
  red: string[];
  marked: string[];
  bad: number[];
  miss: number[];
  badNotes: string[];
  ghost: CellDigit | null;
  active: number;
  clickable: number[];
  placed: number;
  shade: number[];
  gone: string[];
  dim: boolean;
  keyLabel: string;
  pop?: number;
  hiNotes?: string[] | null;
  ghostLabel?: string | null;
  pencil?: boolean;
  near?: number[];
  only?: number;
  ghosts?: CellDigit[] | null;
  whatIf?: number[];
  outlineLabel?: string;
  redLabel?: string;
  onlySet?: number[] | null;
  chains?: [number, number, number, string?][];
  roles?: [number, string][] | null;
  ghostKeep?: boolean;
  shadeHatch?: boolean;
  shadeLabel?: string;
  markNew?: string[];
  markCut?: string[];
  markMissing?: string[];
}
export interface WalkthroughFrame {
  id: string;
  cap: string;
  sec: WalkthroughSection;
  view: WalkthroughView;
  spot?: boolean;
  rot?: boolean;
  extra?: boolean;
  tip?: boolean;
  short?: boolean;
  why?: boolean;
  aside?: boolean;
  alike?: boolean;
  back?: boolean;
  conn?: boolean;
  breaks?: boolean;
  other?: boolean;
}
export async function walkthrough(t: Technique): Promise<WalkthroughFrame[]> {
  const { frames } = await walkthroughLoaders[t]();
  return structuredClone(frames);
}
export function walkthroughSections(frames: readonly WalkthroughFrame[]) {
  const groups: { sec: WalkthroughSection; ks: number[] }[] = [];
  for (const [index, frame] of frames.entries()) {
    const group = groups.at(-1);
    if (group?.sec === frame.sec) group.ks.push(index);
    else groups.push({ sec: frame.sec, ks: [index] });
  }
  return groups;
}
export function walkthroughDuration(t: Technique, frame: Pick<WalkthroughFrame, 'cap' | 'spot'>) {
  let ms = 10000 + Math.max(0, frame.cap.length - 100) * 40 + (frame.spot ? 2000 : 0);
  if (LONG_WALKTHROUGHS.has(t)) ms *= 1.15;
  return Math.min(16000, Math.round(ms));
}

const WATCH_V34: Record<string, string> = {
  scan: 'area-rule find-digit blocker-0 blocker-1 only-square place turned-board tip',
  notes: 'all-digits check-row check-column check-box remaining-notes placed-digits-only tip',
  nakedsingle: 'look-in-area one-note blockers only-digit place look-alike tip in-short',
  hiddensingle: 'one-digit find-digit blocker-0 blocker-1 only-square notes-back no-other-square place tip',
  elim: 'digit-lands affected-areas stale-notes erase other-digits-stay tip',
  nakedsubset:
    'look-in-area group first-filling second-filling digits-fill-group contradiction erase-zone erase group-sizes tip in-short naked-single-connection center-marks-connection turned-board',
  hiddensubset:
    'look-in-area group first-filling second-filling no-room-in-group contradiction erase-zone erase group-sizes look-alike tip in-short naked-group-connection turned-board',
  pointing:
    'one-digit start-area second-area pattern-squares position-0 position-1 notes-back digit-in-intersection contradiction erase-zone erase look-alike tip in-short corner-marks-connection turned-board',
  boxline:
    'one-digit start-area second-area pattern-squares position-0 position-1 notes-back digit-in-intersection contradiction erase-zone erase look-alike tip in-short pointing-connection turned-board',
  xwing:
    'one-digit base-lines pattern-squares crossing-lines first-filling second-filling notes-back each-base-needs-digit crossing-lines-fill contradiction erase-zone erase look-alike tip in-short strong-links-connection turned-board',
  swordfish:
    'one-digit base-lines pattern-squares crossing-lines first-filling second-filling notes-back each-base-needs-digit crossing-lines-fill contradiction erase-zone erase tip in-short x-wing-connection turned-board',
  xywing:
    'pivot wings first-pivot-digit second-pivot-digit wing-has-digit contradiction erase-zone erase tip in-short turned-board',
  together:
    'partial-puzzle try-patterns try-pointing try-nakedsubset try-xwing move-area pivot wings first-pivot-digit second-pivot-digit erase-zone erase return-to-singles tip',
  strong:
    'one-digit pick-area count-notes two-ends notes-back join-ends first-end second-end neither-end one-end what-next tip in-short strong-link-in-box',
  skyscraper:
    'one-digit candidate-places walls floor roof notes-back floor-shares-line first-floor-digit second-floor-case roof-has-digit contradiction erase-zone erase tip in-short x-wing-connection turned-board',
  kite: 'one-digit candidate-places two-strings knot free-ends notes-back knot-shares-box first-knot-digit second-knot-case free-end-has-digit contradiction erase-zone erase look-alike tip in-short skyscraper-connection turned-board',
  colouring:
    'one-digit linked-squares start-color color-link-0 color-link-1 color-link-2 color-link-3 color-link-4 color-link-5 coloring-complete blue-is-true orange-is-true one-color-true notes-back contradiction erase-zone erase wrap-rule look-alike tip in-short turned-board',
  xyzwing:
    'pivot wings shared-digit first-pivot-digit second-pivot-digit third-pivot-digit one-of-three-has-digit xy-wing-connection pivot-must-see contradiction erase-zone erase look-alike tip in-short turned-board',
  corner:
    'find-digit blockers remaining-squares write-marks digit-lands erase-marks place look-alike tip in-short corner-marks-in-line pointing-preview',
  center:
    'target-square check-areas remaining-digits write-marks digits-land erase-marks place look-alike tip in-short matching-center-marks naked-pair-preview',
  wwing:
    'wings separate-wings strong-link wings-see-ends first-link-end second-link-end wing-has-digit contradiction erase-zone erase look-alike tip in-short xy-wing-connection turned-board',
  er: 'one-digit box-notes row-and-column empty-rectangle box-row box-column other-line strong-link near-and-far-ends near-end far-end sees-both notes-back contradiction erase-zone erase look-alike tip in-short pointing-connection turned-board',
};
export async function walkthroughResume(t: Technique, saved: { watchFrame?: number; watchStep?: string }) {
  const frames = await walkthrough(t),
    index = saved.watchFrame ?? 0;
  const legacy = !saved.watchStep && saved.watchFrame !== undefined;
  const id = legacy ? WATCH_V34[IDS[t] ?? '']?.split(' ')[index] : saved.watchStep;
  const found = frames.findIndex((f) => f.id === id),
    k = found >= 0 ? found : Math.min(index, frames.length - 1);
  return { frames, index: k, step: frames[k]?.id, legacy };
}
