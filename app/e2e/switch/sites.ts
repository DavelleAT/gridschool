// The Pages sites the switch moves between, and a local server that serves them the way GitHub Pages does.
//   before:   the live site until the switch: the old app (tag legacy-v55, main d00807b) at /gridschool/, and the
//             preview as players had it (the rebuild at PREVIEW_COMMIT, built for /gridschool/next/, flag off)
//   after:    this build (app/dist: the new app at /gridschool/, public/next/ retiring the preview)
//   rollback: what `deploy.yml -f site=legacy` publishes: the old app again, with the same /next/ retirement page
// The old app and the preview come from git (history needed: CI checks out with fetch-depth 0) and are cached under
// node_modules/.cache/gs-switch by commit, so only the first run builds the preview.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, resolve } from 'node:path';

const app = resolve(import.meta.dirname, '../..');
const repo = resolve(app, '..');
const cacheDir = join(app, 'node_modules/.cache/gs-switch');

/** the last old-app commit: what main had until the switch, and what a rollback publishes */
export const LEGACY_REF = 'legacy-v55';
export const LEGACY_COMMIT = 'd00807b';
/** the preview players had at /next/ before the switch (the rebuild with OWN_LIVE_KEYS off) */
export const PREVIEW_COMMIT = '110d4fd';
/** deploy.yml leaves these out of the old app's site */
const LEGACY_EXCLUDES = ['.git', '.github', 'node_modules', 'tests', 'tools', 'test-logs', 'app', 'next'];

const git = (...args: string[]): string => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();

function resolveCommit(...refs: string[]): string {
  for (const r of refs) {
    try {
      return git('rev-parse', '--verify', '--quiet', r + '^{commit}');
    } catch {
      /* try the next */
    }
  }
  throw new Error(`switch spec: none of ${refs.join(', ')} is in this clone (fetch the history: fetch-depth 0)`);
}

/** Makes `dir` once (build into a temp folder, then move it in), safe when several workers ask at once. */
function once(dir: string, build: (tmp: string) => void): string {
  if (existsSync(join(dir, '.done'))) return dir;
  const tmp = `${dir}.tmp-${String(process.pid)}-${String(Date.now())}`;
  mkdirSync(tmp, { recursive: true });
  build(tmp);
  execFileSync('touch', [join(tmp, '.done')]);
  try {
    renameSync(tmp, dir);
  } catch {
    // another worker got there first
    rmSync(tmp, { recursive: true, force: true });
  }
  if (!existsSync(join(dir, '.done'))) throw new Error('switch spec: could not prepare ' + dir);
  return dir;
}

function extract(commit: string, path: string | null, into: string): void {
  const tar = execFileSync('git', ['archive', '--format=tar', commit, ...(path ? [path] : [])], {
    cwd: repo,
    maxBuffer: 1 << 30,
  });
  execFileSync('tar', ['-x', '-C', into], { input: tar });
}

/** The old app's files as deploy.yml publishes them (the repo root at the tag, minus tests and tools). */
export function legacySite(): string {
  const commit = resolveCommit(LEGACY_REF, LEGACY_COMMIT);
  return once(join(cacheDir, 'legacy-' + commit.slice(0, 12)), (tmp) => {
    extract(commit, null, tmp);
    for (const x of LEGACY_EXCLUDES) rmSync(join(tmp, x), { recursive: true, force: true });
  });
}

/** The preview as built from PREVIEW_COMMIT (base /gridschool/next/, OWN_LIVE_KEYS off). */
export function previewBuild(): string {
  const commit = resolveCommit(PREVIEW_COMMIT);
  return once(join(cacheDir, 'preview-' + commit.slice(0, 12)), (tmp) => {
    const src = join(tmp, 'src');
    mkdirSync(src);
    extract(commit, 'app', src);
    symlinkSync(join(app, 'node_modules'), join(src, 'app/node_modules'), 'dir');
    execFileSync(join(app, 'node_modules/.bin/vite'), ['build', '--logLevel', 'error'], { cwd: join(src, 'app') });
    cpSync(join(src, 'app/dist'), join(tmp, 'dist'), { recursive: true });
    rmSync(src, { recursive: true, force: true });
  });
}

