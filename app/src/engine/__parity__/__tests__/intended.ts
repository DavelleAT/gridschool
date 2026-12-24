// The live app's classic scripts with the rebuild's intended differences applied (see intended.json).
import { readFileSync } from 'node:fs';

interface Patch {
  why: string;
  file: string;
  from: string;
  to: string;
  /** Replace every occurrence (at least one) instead of exactly one. */
  all?: boolean;
}
const { patches, renames } = JSON.parse(readFileSync(new URL('../intended.json', import.meta.url), 'utf8')) as {
  patches: Patch[];
  renames: [from: string, to: string][];
};
export const intendedPatches: readonly Patch[] = patches;

/** Apply every patch for js/<name>.js; each 'from' must occur exactly once (at least once with all), or it is stale. */
export function patchLegacy(name: string, src: string): string {
  let s = src;
  for (const p of patches.filter((q) => q.file === name)) {
    const n = s.split(p.from).length - 1;
    if (p.all ? n < 1 : n !== 1)
      throw new Error(`intended.json: "${p.why}" matches ${String(n)} times in js/${name}.js`);
    s = p.all ? s.split(p.from).join(p.to) : s.replace(p.from, () => p.to);
  }
  return renames.reduce((t, [from, to]) => t.split(from).join(to), s);
}
