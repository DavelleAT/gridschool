// Writes dist/sw.js after a build: the template with the full list of built files and a version made from their
// contents (any change to any file gives a new cache, gsnext-<hash>, and the old one is dropped).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

const SKIP = new Set(['sw.js', 'icons/og-v2.png']); // og-v2.png: the link-preview card, for crawlers only
const SKIP_EXT = ['.txt', '.map'];
/** the retired preview's address (public/next/): its own worker, never cached by this one */
const SKIP_DIR = 'next/';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function serviceWorker(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'gridschool-sw',
    apply: 'build',
    configResolved(c) {
      config = c;
    },
    closeBundle() {
      const out = join(config.root, config.build.outDir);
      const files = walk(out)
        .map((p) => relative(out, p).split(sep).join('/'))
        .filter((f) => !SKIP.has(f) && !f.startsWith(SKIP_DIR) && !SKIP_EXT.some((e) => f.endsWith(e)))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
      const version = hash.digest('hex').slice(0, 12);
      const list = ['./', ...files.filter((f) => f !== 'index.html')];
      const template = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8');
      const sw = template.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(list));
      writeFileSync(join(out, 'sw.js'), sw);
    },
  };
}
