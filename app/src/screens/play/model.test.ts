import { describe, expect, it } from 'vitest';
import { playEnter, playHint, startPlay } from '../../engine';
import { freshSave } from '../../save/model';
import { freshLessonFor } from '../learn/fresh';
import { LEVELS, PAUSE_TIPS, levelNeeds, needsLine, pauseTip, quietMistakeHint, wrongSquares } from './model';

const prefs = { auto: false, marks: false };

async function withWrongDigit() {
  const g = await startPlay(0, 0, 'coach', prefs);
  const i = g.given.findIndex((n) => !n);
  const wrong = ((g.solution[i] ?? 1) % 9) + 1;
  return playEnter({ ...g, selected: i, paused: false }, wrong, prefs, 0);
}

describe('the coach and Show mistakes (audit A6)', () => {
  it('mistakes hidden: the hint says a digit is wrong without painting it', async () => {
    const g = await withWrongDigit();
    const raw = playHint(g, prefs, 0);
    expect(raw.marks.bad?.length).toBe(1);
    const quiet = quietMistakeHint(raw, false);
    expect(quiet.marks.bad).toBeUndefined();
    expect(quiet.message).not.toContain('(red)');
    expect(quiet.message).toMatch(/isn’t right/);
    expect(wrongSquares(quiet, false).size).toBe(wrongSquares(g, false).size);
  });
  it('mistakes shown: the hint is the engine’s', async () => {
    const raw = playHint(await withWrongDigit(), prefs, 0);
    expect(quietMistakeHint(raw, true)).toBe(raw);
  });
});

describe('what a Play level needs (audit E5)', () => {
  const learned = (ids: string[]) => {
    const s = freshSave(0);
    for (const id of ids) s.learn.lessons[id] = { ...(s.learn.lessons[id] ?? freshLessonFor()), mastered: true };
    return s;
  };
  it('a new player: learn the first skill on the path first', () => {
    expect(needsLine(levelNeeds(freshSave(0), 0))).toBe('Learn Scanning first');
    expect(needsLine(levelNeeds(freshSave(0), 3))).toBe('Learn Scanning first');
  });
  it('the next one not learned yet, in path order', () => {
    expect(needsLine(levelNeeds(learned(['scan', 'nakedsingle']), 0))).toBe('Learn Hidden singles first');
    expect(needsLine(levelNeeds(learned(['scan', 'nakedsingle', 'hiddensingle']), 1))).toMatch(/^Learn .+ first$/);
  });
  it('all learned: "You’ve learned 3 of the 3 skills this needs"', () => {
    expect(needsLine(levelNeeds(learned(['scan', 'nakedsingle', 'hiddensingle']), 0))).toBe(
      'You’ve learned 3 of the 3 skills this needs',
    );
  });
});

describe('R18: the start button reads right for every level', () => {
  it('says "an" before Easy and Expert, "a" before Medium and Hard', () => {
    expect(LEVELS.map((l) => `Start ${l.article} ${l.name} puzzle`)).toEqual([
      'Start an Easy puzzle',
      'Start a Medium puzzle',
      'Start a Hard puzzle',
      'Start an Expert puzzle',
    ]);
  });
});

describe('R17: the paused tip is only about a learned skill', () => {
  const learned = (...ids: string[]) =>
    Object.fromEntries(ids.map((id) => [id, { ...freshLessonFor(), mastered: true }]));
  it('shows nothing with no skill learned, even on Easy', () => {
    expect(pauseTip(0, {})).toBe('');
  });
  it('shows the level’s tip when its skill is learned, else the hardest learned one before it', () => {
    expect(pauseTip(0, learned('hiddensingle'))).toBe(PAUSE_TIPS[0].text);
    expect(pauseTip(3, learned('hiddensingle', 'nakedsubset'))).toBe(PAUSE_TIPS[1].text);
    expect(pauseTip(1, learned('xywing'))).toBe('');
  });
});
