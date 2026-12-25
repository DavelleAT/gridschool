// What a round of questions needs at its largest: the longest words any of them can say, and the tallest thing to answer
// with. The board's place comes from it once, so it's the same for every question of the round, one asked again, and the
// warm-up before it (F7). It covers every board a skill has, not only the ones dealt, so it never changes between rounds.
import {
  buildDrillTask,
  buildLearnTask,
  drillPlanBase,
  hintRungs,
  hintWords,
  lessonSteps,
  longestWords,
  pool,
  type Checkpoint,
  type DrillKind,
  type DrillStep,
  type Question,
  type Technique,
  type Words,
} from '../../engine';

export interface AskRoom {
  /** changes with the round it's for */
  id: string;
  words: readonly Words[];
  questions: readonly Question[];
}

/** Everything one question might say. */
export const wordsEver = (q: Question): Words[] =>
  longestWords(
    q,
    hintRungs(q).map((_, k) => hintWords({ ...q, hint: k + 1 })),
  );

/** Each board of a skill, for these kinds of question. */
function every(steps: readonly DrillStep[]): Question[] {
  const seen = new Set<string>();
  return steps.flatMap(([t, slot]) =>
    (slot === 'spot' ? (['spot+', 'spot-'] as const) : [slot]).flatMap((kind: DrillKind) => {
      const key = `${String(t)}:${kind}`;
      if (seen.has(key)) return [];
      seen.add(key);
      const pk = kind === 'spot-' ? 'none' : 'drill';
      return pool(t, pk).map((_, i) => buildDrillTask(t, kind, pk, i));
    }),
  );
}
/** The ones that could be the tallest: the longest headlines, the longest lines, and the longest of both together. */
function longest(all: readonly Question[]): Words[] {
  const kinds = new Map<string, Words>();
  for (const q of all)
    for (const w of wordsEver(q)) {
      const k = w.join('|').replace(/\d/g, '0');
      if (!kinds.has(k)) kinds.set(k, w);
    }
  const by = (f: (w: Words) => number, n: number) => [...kinds.values()].sort((a, b) => f(b) - f(a)).slice(0, n);
  const head = (w: Words) => w[0].length,
    line = (w: Words) => (w[1] ?? '').length;
  return [...new Set([...by(head, 8), ...by(line, 10), ...by((w) => head(w) * 2 + line(w), 14)])];
}

const made = new Map<string, AskRoom>();
function roomFor(id: string, questions: () => Question[]): AskRoom {
  let room = made.get(id);
  if (!room) {
    const all = questions();
    made.set(id, (room = { id, questions: all, words: longest(all) }));
  }
  return room;
}
/** A lesson's Practice, its warm-up too. */
export const lessonRoom = (t: Technique): AskRoom =>
  roomFor(`lesson:${String(t)}`, () => [
    ...lessonSteps(t).flatMap((_, i) => buildLearnTask(t, i) ?? []),
    ...every(drillPlanBase(t).map((k): DrillStep => [t, k])),
  ]);
export const checkRoom = (c: Checkpoint): AskRoom => roomFor(`check:${c.id}`, () => every(c.plan));
