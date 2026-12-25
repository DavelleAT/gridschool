// The save <-> the engine's spot settings (each lesson's spot, learn.how, learn.keep), and which skills Keep sharp
// mixes. Kept out of SpotStream.tsx so Keep sharp can decide, when it opens, whether you're all caught up.
import {
  IDS,
  isDue,
  isSlipping,
  hasSpot,
  keepSkills,
  mixOpen,
  ORDER,
  tIndex,
  type MixRound,
  type SpotProgress as EngineSpot,
  type SpotSettings,
  type Technique,
} from '../../engine';
import {
  didToday,
  localDay,
  readMixHad,
  readMixRound,
  setMixHad,
  setMixRound,
  type Recipe,
  type SaveV1,
  type SpotProgress,
} from '../../save';
import { changeLesson, lessonOf } from './model';

/** The mix's round. One with a skill this version can't ask about isn't gone on with. */
export function mixRoundOf(s: SaveV1): MixRound | undefined {
  const r = readMixRound(s);
  const plan = (r?.plan ?? []).map((id) => tIndex(id) as Technique);
  return r && plan.every(hasSpot) ? { ...r, plan } : undefined;
}
const putMixRound = (r: MixRound): Recipe =>
  setMixRound({ ...r, plan: r.plan.map((t) => IDS[t] ?? ''), got: [...r.got] });

export function spotSettingsOf(s: SaveV1): SpotSettings {
  const skills: SpotSettings['skills'] = {};
  for (const t of ORDER) {
    const sp = s.learn.lessons[IDS[t] ?? '']?.spot;
    if (sp) skills[t] = sp as unknown as EngineSpot;
  }
  const round = mixRoundOf(s);
  return {
    skills,
    ...(round ? { round } : {}),
    how: { keep: s.learn.how.keep, spot: s.learn.how.spot },
    keep: structuredClone(s.learn.keep) as unknown as SpotSettings['keep'],
    had: readMixHad(s).map((id) => tIndex(id) as Technique),
  };
}

export const putSpotSettings =
  (st: SpotSettings): Recipe =>
  (s) => {
    let next = st.had ? setMixHad(st.had.map((t) => IDS[t] ?? ''))(s) : s;
    if (st.round) next = putMixRound(st.round)(next);
    for (const t of ORDER) {
      const sp = st.skills[t];
      if (!sp) continue;
      next = changeLesson(t, (L) =>
        JSON.stringify(L.spot) === JSON.stringify(sp) ? L : { ...L, spot: sp as unknown as SpotProgress },
      )(next);
    }
    const how = { ...next.learn.how, keep: st.how.keep, spot: st.how.spot };
    const keep = st.keep as unknown as SaveV1['learn']['keep'];
    const sameHow = how.keep === next.learn.how.keep && how.spot === next.learn.how.spot;
    const sameKeep = JSON.stringify(keep) === JSON.stringify(next.learn.keep);
    if (sameHow && sameKeep) return next;
    return { ...next, learn: { ...next.learn, how, keep } };
  };

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Only what a Spot or Keep sharp step changed (from `prev` to `next`), put on top of the save as it is now: a stream
 * opened a while ago never writes its older copy of the other skills, the counters or Keep sharp back over newer
 * progress (review 4, A2: Spot writes could reset other skills).
 */
export const putSpotChanges =
  (prev: SpotSettings, next: SpotSettings): Recipe =>
  (s) => {
    const skills: SpotSettings['skills'] = {};
    for (const t of ORDER) if (next.skills[t] && !same(prev.skills[t], next.skills[t])) skills[t] = next.skills[t];
    const now = spotSettingsOf(s);
    const sameKeep = same(prev.keep, next.keep);
    // written only when it moved on, or its question did (a miss on one that was late already): writing it makes it
    // today's, past midnight too
    const round = !same(prev.round, next.round) ? next.round : sameKeep ? undefined : now.round;
    return putSpotSettings({
      skills,
      how: {
        keep: next.how.keep !== prev.how.keep ? next.how.keep : now.how.keep,
        spot: next.how.spot !== prev.how.spot ? next.how.spot : now.how.spot,
      },
      keep: sameKeep ? now.keep : next.keep,
      had: (same(prev.had, next.had) ? now.had : next.had) ?? [],
      ...(round ? { round } : {}),
    })(s);
  };

/** The mix's skills: learned, with Spot practice, not done. */
export function mixSkills(s: SaveV1): Technique[] {
  const lessons = Object.fromEntries(ORDER.map((k) => [k, lessonOf(s, k)])) as Parameters<typeof keepSkills>[0];
  return keepSkills(lessons, spotSettingsOf(s).skills);
}
/** The mix's skills, and which of them are due. */
export function keepOf(s: SaveV1, now: number) {
  const skills = mixSkills(s);
  const due = new Set(
    skills.filter((k) => {
      const L = lessonOf(s, k);
      return isDue(L.attempts, L.mastered, now);
    }),
  );
  return { skills, due };
}

/** The mix has a round to go on with today, or its ending to show. */
export const mixIsOpen = (s: SaveV1, now: number): boolean => mixOpen(mixRoundOf(s), localDay(new Date(now)));

/** The most tiles that hang crooked on Learn at once. */
const MOST_HUNG = 3;
/** The finished skills that are slipping, for Learn: the ones that have waited longest, at most three. */
export function slippingSkills(s: SaveV1, now: number): Technique[] {
  const last = (t: Technique) => lessonOf(s, t).attempts.at(-1)?.time ?? 0;
  return keepOf(s, now)
    .skills.filter((t) => isSlipping(lessonOf(s, t).attempts, lessonOf(s, t).mastered, now))
    .sort((a, b) => last(a) - last(b))
    .slice(0, MOST_HUNG);
}

/** Keep sharp at rest (the live app's keepCaughtUp): skills to mix, none due, and today's round already done.
 * Decided when Keep sharp opens, so answering a board never swaps the page under you. */
export function keepCaughtUp(s: SaveV1, now: number) {
  const { skills, due } = keepOf(s, now);
  return skills.length >= 2 && due.size === 0 && didToday(s, 'keep', new Date(now));
}

/**
 * Spot practice reopening a board it already showed (a reload, or coming back later): the clock started on the
 * first visit isn't known, so this board can't set a best time (audit A8).
 */
export function spotResumed(st: SpotSettings, t: Technique): boolean {
  const sp = st.skills[t];
  return !!sp?.seen && sp.seen.n === sp.n && sp.seen.by === 'spot';
}
