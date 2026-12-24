import { describe, expect, it } from 'vitest';
import {
  CHECKPOINTS,
  CHOICES,
  MAIN,
  ORDER_SECTIONS,
  S,
  buildDrillTask,
  buildLearnTask,
  chooseTechnique,
  keptChoices,
  lessonSteps,
  logicOrder,
  movesFor,
  nextPractice,
  pool,
  resumePractice,
  savePractice,
  skillChoices,
  startCheckpoint,
  startPractice,
  submitQuestion,
  type Question,
  type Technique,
} from './index';

const all = new Set(logicOrder);
const boards: Question[] = [
  ...pool(S.TOGETHER, 'drill').map((_, i) => buildDrillTask(S.TOGETHER, 'order', 'drill', i)),
  ...lessonSteps(S.TOGETHER).flatMap((s, i) =>
    s.type === 'task' && s.kind === 'order' ? [buildLearnTask(S.TOGETHER, i)] : [],
  ),
].filter((q) => q !== null);
const salts = Array.from({ length: 40 }, (_, i) => String(i));
const answerOf = (q: Question) => q.x.answer ?? q.x.move?.t;

describe('Name the skill: the four choices', () => {
  it('has boards to try', () => {
    expect(boards.length).toBeGreaterThanOrEqual(14);
  });

  // every board takes seconds, and a slow machine needs more than the usual five
  it('every board, many times over: four skills, in the order taught, and only the answer gives a move', () => {
    for (const q of boards)
      for (const salt of salts) {
        const four = skillChoices(q, all, salt);
        expect(new Set(four).size).toBe(CHOICES);
        expect(four).toEqual([...four].sort((a, b) => MAIN.indexOf(a) - MAIN.indexOf(b)));
        const live = four.filter((t) => movesFor(q.x.b, q.x.m ?? [], t).length);
        expect(live, q.x.id).toEqual([answerOf(q)]);
        // and the engine agrees: right for the one, wrong for the other three
        if (salt === '0')
          for (const t of four)
            expect(submitQuestion(chooseTechnique(q, t)).question.state === 'right').toBe(t === answerOf(q));
      }
  }, 60_000);

  it('the wrong ones are close to the answer in the order taught', () => {
    const taught = MAIN.filter((t) => all.has(t));
    for (const q of boards)
      for (const salt of salts) {
        const four = skillChoices(q, all, salt);
        const at = four.map((t) => taught.indexOf(t));
        expect(Math.max(...at) - Math.min(...at), q.x.id).toBeLessThanOrEqual(8);
      }
  });

  it('the right one isn’t always in the same place, on one board or across them', () => {
    const places = [0, 0, 0, 0];
    for (const q of boards) {
      const here = new Set<number>();
      for (const salt of salts) {
        const k = skillChoices(q, all, salt).indexOf(answerOf(q) ?? S.SCAN);
        places[k] = (places[k] ?? 0) + 1;
        here.add(k);
      }
      // the last skill taught can only come last
      if (answerOf(q) !== S.WWING) expect(here.size, q.x.id).toBeGreaterThan(1);
    }
    const total = boards.length * salts.length;
    for (const n of places) expect(n / total).toBeGreaterThan(0.12);
    for (const n of places) expect(n / total).toBeLessThan(0.45);
  });

  it('uses skills the player has met when there are three of them', () => {
    const met = new Set<Technique>([S.NAKED_SINGLE, S.HIDDEN_SINGLE, S.NAKED_SUBSET, S.HIDDEN_SUBSET, S.POINTING]);
    for (const q of boards)
      for (const salt of salts)
        for (const t of skillChoices(q, met, salt)) if (t !== answerOf(q)) expect(met.has(t)).toBe(true);
    // and still four when nothing has been met
    for (const q of boards) expect(skillChoices(q, new Set())).toHaveLength(CHOICES);
  });

  it('a level check only offers what’s taught by then', () => {
    const check = CHECKPOINTS.find((c) => c.id === 'intermediate');
    if (!check) throw new Error('no Intermediate check');
    const taught = new Set(ORDER_SECTIONS.slice(0, (check.cap ?? 0) + 1).flatMap(([, ts]) => ts));
    let asked = 0;
    for (let seed = 0; seed < 60; seed++) {
      let st = startCheckpoint(check, seed * 977);
      while (st.round.task) {
        const q = st.round.task;
        if (q.kind === 'order') {
          asked++;
          const four = skillChoices(q, all, String(seed));
          expect(four).toHaveLength(CHOICES);
          for (const t of four) expect(taught.has(t)).toBe(true);
        }
        st = nextPractice(st);
      }
    }
    expect(asked).toBe(120);
  });

  it('are saved with the question, with the ones already tried, and an old save without them still opens', () => {
    let st = startPractice(S.TOGETHER, 12_345);
    while (st.round.task && st.round.task.kind !== 'order') st = nextPractice(st);
    const q = st.round.task;
    if (!q) throw new Error('no question');
    const skills = keptChoices(q, all, 'x');
    const wrong = skills.find((t) => t !== answerOf(q)) ?? S.ER;
    const tried = submitQuestion(chooseTechnique({ ...q, skills }, wrong)).question;
    const back = resumePractice(S.TOGETHER, savePractice({ ...st.round, task: tried }))?.round.task;
    expect(back?.skills).toEqual(expect.arrayContaining(skills));
    expect(back?.tried).toEqual([wrong]);
    if (back) expect(keptChoices(back, all, 'another')).toEqual(skills);

    // a save from the live app: any of the fifteen could have been picked wrong
    for (const t of logicOrder) {
      const old = submitQuestion(chooseTechnique(q, t)).question;
      delete old.skills;
      const saved = JSON.parse(JSON.stringify(savePractice({ ...st.round, task: old }))) as ReturnType<
        typeof savePractice
      >;
      const open = resumePractice(S.TOGETHER, saved)?.round.task;
      if (!open) throw new Error('the save didn’t open');
      const four = keptChoices(open, all, 'x');
      expect(four).toHaveLength(CHOICES);
      expect(four).toContain(answerOf(q));
      expect(four).toContain(t);
    }
  });
});
