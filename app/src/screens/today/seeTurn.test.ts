// "What do you see?" and the mix take turns on Today, and a skill that's due never waits more than a day for the mix.
import { describe, expect, it } from 'vitest';
import { IDS, ORDER, S, SEE_SKILLS, type Technique } from '../../engine';
import { markPractice, readSee, setTurn, type LessonProgress, type SaveV1 } from '../../save';
import { freshSave } from '../../save/model';
import { SEE_NAME, heroOf, listOf, turnOf } from './todayModel';

const day = (n: number) => new Date(2026, 11, n, 12);
function save(mastered: readonly Technique[], practiced = day(1)): SaveV1 {
  const s = freshSave();
  const lessons: Record<string, LessonProgress> = {};
  for (const t of mastered)
    lessons[IDS[t] ?? ''] = {
      stage: 'done',
      step: 0,
      attempts: [{ ok: true, time: practiced.getTime() }],
      mastered: true,
      applied: true,
      passed: true,
      seen: true,
      learned: true,
      warm: true,
      drilled: true,
      recent: [],
    };
  return { ...s, app: { ...s.app, welcomed: true, intro: 'done' }, learn: { ...s.learn, lessons } };
}
/** Opens Today, as the screen does: the turn is remembered. */
const opened = (s: SaveV1, n: number) => setTurn(turnOf(s, day(n)), day(n))(s);
const rows = (s: SaveV1, n: number) => listOf(s, heroOf(s, day(n)), day(n));
const kinds = (s: SaveV1, n: number) => rows(s, n).items.map((x) => x.k);
const BASICS = ORDER.filter((t) => !SEE_SKILLS.includes(t));
const TWO = [...BASICS, S.NAKED_SUBSET, S.HIDDEN_SUBSET];

describe('who it’s for', () => {
  it('two mastered skills that cross out notes; the Basics don’t count', () => {
    const past = (s: SaveV1) => markPractice('keep', true, day(10))(s);
    expect(turnOf(past(save(BASICS)), day(11))).toBe('mix');
    expect(turnOf(past(save([...BASICS, S.NAKED_SUBSET])), day(11))).toBe('mix');
    expect(turnOf(past(save(TWO)), day(11))).toBe('see');
    expect(turnOf(past(save([S.XWING, S.KITE])), day(11))).toBe('see');
  });
});

describe('turns', () => {
  it('the mix one day and this the next, in the same row; the other rows never change', () => {
    let s = save(TWO, day(9));
    const seen: string[] = [];
    for (let n = 10; n < 16; n++) {
      s = opened(s, n);
      const names = rows(s, n).items.map((x) => x.name);
      seen.push(names.includes(SEE_NAME) ? 'see' : names.includes('Spot a mix of skills') ? 'mix' : '');
      expect(names).toHaveLength(3);
      s = markPractice('keep', true, day(n))(s);
      // done, and it's still the same one
      expect(turnOf(s, day(n))).toBe(seen.at(-1));
      expect(rows(s, n).items.find((x) => x.k === 'see' || x.k === 'keep')?.note).toBe('done today');
    }
    expect(seen).toEqual(['mix', 'see', 'mix', 'see', 'mix', 'see']);
  });
  it('someone who already does the mix has this first', () => {
    const s = markPractice('keep', true, day(9))(save(TWO, day(9)));
    expect(turnOf(s, day(10))).toBe('see');
  });
  it('stays today’s however often Today opens, and days away don’t skip a turn', () => {
    let s = opened(opened(save(TWO), 10), 10);
    expect(readSee(s)).toMatchObject({ day: '2026-12-10', turn: 'mix' });
    s = opened(s, 20);
    expect(readSee(s)).toMatchObject({ day: '2026-12-20', turn: 'see' });
    expect(turnOf(s, day(21))).toBe('mix');
  });
  it('the mix done from its own address keeps the day', () => {
    const s = markPractice('keep', true, day(11))(opened(save(TWO, day(9)), 10));
    expect(turnOf(s, day(11))).toBe('mix');
    expect(kinds(s, 11)).toContain('keep');
  });
});

describe('skills that are due', () => {
  it('the slipping skill’s row waits one day at most', () => {
    let s = save(TWO, day(1));
    s = opened(s, 28);
    expect(kinds(s, 28)).toContain('back');
    s = opened(s, 29);
    expect(kinds(s, 29)).toContain('see');
    expect(kinds(s, 29)).not.toContain('back');
    s = opened(s, 30);
    expect(kinds(s, 30)).toContain('back');
  });
});

describe('with every skill mastered', () => {
  it('it’s what’s next, as the mix is', () => {
    let s = opened(save(ORDER, day(9)), 10);
    expect(heroOf(s, day(10)).k).toBe('keep');
    s = opened(s, 11);
    expect(heroOf(s, day(11)).k).toBe('see');
    expect(kinds(s, 11)).not.toContain('see');
    s = markPractice('keep', true, day(11))(s);
    expect(rows(s, 11).items.some((x) => x.k === 'keep')).toBe(false);
  });
});
