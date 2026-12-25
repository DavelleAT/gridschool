/* global window, document, location, requestAnimationFrame, MutationObserver -- what runs in the page */
// How fast the built app feels on an older phone: a 402x874 screen, the processor slowed 4x and a slow network, in
// Chrome. It opens the app for the first time and later on, moves around it, plays, finishes a puzzle and answers
// Spot questions, and prints the middle time of each. With two builds it takes turns between them, so a busy computer
// slows both the same.
//   npm run build && node scripts/speed.mjs                                one build (dist)
//   node scripts/speed.mjs --builds=before=<dist folder>,after=dist --runs=10   two builds (or more), side by side
//   --only=first,onward,later,offline,tabs,lesson,puzzle,board,hint,finish,spot,save   some of it
//   --counts   how many functions run instead (the same every time, so one or two runs are enough)
//   --json=<file>   every number, not only the middle ones
// The network is the server's own: 1.6 Mbit/s and 150 ms there and back, shared by everything on the page and the
// service worker (Chrome's own slow network doesn't slow a worker), over HTTP/2 with GitHub Pages' caching and gzip.
import { execFileSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createSecureServer } from 'node:http2';
import { extname, join, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { createServer as createVite } from 'vite';

const app = resolve(import.meta.dirname, '..');
const arg = (name, or) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const RUNS = Number(arg('runs', '10'));
const CPU = Number(arg('cpu', '4'));
const COUNTS = process.argv.includes('--counts');
const ALL = [
  'first',
  'onward',
  'later',
  'offline',
  'tabs',
  'lesson',
  'puzzle',
  'board',
  'hint',
  'finish',
  'spot',
  'save',
];
const only = new Set(arg('only', ALL.join()).split(','));
const builds = arg('builds')
  ? Object.fromEntries(
      arg('builds')
        .split(',')
        .map((b) => b.split('=')),
    )
  : { app: 'dist' };

// ---------------------------------------------------------------- the server, and the slow network

const RATE = 200; // bytes a millisecond: 1.6 Mbit/s
const TRIP = 150;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

async function serve(dist) {
  const files = new Map();
  for (const f of walk(dist)) {
    const raw = readFileSync(f);
    const type = TYPES[extname(f)] ?? 'text/plain; charset=utf-8';
    const zip = !/image\/png|woff2/.test(type);
    files.set('/gridschool/' + relative(dist, f), {
      type,
      zip,
      body: zip ? gzipSync(raw) : raw,
      etag: `"${createHash('sha1').update(raw).digest('hex').slice(0, 16)}"`,
    });
  }
  files.set('/gridschool/', files.get('/gridschool/index.html'));
  // a certificate for this run only (browsers speak HTTP/2 only over https)
  const san = ['-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'];
  const pem = ['-nodes', '-days', '2', '-keyout', '/dev/stdout', '-out', '/dev/stdout'];
  const made = execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', ...pem, ...san], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const part = (name) => new RegExp(`-----BEGIN ${name}-----[^]*?-----END ${name}-----`).exec(made)?.[0];
  const cert = part('CERTIFICATE');
  const server = createSecureServer({ key: part('PRIVATE KEY'), cert });
  const spki = new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' });

  const net = { slow: false, log: [] };
  // what's waiting to be sent: the most urgent first (the browser says how urgent each file is), and in turn
  const queue = [];
  let sent = performance.now();
  const pump = () => {
    const now = performance.now();
    let budget = Math.min((now - sent) * RATE, RATE * 40);
    sent = now;
    while (budget > 0 && queue.length) {
      const job = queue.reduce((a, b) => (b.u < a.u ? b : a));
      queue.splice(queue.indexOf(job), 1);
      const part = job.body.subarray(job.at, job.at + Math.min(1400, Math.max(1, Math.ceil(budget))));
      job.at += part.length;
      budget -= part.length;
      if (job.stream.destroyed) continue;
      if (job.at < job.body.length) {
        job.stream.write(part);
        queue.push(job);
      } else job.stream.end(part);
    }
    if (queue.length) setTimeout(pump, 4);
  };
  server.on('session', (s) => {
    s.on('error', () => undefined);
    s.fresh = true;
  });
  server.on('stream', (stream, h) => {
    stream.on('error', () => undefined);
    const path = h[':path'].split('?')[0];
    const file = files.get(path);
    const same = file && h['if-none-match'] === file.etag;
    const body = file && !same ? file.body : Buffer.alloc(0);
    net.log.push({ at: Date.now(), path, bytes: body.length, worker: (h.referer ?? '').endsWith('/sw.js') });
    const answer = () => {
      if (stream.destroyed) return;
      stream.respond({
        ':status': !file ? 404 : same ? 304 : 200,
        'cache-control': 'max-age=600',
        ...(file
          ? { 'content-type': file.type, etag: file.etag, ...(file.zip ? { 'content-encoding': 'gzip' } : {}) }
          : {}),
      });
      if (!body.length || !net.slow) return void stream.end(body);
      queue.push({ stream, body, at: 0, u: Number(/u=(\d)/.exec(h.priority ?? '')?.[1] ?? 3) });
      if (queue.length === 1) {
        sent = performance.now();
        setTimeout(pump, 4);
      }
    };
    if (!net.slow) return void answer();
    // a new connection makes two trips more before its first file
    const wait = stream.session.fresh ? TRIP * 3 : TRIP;
    stream.session.fresh = false;
    setTimeout(answer, wait);
  });
  await new Promise((r) => server.listen(0, r));
  // trusted by name: with certificate errors only ignored, Chrome wouldn't cache a thing
  const trust = createHash('sha256').update(spki).digest('base64');
  return {
    trust,
    url: `https://localhost:${String(server.address().port)}/gridschool/`,
    net,
    close: () => server.close(),
  };
}

// ---------------------------------------------------------------- the saves it opens on, made with the app's own code

async function makeSaves() {
  const vite = await createVite({
    root: app,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  const E = await vite.ssrLoadModule('/src/engine/index.ts');
  const M = await vite.ssrLoadModule('/src/save/model.ts');
  const W = await vite.ssrLoadModule('/src/screens/play/model.ts');
  const now = Date.now();
  const prefs = { auto: false, marks: false };
  const passed = { seen: true, warm: true, learned: true, drilled: true, passed: true };
  const mastered = { ...passed, applied: true, mastered: true, applyDone: ['x'], cheer: true };
  const day = (back) => {
    const d = new Date(now - back * 864e5);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  };
  /** A puzzle played by hand until `left` squares are empty, with notes on the way, as someone really plays. */
  const played = async (L, n, left) => {
    let g = await E.startPlay(L, n, 'coach', prefs);
    const open = g.data.b.flatMap((v, i) => (v ? [] : [i]));
    for (const i of open.slice(0, 20)) {
      const d = g.solution[i];
      g = E.playEnter({ ...g, selected: i, noteMode: true }, d, prefs, now);
      g = E.playEnter({ ...g, selected: i, noteMode: true }, (d % 9) + 1, prefs, now);
    }
    g = { ...g, noteMode: false };
    for (const i of open.slice(0, open.length - left))
      g = E.playEnter({ ...g, selected: i }, g.solution[i], prefs, now);
    return { ...g, elapsed: 400000 };
  };
  const put = (s, g) => {
    s.play.cur[g.L] = g.s;
    s.play.n[g.L] = g.s + 1;
    s.play.games[M.playGameKey(g.L, g.s)] = W.toSave(E.savePlay(g));
  };
  const make = (more) => {
    const s = structuredClone(M.freshSave(now));
    s.app.welcomed = true;
    s.app.intro = 'done';
    s.rev = 5;
    more(s);
    // read back as the app reads it, so nothing here is a save the app would mend
    const read = M.parseSave(JSON.stringify(s), now);
    if (read.kind !== 'ok') throw new Error('not a save the app opens');
    return JSON.stringify(read.save);
  };
  const skills = E.ORDER.map((t) => E.IDS[t]);
  const learned = (s, n) => {
    for (const id of skills.slice(0, n)) s.learn.lessons[id] = { ...(s.learn.lessons[id] ?? {}), ...mastered };
  };
  const [mid, end] = [await played(0, 0, 20), await played(0, 0, 1)];
  const many = [await played(0, 7, 6), await played(1, 6, 8), await played(2, 5, 9), await played(3, 4, 12)];
  const few = [2, 1].map(day);
  const saves = {
    // a few weeks in: eight skills, one puzzle open
    mid: make((s) => {
      learned(s, 8);
      s.today.streak = { days: few, did: Object.fromEntries(few.map((d) => [d, ['lesson']])) };
      put(s, mid);
    }),
    // one number from solved
    end: make((s) => {
      learned(s, 8);
      put(s, end);
    }),
    // a year and more in: every skill, a puzzle open at every level with its Undo, a practice round in every skill
    big: make((s) => {
      learned(s, skills.length);
      const days = Array.from({ length: 400 }, (_, k) => day(400 - k));
      s.today.days = days;
      s.today.streak = { days, did: Object.fromEntries(days.map((d) => [d, ['lesson', 'spot', 'keep', 'play']])) };
      s.stats = { solved: [120, 90, 60, 30], best: [200, 300, 500, 900] };
      for (const g of many) put(s, g);
      for (const t of E.ORDER) {
        const id = E.IDS[t];
        s.learn.lessons[id].attempts = Array.from({ length: 40 }, (_, k) => ({ d: day(k), ok: true }));
        const { round } = E.startPractice(t, 1000);
        s.learn.sessions[`drill:${id}:drill`] = E.savePractice(round);
      }
    }),
  };
  await vite.close();
  const at = (g) => {
    const i = g.data.b.findIndex((v) => !v);
    return { cell: i, digit: g.solution[i] };
  };
  const moves = (g) => g.data.b.flatMap((v, i) => (v ? [] : [{ cell: i, digit: g.solution[i] }]));
  return { saves, last: at(end), midMoves: moves(mid), bigMoves: moves(many[0]) };
}

// ---------------------------------------------------------------- the page

/** Runs in the page before anything else: when screens are ready, how long a tap takes to show, and long tasks. */
function watch() {
  const w = window;
  w.sp = { ready: {}, long: [], cls: 0 };
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.sp.long.push([e.startTime, e.duration]);
    }).observe({ type: 'longtask', buffered: true });
  } catch {
    /* an older browser */
  }
  const painted = (then) =>
    requestAnimationFrame(() => {
      const c = new MessageChannel();
      c.port1.onmessage = () => then(performance.now());
      c.port2.postMessage(0);
    });
  // the first time each screen has its title and something under it
  const look = () => {
    const at = document.querySelector('[data-screen]');
    const name = at?.dataset.screen;
    if (!name || w.sp.ready[name] !== undefined || !at.querySelector('#screen-title')) return;
    w.sp.ready[name] = 0;
    painted((t) => (w.sp.ready[name] = t));
  };
  new MutationObserver(look).observe(document, { childList: true, subtree: true });
  /** The next click, from the finger to the frame that shows `sel` (or simply the next frame). */
  w.sp.tap = (sel, not) => {
    w.sp.done = null;
    document.addEventListener(
      'click',
      (e) => {
        const from = e.timeStamp;
        const check = () => {
          if (sel && !!document.querySelector(sel) === !!not) return void requestAnimationFrame(check);
          painted((t) => (w.sp.done = { ms: t - from, from }));
        };
        queueMicrotask(() => painted(check));
      },
      { capture: true, once: true },
    );
  };
}