export type SiteName = 'before' | 'after' | 'rollback';

/** Each site as a list of [url prefix under /gridschool/, folder]; later entries win. */
export function sites(): Record<SiteName, [string, string][]> {
  const dist = join(app, 'dist');
  if (!existsSync(join(dist, 'next/sw.js'))) throw new Error('switch spec: run npm run build first');
  const legacy = legacySite();
  const preview = join(previewBuild(), 'dist');
  return {
    before: [
      ['', legacy],
      ['next/', preview],
    ],
    after: [['', dist]],
    rollback: [
      ['', legacy],
      ['next/', join(dist, 'next')],
    ],
  };
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export interface PagesServer {
  /** http://localhost:<port>/gridschool/ */
  base: string;
  /** what's published now; a deploy swaps it at once, as Pages does */
  publish(site: SiteName): void;
  updateLesson(): void;
  close(): Promise<void>;
}

/**
 * Serves a site under /gridschool/ like GitHub Pages: `Cache-Control: max-age=600`, an ETag (and 304 for a match), a
 * folder without its slash redirects (301) to it with the slash, a folder serves its index.html, anything else 404.
 */
export async function pagesServer(initial: SiteName): Promise<PagesServer> {
  const all = sites();
  let current = all[initial];
  let updated = false;
  const scan = /scan-[\w-]+\.js/g;
  const original = readFileSync(join(app, 'dist/sw.js'), 'utf8').match(scan)?.[0];
  const find = (rel: string): string | null => {
    for (const [prefix, dir] of [...current].reverse()) {
      if (prefix && !rel.startsWith(prefix) && rel !== prefix.slice(0, -1)) continue;
      const p = join(dir, rel.slice(Math.min(prefix.length, rel.length)));
      if (!p.startsWith(dir)) return null;
      if (existsSync(p)) return p;
    }
    return null;
  };
  const server: Server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (!url.pathname.startsWith('/gridschool/')) {
      if (url.pathname === '/gridschool') return void res.writeHead(301, { location: '/gridschool/' }).end();
      return void res.writeHead(404).end('not found');
    }
    const rel = decodeURIComponent(url.pathname.slice('/gridschool/'.length));
    if (updated && original && rel === 'assets/' + original) return void res.writeHead(404).end();
    let p = find(
      updated && original ? rel.replace(/^updated-assets\//, 'assets/').replace('scan-updated.js', original) : rel,
    );
    if (p && statSync(p).isDirectory()) {
      if (!url.pathname.endsWith('/')) return void res.writeHead(301, { location: url.pathname + '/' }).end();
      p = join(p, 'index.html');
    }
    if (!p || !existsSync(p) || statSync(p).isDirectory()) return void res.writeHead(404).end('not found');
    let body = readFileSync(p);
    // A new entry URL makes a reload fetch the new import graph, even under the old worker.
    if (updated && (rel.endsWith('.js') || p.endsWith('/index.html')))
      body = Buffer.from(
        body
          .toString()
          .replaceAll('assets/', 'updated-assets/')
          .replace(scan, 'scan-updated.js')
          .replace(/CACHE_PREFIX \+ '[a-f0-9]{12}'/, "CACHE_PREFIX + '000000000000'"),
      );
    const etag = '"' + createHash('sha1').update(body).digest('hex').slice(0, 16) + '"';
    const headers = {
      'content-type': TYPES[extname(p)] ?? 'application/octet-stream',
      // Exercise Cache Storage even when the browser HTTP cache has evicted the new chunks.
      'cache-control': updated ? 'no-store' : 'max-age=600',
      etag,
    };
    if (req.headers['if-none-match'] === etag) return void res.writeHead(304, headers).end();
    res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : body);
  });
  await new Promise<void>((r) => server.listen(0, r));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    base: `http://localhost:${String(port)}/gridschool/`,
    updateLesson() {
      if (!original) throw new Error('Missing Scanning chunk');
      updated = true;
    },
    publish(site) {
      current = all[site];
    },
    close: () =>
      new Promise<void>((r) => {
        server.closeAllConnections();
        server.close(() => {
          r();
        });
      }),
  };
}
