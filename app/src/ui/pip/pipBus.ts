// Board moments, told to whichever living Pip is on screen: `pip.react('right')`. ui/feedback.ts (the one funnel
// for a game moment) calls it; LivePip listens. Hints, pointing and watching come from each screen's props.
export type PipEvent = 'right' | 'wrong' | 'unit' | 'solved' | 'best';

const subs = new Set<(e: PipEvent) => void>();

export const pip = {
  react(e: PipEvent): void {
    subs.forEach((f) => {
      f(e);
    });
  },
  on(f: (e: PipEvent) => void): () => void {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};