const { saves, last, midMoves, bigMoves } = await makeSaves();
const sites = {};
for (const [name, dist] of Object.entries(builds)) sites[name] = await serve(resolve(dist));
const browser = await chromium.launch({
  args: [
    '--ignore-certificate-errors-spki-list=' +
      Object.values(sites)
        .map((s) => s.trust)
        .join(),
  ],
});
const found = {};
const add = (build, name, value) => ((found[name] ??= {})[build] ??= []).push(value);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function phone(site, save) {
  const { origin } = new URL(site.url);
  const text = save && saves[save];
  return browser.newContext({
    viewport: { width: 402, height: 874 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    ...(text
      ? { storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: 'gsnext.save', value: text }] }] } }
      : {}),
  });
}
async function newPage(ctx) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => {
    throw e;
  });
  await page.addInitScript(watch);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  if (COUNTS) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: false });
  } else await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  return { page, cdp };
}
/** A visit that leaves the service worker in charge, as every visit after the first has it. */
async function settle(site, save, hash = '') {
  const ctx = await phone(site, save);
  const page = await ctx.newPage();
  await page.goto(site.url + hash);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60000 });
  await page.waitForTimeout(700);
  await page.close();
  return ctx;
}
const ready = (page, screen) =>
  page.waitForFunction((s) => window.sp.ready[s], screen, { timeout: 60000, polling: 50 }).then((h) => h.jsonValue());
