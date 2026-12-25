import { describe, expect, it } from 'vitest';
import { LEVEL_SKILLS, S, playPuzzle, type Technique } from '../../engine';
import { SKILL_KEY, startSkillPuzzle } from '../../save/skillPuzzle';
import { freshLesson } from '../../save/legacy';
import { freshSave } from '../../save/model';
import { idOf } from '../learn/model';
import { routeOf } from './route';
import { manyOf, newSkillPuzzle, newestSkill, nextOf, openSkill } from './skillPuzzle';

const learned = (...ts: Technique[]) => {
  const s = freshSave();
  for (const t of ts) s.learn.lessons[idOf(t)] = { ...freshLesson(), learned: true };
  return s;
};

it.each([0, 1, 2, 3])('level %i: the skills its row counts are the ones its puzzles can use', async (L) => {
  const all = new Set<Technique>();
  for (let n = 0; n < 40; n++) for (const u of routeOf((await playPuzzle(L, n)).given).uses) all.add(u.t);
  expect([...all].sort((a, b) => a - b)).toEqual([...(LEVEL_SKILLS[L] ?? [])]);
});

describe('the newest skill', () => {
  it('is the furthest one learned that has puzzles, in the order Learn teaches', () => {
    expect(newestSkill(freshSave())).toBeNull();
    expect(newestSkill(learned(S.SCAN, S.NAKED_SINGLE, S.HIDDEN_SINGLE, S.ELIM))).toBeNull();
    expect(newestSkill(learned(S.NAKED_SUBSET, S.XWING, S.POINTING))).toBe(S.XWING);
    expect(newestSkill(learned(S.NAKED_SUBSET, S.TOGETHER))).toBe(S.NAKED_SUBSET);
  });
});

it('a new puzzle is the skill’s next one, open at once', async () => {
  let s = learned(S.XWING);
  s = (await newSkillPuzzle(s, S.XWING, 'coach'))(s);
  const one = openSkill(s);
  expect(one).toMatchObject({ t: S.XWING, id: 'xwing', game: null, playing: true });
  expect(nextOf(s, S.XWING)).toBe(1);
  s = (await newSkillPuzzle(s, S.XWING, 'coach'))(s);
  expect(openSkill(s)?.text).not.toBe(one?.text);
});

it('a record the engine can’t play isn’t open, and a new one starts in its place with the count kept', async () => {
  const s = startSkillPuzzle('xwing', '1' + '0'.repeat(80), 'coach')(freshSave());
  expect(openSkill(s)).toBeNull();
  expect(s.learn.sessions[SKILL_KEY]).toBeDefined();
  const next = (await newSkillPuzzle(s, S.XWING, 'coach'))(s);
  expect(openSkill(next)?.t).toBe(S.XWING);
  expect(nextOf(next, S.XWING)).toBe(2);
});

it('names a skill as many', () => {
  expect([S.XWING, S.NAKED_SUBSET, S.BOXLINE, S.COLORING, S.ER].map(manyOf)).toEqual([
    'X-Wings',
    'naked pairs, triples & quads',
    'box/line reduction',
    'Simple Coloring',
    'Empty Rectangles',
  ]);
});
