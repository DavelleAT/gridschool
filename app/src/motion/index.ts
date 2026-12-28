// Screens turn into each other: the app's side of it. The motions themselves (engine.ts) load once the first screen is up.
// Until they're here, and whenever anything in them fails, a screen changes as it does without them: the new one is simply
// there.
import type { Route } from '../shell/router';
import { guardThisTap } from '../ui/guard';
import type { Trip } from './trip';

type Engine = typeof import('./engine');
let engine: Engine | null = null;
let loading = false;

export function loadMotion(): void {
  if (engine || loading || typeof Element.prototype.animate !== 'function') return;
  loading = true;
  import('./engine')
    .then((m) => {
      m.install();
      engine = m;
    })
    // the next change of screen tries again
    .catch(() => undefined)
    .finally(() => {
      loading = false;
    });
}

function ask<T>(what: (e: Engine) => T): T | null {
  if (!engine) return null;
  try {
    return what(engine);
  } catch {
    engine.settle();
    return null;
  }
}

/** The address changed and the old screen is still on the page. */
export function leave(from: Route, to: Route): Trip | null {
  if (!engine) loadMotion();
  return ask((e) => e.leave(from, to));
}
/** The new screen is on the page. */
export function arrive(trip: Trip | null): void {
  ask((e) => {
    if (trip) e.arrive(trip);
    else e.arriveStill();
  });
}
/** A skill's sheet has just opened on Learn, or is about to go. `tile`: the data-tile it's about. */
export const sheetOpens = (tile: string): void =>
  void ask((e) => {
    e.tileToSheet(tile);
  });
export const sheetCloses = (tile: string): void =>
  void ask((e) => {
    e.sheetToTile(tile);
  });
/** Called with the board one number short, just before the win is drawn. `last`: the square that finishes it; `masters`:
 *  the skill's Mastered screen comes next, instead of an ending. */
export function solving(last: number, masters = false): void {
  // the ending's buttons come where the keys were, with the motion or without it
  guardThisTap();
  ask((e) => {
    e.solve(last, masters);
  });
}