const work = async (cdp) => {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
  let calls = 0;
  if (COUNTS) {
    const { result } = await cdp.send('Profiler.takePreciseCoverage');
    for (const s of result)
      if (s.url.includes('/gridschool/')) for (const f of s.functions) calls += f.ranges[0]?.count ?? 0;
  }
  return { script: m.ScriptDuration * 1000, layouts: m.LayoutCount, styles: m.RecalcStyleCount, calls };
};
/** One tap: the time to the frame that shows it, the work it took, and any long task in the second after it. */
async function tap(build, name, { page, cdp }, sel, shows, { rest = 500, gone = false, quiet = false } = {}) {
  const el = page.locator(sel).first();
  await el.waitFor();
  const box = await el.boundingBox();
  const a = await work(cdp);
  await page.evaluate(([s, n]) => window.sp.tap(s, n), [shows, gone]);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  const { ms, from } = await page
    .waitForFunction(() => window.sp.done, null, { timeout: 30000, polling: 50 })
    .then((h) => h.jsonValue());
  await page.waitForTimeout(rest);
  const b = await work(cdp);
  const long = await page.evaluate(
    ([t]) => window.sp.long.filter(([s, d]) => s + d > t).map(([s, d]) => [s - t, d]),
    [from],
  );
  if (quiet) return;
  if (COUNTS) return void add(build, `${name}: functions run`, b.calls); // since the last reading: Chrome starts again at each
  add(build, `${name}: tap to screen, ms`, ms);
  add(build, `${name}: script, ms`, b.script - a.script);
  add(build, `${name}: longest task, ms`, Math.max(0, ...long.map(([, d]) => d)));
}
const key = (d) => `.number-pad-key:has(.number-pad-num:text-is("${String(d)}"))`;
const bytesOf = (log) => log.reduce((n, r) => n + r.bytes, 0) / 1000;

