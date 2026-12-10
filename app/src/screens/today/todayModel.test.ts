// Today's review picks (fix T7): Keep sharp and Spot practice draw only from learned (mastered) skills, and Keep
// sharp's first board is the skill its "Due:" preview names.
import { describe, expect, it } from 'vitest';
import { IDS, ORDER, S, T, hasSpot, keepDeal, startKeep, type Technique } from '../../engine';
import type { LessonProgress, SaveV1 } from '../../save';
import { freshSave } from '../../save/model';
import { keepOf, spotSettingsOf } from '../learn/spotSettings';
import { heroOf, rowsOf } from './todayModel';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 9, 12);
const links = { learn: '#/learn', keep: '#/keep', play: '#/play', spot: (id: string) => '#/spot/' + id };
/** A save whose skills are all finished (watched, a round, a Use it), as the tester code has them; some mastered. */
function save(mastered: Technique[], due: Technique[] = []): SaveV1 {
  const s = freshSave();
  const lessons: Record<string, LessonProgress> = {};
  for (const t of ORDER) {
    const ok = !due.includes(t);
    lessons[IDS[t] ?? ''] = {
      stage: 'apply',
      step: 0,
      attempts: [{ ok, time: NOW - (ok ? 0 : DAY) }],
      mastered: mastered.includes(t),
      applied: true,
      passed: false,
      seen: true,
      learned: true,
      warm: true,
      drilled: true,
      recent: [],
    };
  }
  return { ...s, app: { ...s.app, welcomed: true, intro: 'done' }, learn: { ...s.learn, lessons } };
}
const rows = (s: SaveV1) => rowsOf(s, heroOf(s, NOW), links, new Date(NOW));

describe('Today’s review picks (T7)', () => {
  it('with every skill finished but none learned, Keep sharp and Spot practice are not open yet', () => {
    const s = save([]);
    expect(keepOf(s, NOW).skills).toEqual([]);
    const r = rows(s);
    expect(r.find((x) => x.k === 'keep')).toMatchObject({ soon: true, sub: 'Opens after two learned skills' });
    expect(r.find((x) => x.k === 'spot')).toMatchObject({ soon: true });
  });

  it('Spot practice names a learned skill only', () => {
    const s = save([S.NAKED_SINGLE]);
    const spot = rows(s).find((x) => x.k === 'spot');
    expect(spot?.soon).toBe(false);
    expect(spot?.href).toBe('#/spot/' + String(IDS[S.NAKED_SINGLE]));
  });

  it('Keep sharp opens on the skill its preview names as due', () => {
    const learned = ORDER.filter((t) => hasSpot(t)).slice(0, 4);
    const due = learned[3] as Technique;
    const s = save(learned, [due]);
    const keep = rows(s).find((x) => x.k === 'keep');
    expect(keep?.sub).toBe('Due: ' + String(T[due]?.name));
    const { skills, due: dueSet } = keepOf(s, NOW);
    expect([...dueSet]).toEqual([due]);
    for (let n = 0; n < 20; n++) expect(keepDeal(skills, dueSet, n, -1)).toBe(due);
    // a board dealt before (not answered) of a skill that isn't due gives way to the due one
    const st = spotSettingsOf(s);
    st.keep = { ...st.keep, id: IDS[learned[0] as Technique] ?? '', sn: 0 };
    const out = startKeep(st, skills, dueSet, NOW);
    expect(out.run && out.run.t).toBe(due);
  });
});
