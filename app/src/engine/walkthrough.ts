import type { Technique } from './curriculum';
import { savedStepId, type SavedPlace } from './saved-place';
import { asFrames } from './steps/frames';
import { stepLesson } from './steps';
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
/** A lesson's frames: the old player's, and what Mastered and Today draw their pictures from. A lesson written as steps
 *  gives them from its own file. */
export async function walkthrough(t: Technique): Promise<WalkthroughFrame[]> {
  const lesson = await stepLesson(t);
  if (lesson) return asFrames(lesson);
  const load = walkthroughLoaders[t];
  if (!load) throw new Error(`no lesson for skill ${String(t)}`);
  return structuredClone((await load()).frames);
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

export async function walkthroughResume(t: Technique, saved: SavedPlace) {
  const frames = await walkthrough(t),
    index = saved.watchFrame ?? 0;
  const legacy = !saved.watchStep && saved.watchFrame !== undefined;
  const id = savedStepId(t, saved);
  const found = frames.findIndex((f) => f.id === id),
    k = found >= 0 ? found : Math.min(index, frames.length - 1);
  return { frames, index: k, step: frames[k]?.id, legacy };
}
