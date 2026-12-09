import { describe, expect, it } from 'vitest';
import { S } from '../../engine';
import type { SaveV1 } from '../../save';
import { freshSave } from '../../save/model';
import { heroOf } from '../today/todayModel';
import { idOf, lessonOf, openLesson, openingStage } from './model';

/** Scanning in progress (Up next), Pointing's path done but not mastered. */
function seeded(): SaveV1 {
  let s = freshSave();
  s = { ...s, app: { ...s.app, welcomed: true, intro: 'done' } };
  s = openLesson(S.SCAN, 'drill')(s);
  const p = idOf(S.POINTING);
  const L = { ...lessonOf(s, S.POINTING), seen: true, learned: true as const, passed: true, stage: 'apply' as const };
  return { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, [p]: L } } };
}

describe('optional steps leave Up next alone', () => {
  it('A3: opening Spot practice keeps Up next and the skill’s own step', () => {
    const before = seeded();
    expect(before.learn.last?.up).toBe(idOf(S.SCAN));
    const after = openLesson(S.POINTING, 'spot')(before);
    expect(after.learn.last?.up).toBe(idOf(S.SCAN));
    expect(lessonOf(after, S.POINTING).stage).toBe('apply');
    const hero = heroOf(after);
    expect(hero.k === 'lesson' ? hero.t : -1).toBe(S.SCAN);
  });

  it('A4: watching a learned skill again keeps the step Keep going opens', () => {
    const s = openLesson(S.POINTING, 'learn')(openLesson(S.POINTING, 'apply')(seeded()));
    expect(lessonOf(s, S.POINTING).stage).toBe('apply');
    expect(openingStage(s, S.POINTING)).toBe('apply');
  });

  it('a skill not yet watched still moves to Watch', () => {
    const s = openLesson(S.XWING, 'learn')(seeded());
    expect(lessonOf(s, S.XWING).stage).toBe('learn');
    expect(s.learn.last?.up).toBe(idOf(S.XWING));
  });
});
