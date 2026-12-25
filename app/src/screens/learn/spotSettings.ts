// The save <-> the engine's spot settings (each lesson's spot, learn.how, learn.keep), and which skills Keep sharp
// mixes. Kept out of SpotStream.tsx so Keep sharp can decide, when it opens, whether you're all caught up.
import {
  IDS,
  isDue,
  keepSkills,
  ORDER,
  tIndex,
  type SpotProgress as EngineSpot,
  type SpotSettings,
  type Technique,
} from '../../engine';
import { didToday, readMix, setMix, type Recipe, type SaveV1, type SpotProgress } from '../../save';
import { changeLesson, lessonOf } from './model';

export function spotSettingsOf(s: SaveV1): SpotSettings {
  const skills: SpotSettings['skills'] = {};
  for (const t of ORDER) {
    const sp = s.learn.lessons[IDS[t] ?? '']?.spot;
    if (sp) skills[t] = sp as unknown as EngineSpot;
  }
  const { had, last } = readMix(s);
  return {
    skills,
    how: { keep: s.learn.how.keep, spot: s.learn.how.spot },
    keep: structuredClone(s.learn.keep) as unknown as SpotSettings['keep'],
    had: had.map((id) => tIndex(id) as Technique),
    ...(last ? { last: tIndex(last) as Technique } : {}),
  };
}

export const putSpotSettings =
  (st: SpotSettings): Recipe =>
  (s) => {
    const last = st.last === undefined ? undefined : IDS[st.last];
    let next = st.had ? setMix({ had: st.had.map((t) => IDS[t] ?? ''), ...(last ? { last } : {}) })(s) : s;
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
    const turns = same([prev.had, prev.last], [next.had, next.last]) ? now : next;
    return putSpotSettings({
      skills,
      how: {
        keep: next.how.keep !== prev.how.keep ? next.how.keep : now.how.keep,
        spot: next.how.spot !== prev.how.spot ? next.how.spot : now.how.spot,
      },
      keep: same(prev.keep, next.keep) ? now.keep : next.keep,
      had: turns.had ?? [],
      ...(turns.last === undefined ? {} : { last: turns.last }),
    })(s);
  };

/** Keep sharp's skills (learned, with Spot practice, not done) and which of them are due. */
export function keepOf(s: SaveV1, now: number) {
  const lessons = Object.fromEntries(ORDER.map((k) => [k, lessonOf(s, k)])) as Parameters<typeof keepSkills>[0];
  const skills = keepSkills(lessons, spotSettingsOf(s).skills);
  const due = new Set(
    skills.filter((k) => {
      const L = lessonOf(s, k);
      return isDue(L.attempts, L.mastered, now);
    }),
  );
  return { skills, due };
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

/**
 * The skills Keep sharp deals from when it opens: an answered board saved for a skill that just left the mix
 * (its last needed answer) still comes back, so a reload shows that answer (audit A9). Next leaves it out.
 */
export function keepOpenSkills(s: SaveV1, skills: readonly Technique[]): Technique[] {
  const ans = s.learn.keep.ans;
  if (!ans || ans.st === 'open') return [...skills];
  const t = tIndex(ans.id) as Technique;
  return t >= 0 && !skills.includes(t) && ans.id === s.learn.keep.id ? [...skills, t] : [...skills];
}
