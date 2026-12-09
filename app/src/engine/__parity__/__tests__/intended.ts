// The live app's classic scripts with the rebuild's intended differences applied (see intended.json).
import { readFileSync } from 'node:fs';

interface Patch {
  why: string;
  file: string;
  from: string;
  to: string;
}
const { patches } = JSON.parse(readFileSync(new URL('../intended.json', import.meta.url), 'utf8')) as {
  patches: Patch[];
};
export const intendedPatches: readonly Patch[] = patches;

/** Apply every patch for js/<name>.js; each 'from' must occur exactly once, or the patch is stale. */
export function patchLegacy(name: string, src: string): string {
  let s = src;
  for (const p of patches.filter((q) => q.file === name)) {
    const n = s.split(p.from).length - 1;
    if (n !== 1) throw new Error(`intended.json: "${p.why}" matches ${String(n)} times in js/${name}.js`);
    s = s.replace(p.from, () => p.to);
  }
  return s;
}
