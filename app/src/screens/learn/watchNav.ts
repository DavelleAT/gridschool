// Watch's swipe: a sideways swipe across the lesson steps through it. Left is the next step, right the one before.
// A tap, a short drag or a mostly up-and-down move (a scroll) is not a swipe.
export const SWIPE_MIN_PX = 48;

export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}

/** The caption as shown: the In short step drops its "In short:" (the chip above already says it, C39). */
export function capText(fr: { cap: string; short?: boolean }) {
  if (!fr.short) return fr.cap;
  const rest = fr.cap.replace(/^In short:\s*/, '');
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** The steps tying a skill to the optional mark lessons (Corner marks, Center marks) show only to a player who has
 *  watched that lesson; the rest say "notes" (C24). The resumed step stays the same one, or the one before it. */
const MARK_STEPS: Record<string, 'corner' | 'center'> = {
  'corner-marks-connection': 'corner',
  'center-marks-connection': 'center',
};
export function forPlayer<F extends { id: string }>(
  frames: readonly F[],
  index: number,
  watched: { corner: boolean; center: boolean },
): { frames: F[]; index: number } {
  const keep = (f: F) => {
    const need = MARK_STEPS[f.id];
    return !need || watched[need];
  };
  const kept = frames.filter(keep);
  const before = frames.slice(0, index + 1).filter(keep).length - 1;
  return { frames: kept, index: Math.max(0, Math.min(kept.length - 1, before)) };
}