// ---------------------------------------------------------------- what someone does

const scenes = {
  async first(build, site) {
    const ctx = await phone(site);
    const p = await newPage(ctx);
    site.net.slow = !COUNTS;
    site.net.log.length = 0;
    const t0 = Date.now();
    await p.page.goto(site.url, { waitUntil: 'commit' });
    const at = await ready(p.page, 'welcome');
    const origin = await p.page.evaluate(() => performance.timeOrigin);
    const until = [...site.net.log].filter((r) => r.at < origin + at);
    await p.page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 90000, polling: 100 });
    const offline = Date.now() - t0;
    await sleep(300);
    site.net.slow = false;
    const paint = await p.page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0]?.startTime);
    const long = await p.page.evaluate(() => window.sp.long.reduce((n, [, d]) => n + Math.max(0, d - 50), 0));
    const code = await p.page.evaluate(() =>
      Math.max(...performance.getEntriesByType('resource').map((r) => (r.name.endsWith('.js') ? r.responseEnd : 0))),
    );
    if (COUNTS) add(build, 'First open: functions run', (await work(p.cdp)).calls);
    else {
      add(build, 'First open: something on screen, ms', paint);
      add(build, 'First open: Welcome ready, ms', at);
      add(build, 'First open: time blocked, ms', long);
      add(build, 'First open: the code of every screen here, ms', code);
      add(build, 'First open: ready to work offline, ms', offline);
      add(build, 'First open: files asked for before Welcome', until.length);
      add(build, 'First open: files asked for in all', site.net.log.length);
      add(build, 'First open: KB in all', bytesOf(site.net.log));
      add(build, 'First open: KB for the worker', bytesOf(site.net.log.filter((r) => r.worker)));
    }
    await ctx.close();
  },
  // someone who taps on the moment Welcome is there, with the rest still on its way
  async onward(build, site) {
    const ctx = await phone(site);
    const p = await newPage(ctx);
    site.net.slow = true;
    await p.page.goto(site.url, { waitUntil: 'commit' });
    const from = await ready(p.page, 'welcome');
    await p.page.evaluate(() => (location.hash = '#/intro/1'));
    const at = await ready(p.page, 'intro');
    if (!COUNTS) {
      add(build, 'Straight on from Welcome: How sudoku works, ms', at - from);
      add(build, 'Straight on from Welcome: ready since the start, ms', at);
    }
    await ctx.close();
  },
  async later(build, site) {
    for (const save of ['mid', 'big']) {
      const ctx = await settle(site, save);
      const p = await newPage(ctx);
      site.net.slow = !COUNTS;
      site.net.log.length = 0;
      await p.page.goto(site.url, { waitUntil: 'commit' });
      const at = await ready(p.page, 'today');
      await sleep(1500);
      site.net.slow = false;
      const name = save === 'mid' ? 'Later open' : 'Later open, big old save';
      const [html, long] = await p.page.evaluate(() => [
        performance.getEntriesByType('navigation')[0].responseEnd,
        window.sp.long.reduce((n, [, d]) => n + Math.max(0, d - 50), 0),
      ]);
      if (COUNTS) add(build, `${name}: functions run`, (await work(p.cdp)).calls);
      else {
        add(build, `${name}: Today ready, ms`, at);
        add(build, `${name}: of that, after the page arrived, ms`, at - html);
        add(build, `${name}: time blocked, ms`, long);
        add(build, `${name}: KB`, bytesOf(site.net.log));
      }
      await ctx.close();
    }
  },
  async offline(build, site) {
    const ctx = await settle(site, 'mid');
    await ctx.setOffline(true);
    const p = await newPage(ctx);
    await p.page.goto(site.url, { waitUntil: 'commit' });
    const at = await ready(p.page, 'today');
    if (!COUNTS) add(build, 'Offline open: Today ready, ms', at);
    await ctx.close();
  },
  async tabs(build, site) {
    const ctx = await settle(site, 'mid');
    const p = await newPage(ctx);
    await p.page.goto(site.url);
    await ready(p.page, 'today');
    await sleep(1200);
    const go = (name, screen) =>
      tap(build, name, p, `nav a[href="#/${screen}"]`, `[data-screen="${screen}"] #screen-title`);
    await go('Today to Learn', 'learn');
    await go('Learn to Play', 'play');
    await go('Play to Today', 'today');
    await go('Today to Learn again', 'learn');
    await ctx.close();
  },
  async lesson(build, site) {
    const ctx = await settle(site, 'mid');
    const p = await newPage(ctx);
    await p.page.goto(site.url + '#/learn');
    await ready(p.page, 'learn');
    await sleep(1200);
    await p.page.evaluate(() => {
      const a = document.createElement('a');
      a.href = '#/learn/xwing/watch';
      a.id = 'go';
      a.textContent = 'go';
      a.style.cssText = 'position:fixed;top:300px;left:100px;width:90px;height:60px;z-index:9999';
      document.body.append(a);
    });
    await tap(build, 'Open a lesson', p, '#go', '.teach .teach-foot button:not(:disabled)');
    await p.page.evaluate(() => document.querySelector('#go').remove());
    for (let k = 0; k < 6; k++)
      await tap(build, 'Next in a lesson', p, '.teach-foot [data-lesson-key="main"]', '.teach .board', { rest: 550 });
    await ctx.close();
  },
  async puzzle(build, site) {
    const ctx = await settle(site, 'mid', '#/play');
    const p = await newPage(ctx);
    await p.page.goto(site.url + '#/play');
    await ready(p.page, 'play');
    await sleep(1200);
    await tap(build, 'Open a puzzle left open', p, '.play-resume button', '.stage .board');
    await ctx.close();
  },
  async board(build, site, save = 'mid', name = 'Tap', moves = midMoves, n = 8) {
    const ctx = await settle(site, save, '#/play');
    const p = await newPage(ctx);
    await p.page.goto(site.url + '#/play');
    await ready(p.page, 'play');
    await sleep(1500);
    await p.page.evaluate(() => (location.hash = '#/play/game'));
    await p.page.locator('.stage, .play-paused').first().waitFor();
    await sleep(800);
    const keep = p.page.getByRole('button', { name: 'Keep playing' });
    if (await keep.count()) await keep.tap();
    await p.page.locator('.stage .board').waitFor();
    await sleep(800);
    for (const { cell, digit } of moves.slice(0, n)) {
      await tap(build, `${name} a square`, p, `.board-cell[data-i="${String(cell)}"]`, null, { rest: 300 });
      await tap(build, `${name} a number`, p, key(digit), null, { rest: 700 });
    }
    return { ctx, p };
  },
  async hint(build, site) {
    const { ctx, p } = await scenes.board(build, site, 'mid', '', midMoves, 0);
    for (const name of ['Hint', 'Where?', 'Show me', 'Do it'])
      await tap(build, name, p, '[role="toolbar"] [aria-keyshortcuts$="H"]', null, { rest: 600 });
    await ctx.close();
  },
  async finish(build, site) {
    const { ctx, p } = await scenes.board(build, site, 'end', '', midMoves, 0);
    await tap(build, '', p, `.board-cell[data-i="${String(last.cell)}"]`, null, { quiet: true });
    await tap(build, 'Last number', p, key(last.digit), '.board-solved', { rest: 900 });
    await ctx.close();
  },
  async save(build, site) {
    const { ctx } = await scenes.board(build, site, 'big', 'Big old save: tap', bigMoves, 5);
    await ctx.close();
  },
  async spot(build, site) {
    for (const [id, name] of [
      ['xwing', 'Spot X-Wings'],
      ['hiddensubset', 'Spot hidden groups'],
    ]) {
      const ctx = await settle(site, 'big');
      const p = await newPage(ctx);
      await p.page.goto(site.url + '#/learn');
      await ready(p.page, 'learn');
      await sleep(1200);
      await p.page.evaluate((id) => {
        const a = document.createElement('a');
        a.href = `#/learn/${id}/spot`;
        a.id = 'go';
        a.textContent = 'go';
        a.style.cssText = 'position:fixed;top:300px;left:100px;width:90px;height:60px;z-index:9999';
        document.body.append(a);
      }, id);
      await tap(build, `${name}: open`, p, '#go', '.ask .board');
      await p.page.evaluate(() => document.querySelector('#go').remove());
      for (let k = 0; k < 5; k++) {
        await tap(build, `${name}: next board (Skip)`, p, '[aria-label="Skip this board"]', '.ask .board', {
          rest: 600,
        });
      }
      await ctx.close();
    }
  },
};

