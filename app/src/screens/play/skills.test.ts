import { describe, expect, it } from 'vitest';
import { CHECKPOINTS, IDS, MAIN, S, startPlay, type PlayGame, type Technique } from '../../engine';
import { freshLesson } from '../../save/legacy';
import { freshSave } from '../../save/model';
import type { LessonProgress, SaveV1 } from '../../save';
import { recordCheck } from '../learn/model';
import { routeOf, type Route } from './route';
import { hintedSkills, knownSkills, lessonToward, markOf, offerAfter, offerFor } from './skills';

const learned: LessonProgress = { ...freshLesson(), learned: true, stage: 'drill' };
const done: LessonProgress = { ...freshLesson(), learned: true, passed: true, mastered: true, stage: 'done' };
const save = (lessons: Partial<Record<Technique, LessonProgress>>): SaveV1 => {
  const s = freshSave();
  return {
    ...s,
    learn: {
      ...s.learn,
      lessons: Object.fromEntries(Object.entries(lessons).map(([t, l]) => [IDS[Number(t)] ?? '', l])),
    },
  };
};
/** Every lesson before `t` finished. */
const upTo = (t: Technique, more: Partial<Record<Technique, LessonProgress>> = {}) =>
  save({ ...Object.fromEntries(MAIN.slice(0, MAIN.indexOf(t)).map((k) => [k, done])), ...more });

async function solved(...hints: { t: number; tier: number }[]): Promise<PlayGame> {
  const g = await startPlay(2, 2, 'coach');
  return { ...g, data: { ...g.data, hints: hints as PlayGame['data']['hints'] } };
}
const uses = (...ts: Technique[]) => ({ uses: ts.map((t) => ({ t, name: '', at: [0] })) }) as unknown as Route;
const hint = (t: Technique, tier = 1) => ({ t, tier });

describe('Solved’s one button', () => {
  it('practices the hardest skill they needed a hint for, whatever order the hints came in', async () => {
    const s = upTo(S.COLORING);
    const g = await solved(hint(S.XWING), hint(S.NAKED_SUBSET), hint(S.NAKED_SINGLE));
    expect(offerAfter(s, g, uses(S.XWING))).toEqual({ label: 'Practice X-Wing', href: '#/learn/xwing/spot' });
    // not mastered yet: its own Practice
    const half = upTo(S.XWING, { [S.XWING]: learned });
    expect(offerAfter(half, g, uses(S.XWING))).toEqual({ label: 'Practice X-Wing', href: '#/learn/xwing/practice' });
  });
  it('a hint for a skill whose lesson isn’t open: the next open lesson on the way, named on the button', async () => {
    const s = upTo(S.NAKED_SUBSET);
    expect(offerAfter(s, await solved(hint(S.XWING)), uses(S.XWING))).toEqual({
      label: 'Learn naked pairs, triples & quads',
      href: '#/learn/nakedsubset/watch',
    });
  });
  it('no hints: the first skill in the puzzle that’s new to them, in Learn’s order', async () => {
    const s = upTo(S.HIDDEN_SUBSET);
    expect(offerAfter(s, await solved(), uses(S.XWING, S.HIDDEN_SUBSET, S.NAKED_SINGLE)).href).toBe(
      '#/learn/hiddensubset/watch',
    );
  });
  it('a lesson under way is finished, not learned', () => {
    expect(
      offerFor(upTo(S.POINTING, { [S.HIDDEN_SUBSET]: { ...learned, passed: true, stage: 'apply' } }), S.XWING).label,
    ).toMatch(/^Finish hidden/);
  });
  it('nothing hinted and nothing new: a new puzzle', async () => {
    const s = save(Object.fromEntries(MAIN.map((t) => [t, done])));
    expect(offerAfter(s, await solved(), uses(S.XWING))).toEqual({ label: 'New puzzle' });
  });
  it('a pointed-out mistake names no skill, and neither does a hint an older version wrote that isn’t one', async () => {
    const g = await solved(hint(S.SCAN, 0), hint(S.XWING, 2), { t: 99, tier: 1 }, hint(S.NOTES));
    expect([...hintedSkills(g)]).toEqual([]);
    const s = save(Object.fromEntries(MAIN.map((t) => [t, done])));
    expect(offerAfter(s, g, uses(S.XWING)).label).toBe('New puzzle');
  });
  it('for every skill and every place on the path, it goes to a lesson that’s open', () => {
    for (const at of MAIN)
      for (const t of MAIN) {
        const s = upTo(at);
        const to = lessonToward(s, t);
        expect(MAIN.indexOf(to)).toBeLessThanOrEqual(Math.max(MAIN.indexOf(at), MAIN.indexOf(t)));
        expect(offerFor(s, t).href).toMatch(/^#\/learn\/[a-z]+\/(watch|practice|useit|spot)$/);
      }
  });
});

describe('Hint and New', () => {
  it('new until its Watch is done, or its level is skipped by a check', () => {
    expect(knownSkills(freshSave()).size).toBe(0);
    expect(knownSkills(save({ [S.XWING]: learned })).has(S.XWING)).toBe(true);
    const check = CHECKPOINTS[1];
    if (!check) throw new Error('no check');
    const passed = knownSkills(recordCheck(check, check.plan.length, check.plan.length)(freshSave()));
    expect([S.NAKED_SINGLE, S.POINTING, S.XWING, S.WWING].map((t) => passed.has(t))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
  it('New comes before Hint, and a skill they know with no hint says nothing', () => {
    const known = new Set([S.XWING, S.POINTING]),
      hinted = new Set([S.XWING, S.WWING]);
    expect([S.WWING, S.XWING, S.POINTING].map((t) => markOf(t, known, hinted))).toEqual(['New', 'Hint', '']);
  });
});

it('a finished puzzle from any older version has its row: the route needs only the givens', async () => {
  const g = await solved();
  expect(routeOf(g.given).uses[0]?.t).toBe(g.hardest);
});
