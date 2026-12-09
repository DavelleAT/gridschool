// Step 8 content round (owner, 12/9; STEP6-REPORT section 2): what each lesson says and teaches.
import { describe, expect, it } from 'vitest';
import {
  S,
  buildDrillTask,
  buildLearnTask,
  hintRungs,
  hintText,
  lessonSteps,
  nextPractice,
  pool,
  promptFor,
  questionHint,
  startPractice,
  walkthrough,
} from './index';

const firstScanTask = () => {
  const step = lessonSteps(S.SCAN).findIndex((s) => s.type === 'task' && s.example === 0);
  const task = buildLearnTask(S.SCAN, step);
  if (!task) throw new Error('no Scanning warm-up');
  return task;
};

describe('E11: short first prompts', () => {
  it('Scanning warm-up 1 is one short question', () => {
    expect(promptFor(firstScanTask()).text).toMatch(
      /^Where can \d go in the \w+ (row|column|box)\? Tap the one square left\.$/,
    );
  });
  it('Scanning walkthrough says "Same idea, in a column this time."', async () => {
    const frames = await walkthrough(S.SCAN);
    const turned = frames.find((f) => f.id === 'turned-board');
    expect(turned?.cap).toBe('Same idea, in a column this time.');
  });
});

describe('E9: Scanning warm-up 1 has a hint before Answer', () => {
  it('has one rung, the named look, that names the digit and the area', () => {
    const task = firstScanTask();
    expect(hintRungs(task)).toEqual(['look']);
    const text = hintText(questionHint(task));
    expect(text).toContain('Find the ' + String(task.x.digit) + 's in the');
    expect(text).toContain('Look for the one square left.');
  });
});

describe('E12: question quality', () => {
  it('Full notes why options say "in its row", never "next to it"', () => {
    let seen = false;
    for (const [i] of pool(S.NOTES, 'drill').entries()) {
      const task = buildDrillTask(S.NOTES, 'explain', 'drill', i);
      const texts = task.opts?.all.map((o) => o.text) ?? [];
      expect(texts.join(' ')).not.toContain('next to it');
      for (const s of texts.filter((s) => s.startsWith('A square in its row')))
        expect(s).toMatch(/^A square in its row already has [1-9] as a note\.$/);
      seen ||= texts.some((s) => s.startsWith('A square in its row'));
    }
    expect(seen).toBe(true);
  });
  it('a Scanning round has two why questions and two Finds on a box', () => {
    for (const ts of [1, 77_777, 123_456, 999_999]) {
      let st = startPractice(S.SCAN, ts);
      const kinds: string[] = [];
      const boxes: boolean[] = [];
      while (st.round.task) {
        const k = st.round.plan[st.round.i]![1];
        kinds.push(k);
        if (k === 'find') boxes.push(st.round.task.x.unit! >= 18);
        st = nextPractice(st);
      }
      expect(kinds.filter((k) => k === 'explain')).toHaveLength(2);
      expect(boxes).toEqual([true, true]);
    }
  });
});
