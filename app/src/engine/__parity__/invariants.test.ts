// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';
import * as engine from '../index';
import type { Catalog, SpotLevel, Technique } from '../index';

const root = fileURLToPath(new URL('../../../../legacy/', import.meta.url));

type LegacyModule = Record<string, unknown>;
const [playBuilder, playInjector] = await Promise.all([
  import(new URL('../../../../legacy/tools/build-play.mjs', import.meta.url).href) as Promise<LegacyModule>,
  import(new URL('../../../../legacy/tools/inject-play.mjs', import.meta.url).href) as Promise<LegacyModule>,
]);

// Run the existing numerical checks against the TypeScript export surface. This keeps the
// acceptance criteria in sync with the old checks, including grading and endgame difficulty.
test.each(['verify-drills', 'verify-play', 'spot-stream'])(
  'legacy %s invariants hold in TypeScript',
  (suite) => {
    const sources = new Map<Technique, ReturnType<typeof engine.spotSources>>();
    const level = (cat: Catalog, t: Technique, lv: SpotLevel) => {
      let set = sources.get(t);
      if (!set) {
        set = engine.spotSources(cat, t);
        sources.set(t, set);
      }
      return set[lv];
    };
    const E = {
      ...engine,
      find: engine.findMoves,
      spotLevel: level,
      spotBoard: (cat: Catalog, t: Technique, lv: SpotLevel, n: number, prev: string) =>
        engine.spotBoard(cat, t, lv, n, prev, level(cat, t, lv)),
    };
    const file = path.join(root, 'tests', suite + '.mjs');
    const script = readFileSync(file, 'utf8').replace(/^import .*;$/gm, '');
    const logs: string[] = [];
    runInNewContext(
      script,
      {
        ...playBuilder,
        ...playInjector,
        fs: { readFileSync },
        path,
        root,
        dataPath: path.join(root, 'js/data.js'),
        loadEngine: () => E,
        readCatalog: () => engine.catalog,
        console: { log: (...args: unknown[]) => logs.push(args.map(String).join(' ')) },
        process: {
          argv: [],
          exit: (code: number) => {
            throw new Error(`Legacy invariant suite exited ${code}\n${logs.join('\n')}`);
          },
        },
      },
      { filename: file },
    );
    expect(logs.join('\n')).toMatch(/verified/i);
  },
  120_000,
);
