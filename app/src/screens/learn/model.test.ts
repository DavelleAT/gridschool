import { describe, expect, it } from 'vitest';
import { S, applyKey, pool } from '../../engine';
import type { SaveV1 } from '../../save';
import { freshSave, fromLegacy } from '../../save/model';
import { sanitizeLegacy } from '../../save/legacy';
import { heroOf } from '../today/todayModel';
import { idOf, isOpen, lessonOf, masteredCount, nodeState, openLesson, openingStage } from './model';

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

describe('the unlock rule (owner, 12/9)', () => {
  const doneNotMastered = () => {
    const s = freshSave();
    const p = pool(S.SCAN, 'apply')[0];
    if (!p) throw new Error('no puzzle');
    const scan = {
      ...lessonOf(s, S.SCAN),
      seen: true,
      learned: true as const,
      drilled: true as const,
      applyDone: [applyKey(p)],
    };
    return { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, scan } } };
  };
  it('the next skill opens once all three steps of the one before are done, mastered or not', () => {
    const s = doneNotMastered();
    expect(lessonOf(s, S.SCAN).mastered).toBe(false);
    expect(isOpen(s, S.CORNER)).toBe(true);
    expect(nodeState(s, S.CORNER, S.SCAN)).toBe('open');
    expect(isOpen(s, S.CENTER)).toBe(false);
    expect(nodeState(s, S.CENTER, S.SCAN)).toBe('lock');
  });
  it('a skill done but not mastered is in progress, not learned', () => {
    const s = doneNotMastered();
    expect(nodeState(s, S.SCAN, S.CORNER)).toBe('started');
    expect(masteredCount(s)).toBe(0);
  });
  it('two of three steps done keeps the next skill locked', () => {
    const s = doneNotMastered();
    const scan = { ...lessonOf(s, S.SCAN), applyDone: [] };
    const t = { ...s, learn: { ...s.learn, lessons: { ...s.learn.lessons, scan } } };
    expect(isOpen(t, S.CORNER)).toBe(false);
  });
  it('a save from the live app gets the new unlocks when it loads', () => {
    const p = pool(S.SCAN, 'apply')[0];
    if (!p) throw new Error('no puzzle');
    const live = sanitizeLegacy({
      v: 7,
      lessons: { scan: { stage: 'apply', step: 0, learned: true, drilled: true, applyDone: [applyKey(p)] } },
    });
    const s = fromLegacy(live);
    expect(lessonOf(s, S.SCAN).mastered).toBe(false);
    expect(isOpen(s, S.CORNER)).toBe(true);
  });
});
