// Builds the Pages site the way deploy.yml does (the live app from the repo root at /gridschool/, app/dist at
// /gridschool/next/), serves it locally, and checks the two apps' service workers and storage stay apart:
// - the live app works at /gridschool/ and the new one at /gridschool/next/
// - each worker controls only its own scope
// - neither worker's clean-up deletes the other's cache
// - the new app writes no storage key the live app uses
// Run from app/: `npm run build && node scripts/pages-sim.mjs`. Exits 1 on any failure.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const app = resolve(import.meta.dirname, '..');
const repo = resolve(app, '..');
if (!existsSync(join(app, 'dist/index.html'))) throw new Error('Run npm run build first');

const site = mkdtempSync(join(tmpdir(), 'gs-pages-'));
execFileSync('rsync', [
  '-a',
  ...['.git', '.github', 'node_modules', 'tests', 'tools', 'test-logs', '/app', '/next'].flatMap((x) => [
    `--exclude=${x}`,
  ]),
  `${repo}/`,
  `${site}/`,
]);
execFileSync('rsync', ['-a', `${app}/dist/`, `${site}/next/`]);

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (!url.pathname.startsWith('/gridschool/')) return void res.writeHead(404).end();
  let p = join(site, decodeURIComponent(url.pathname.slice('/gridschool/'.length)));
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!p.startsWith(site) || !existsSync(p)) return void res.writeHead(404).end('not found');
  res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(readFileSync(p));
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}/gridschool/`;

const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const settle = () =>
  page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    await new Promise((r) => setTimeout(r, 500));
  });
const caches = () => page.evaluate(() => caches.keys());
const storageKeys = () => page.evaluate(() => Object.keys(localStorage).sort());

// 1. the live app first, as a returning player would have it
await page.goto(base);
await settle();
await page.reload();
check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the live app is controlled by its worker');
const liveKeysBefore = await storageKeys();
const liveCaches = (await caches()).filter((k) => k.startsWith('gridschool-'));
check(liveCaches.length === 1, `the live app has its cache (${liveCaches.join(', ')})`);

// 2. then the preview
await page.goto(base + 'next/');
await page.getByRole('heading', { level: 1, name: 'Today' }).waitFor();
await settle();
await page.reload();
await page.getByRole('heading', { level: 1, name: 'Today' }).waitFor();
const regs = await page.evaluate(async () =>
  (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort(),
);
check(
  JSON.stringify(regs) === JSON.stringify(['/gridschool/', '/gridschool/next/']),
  `two workers, one per app (${regs.join(', ')})`,
);
const nextScope = await page.evaluate(async () => {
  const r = await navigator.serviceWorker.getRegistration(globalThis.location.href);
  return r ? new URL(r.scope).pathname : null;
});
check(nextScope === '/gridschool/next/', 'the preview is controlled by its own worker');
let keys = await caches();
check(
  keys.some((k) => /^gsnext-/.test(k)),
  `the preview has its gsnext- cache (${keys.join(', ')})`,
);
check(
  liveCaches.every((k) => keys.includes(k)),
  'the live app’s cache survived the preview’s worker',
);
// the preview switches theme (it saves a key): nothing of the live app's may change
await page.goto(base + 'next/#/settings');
await page.getByRole('radio', { name: 'Dark' }).click();
const after = await storageKeys();
const added = after.filter((k) => !liveKeysBefore.includes(k));
check(
  added.every((k) => k.startsWith('gsnext.')),
  `the preview only adds gsnext.* keys (${added.join(', ') || 'none'})`,
);

// 3. back to the live app: its worker's clean-up must leave the preview's cache alone
await page.goto(base);
await settle();
await page.reload();
keys = await caches();
check(
  keys.some((k) => /^gsnext-/.test(k)),
  'the preview’s cache survived the live app’s worker',
);
const liveScope = await page.evaluate(async () => {
  const r = await navigator.serviceWorker.getRegistration(globalThis.location.href);
  return r ? new URL(r.scope).pathname : null;
});
check(liveScope === '/gridschool/', 'the live app is still controlled by its own worker');
check(
  (await page.title()).length > 0 && !(await page.content()).includes('/gridschool/next/assets/'),
  'the live app is the live app',
);
// Known, not a failure: on the very first visit to /next/, before the preview's worker is installed, the live
// app's worker (scope /gridschool/) answers those requests and keeps copies in its own cache. Harmless (new
// entries only, network first), and gone once the preview's worker takes over /next/. Reported, not failed.
const stray = await page.evaluate(async () => {
  const c = await caches.open('gridschool-v55');
  return (await c.keys()).filter((r) => new URL(r.url).pathname.startsWith('/gridschool/next/')).length;
});
console.log(`note the live app's cache holds ${stray} file(s) from /next/ (first-visit side effect of its worker)`);
check(errors.length === 0, `no page errors (${errors.join(' | ')})`);

await browser.close();
server.close();
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
