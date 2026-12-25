// The worker's install (build/sw-template.js): every file saved or none, and which may come from the browser's own copies.
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

interface Asked {
  url: string;
  cache: string;
}
const FILES = ['./', 'assets/index-abc.js', 'fonts/figtree.woff2', 'manifest.webmanifest'];

/** Runs the worker's install; `addAll` answers for the cache. */
async function install(addAll: (files: Asked[]) => Promise<void>, type = 'text/javascript') {
  const on: Record<string, (e: { waitUntil: (p: Promise<unknown>) => void }) => void> = {};
  const self = {
    registration: { scope: 'https://x.test/gridschool/' },
    addEventListener: (name: string, f: (typeof on)[string]) => (on[name] = f),
    skipWaiting: vi.fn(),
  };
  const match = () => Promise.resolve({ headers: new Headers({ 'content-type': type }) });
  const caches = { open: () => Promise.resolve({ addAll, match }), keys: () => Promise.resolve([]) };
  const Ask = function (this: Asked, url: string, init: { cache: string }) {
    this.url = url;
    this.cache = init.cache;
  };
  const code = readFileSync('build/sw-template.js', 'utf8').replace('__FILES__', JSON.stringify(FILES));
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  (new Function('self', 'caches', 'Request', code) as (...a: unknown[]) => void)(self, caches, Ask);
  let done: Promise<unknown> = Promise.resolve();
  on.install?.({
    waitUntil: (p) => {
      done = p;
    },
  });
  await done;
}
const kinds = (files: Asked[]) => files.map((f) => [f.url.replace('https://x.test/gridschool/', ''), f.cache]);

it('files with a hash in their name may come from the browser’s copies; the rest always come from the server', async () => {
  const addAll = vi.fn<(files: Asked[]) => Promise<void>>(() => Promise.resolve());
  await install(addAll);
  expect(addAll).toHaveBeenCalledTimes(1);
  expect(kinds(addAll.mock.calls[0]?.[0] ?? [])).toEqual([
    ['', 'reload'],
    ['assets/index-abc.js', 'default'],
    ['fonts/figtree.woff2', 'reload'],
    ['manifest.webmanifest', 'reload'],
  ]);
});

it('a bad copy: everything is asked of the server instead', async () => {
  const addAll = vi
    .fn<(files: Asked[]) => Promise<void>>()
    .mockRejectedValueOnce(new TypeError('404'))
    .mockResolvedValue();
  await install(addAll);
  expect(kinds(addAll.mock.calls[1]?.[0] ?? []).map(([, cache]) => cache)).toEqual(FILES.map(() => 'reload'));
});

it('a page saved in a file’s place (a Wi-Fi sign-in, say): everything is asked of the server instead', async () => {
  const addAll = vi.fn<(files: Asked[]) => Promise<void>>(() => Promise.resolve());
  await install(addAll, 'text/html; charset=utf-8');
  expect(addAll).toHaveBeenCalledTimes(2);
  expect(kinds(addAll.mock.calls[1]?.[0] ?? []).map(([, cache]) => cache)).toEqual(FILES.map(() => 'reload'));
});

it('a file that can’t be saved fails the install, so the version before stays', async () => {
  await expect(install(() => Promise.reject(new Error('full')))).rejects.toThrow('full');
});
