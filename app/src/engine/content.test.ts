// Step 8 content round (owner, 12/9; STEP6-REPORT section 2): what each lesson says and teaches.
import { describe, expect, it } from 'vitest';
import { S, buildLearnTask, hintRungs, hintText, lessonSteps, promptFor, questionHint, walkthrough } from './index';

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
