// Today's Next up picture: every skill gets its own, drawn from its lesson's Watch example (mock fix 3).
import { describe, expect, it } from 'vitest';
import { IDS, N, S, lessonPictures, type Technique } from '../../engine';
import { miniOf, pickFrame } from './miniModel';

const mini = async (t: Technique) => {
  const v = pickFrame(await lessonPictures(t));
  if (!v) throw new Error(`no frame for ${IDS[t] ?? ''}`);
  return miniOf(v);
};

describe('Today mini board', () => {
  it('every skill has a picture of 3 to 5 squares a side, with some of its pattern on it', async () => {
    const seen = new Set<string>();
    for (let t = 0; t < N; t++) {
      const m = await mini(t as Technique);
      expect(m.rows, IDS[t]).toBe(m.cols);
      expect(m.rows, IDS[t]).toBeGreaterThanOrEqual(3);
      expect(m.rows, IDS[t]).toBeLessThanOrEqual(5);
      const flat = m.cells.flat();
      expect(
        flat.some((c) => c.pattern || c.kinds.length),
        IDS[t],
      ).toBe(true);
      seen.add(JSON.stringify(m));
    }
    expect(seen.size).toBe(N); // no two skills share a picture
  });
  it('Scanning: the empty square it finds is the sun "?", with dashed ink lines from the digits that rule out', async () => {
    const m = await mini(S.SCAN);
    expect(m.cells.flat().filter((c) => c.kinds.includes('q'))).toHaveLength(1);
    expect(m.lines.some((l) => l.kind === 'look')).toBe(true);
  });
  it('Simple Coloring: the chain in two colors, joined by links', async () => {
    const m = await mini(S.COLORING);
    const kinds = m.cells.flat().flatMap((c) => c.kinds);
    expect(kinds).toContain('role-a');
    expect(kinds).toContain('role-b');
    expect(m.lines.filter((l) => l.kind === 'chain').length).toBeGreaterThan(2);
  });
});