// ---------------------------------------------------------------- run it, and print it

const names = Object.keys(builds);
for (let run = 0; run < RUNS; run++) {
  for (const scene of ALL.filter((s) => only.has(s)))
    for (const build of run % 2 ? [...names].reverse() : names) {
      const out = await scenes[scene](build, sites[build]);
      if (out?.ctx) await out.ctx.close();
      sites[build].net.slow = false;
    }
  process.stderr.write(`run ${String(run + 1)} of ${String(RUNS)}\n`);
}
await browser.close();
for (const s of Object.values(sites)) s.close();

const middle = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const spread = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return `${s[Math.floor(s.length / 4)].toFixed(0)}-${s[Math.floor((s.length * 3) / 4)].toFixed(0)}`;
};
console.log(`| | ${names.map((n) => `${n} | middle half`).join(' | ')} | times |`);
console.log(`|---|${names.map(() => '---:|---:|').join('')}---:|`);
for (const [name, by] of Object.entries(found))
  console.log(
    `| ${name} | ${names.map((n) => `${middle(by[n]).toFixed(0)} | ${spread(by[n])}`).join(' | ')} | ${String(by[names[0]].length)} |`,
  );
const json = arg('json');
if (json) writeFileSync(json, JSON.stringify({ builds, cpu: CPU, runs: RUNS, found }, null, 1));
process.exit(0);
