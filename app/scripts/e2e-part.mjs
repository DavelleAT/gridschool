// Runs one part of the browser tests, for GitHub:  node scripts/e2e-part.mjs 2/6 webkit-phone webkit-laptop
// Playwright's own --shard cuts the list into blocks, so one machine gets every slow lesson test and another gets
// none (12/24: 10 minutes against 2). Here the tests are dealt out like cards, so neighbors, which take about as
// long as each other, go to different machines. A new test needs nothing: it's in the list, so it's dealt.
// It fails if a test it was dealt didn't come back in the results.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [share = '', ...projects] = process.argv.slice(2);
const [part, parts] = share.split('/').map(Number);
if (!(part >= 1 && part <= parts) || !projects.length) {
  console.error('usage: node scripts/e2e-part.mjs <part>/<parts> <project> [<project>...]');
  process.exit(2);
}
const dir = mkdtempSync(join(tmpdir(), 'e2e-part-'));
const only = projects.flatMap((p) => ['--project', p]);
const playwright = (args, json, stdio) =>
  spawnSync('npx', ['playwright', 'test', ...only, ...args], {
    stdio,
    env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: json },
  });

/** Every test in a JSON report, in order, as a line of Playwright's --test-list. */
function tests(file) {
  const out = [];
  const walk = (suite, titles) => {
    for (const s of suite.specs ?? [])
      for (const t of s.tests) out.push([`[${t.projectName}]`, s.file, ...titles, s.title]);
    for (const s of suite.suites ?? []) walk(s, [...titles, s.title]);
  };
  // the outermost suites are the files
  for (const s of JSON.parse(readFileSync(file, 'utf8')).suites) walk(s, []);
  return out.map((names) => {
    // Playwright splits each line at this mark and trims the pieces, so a title like that would match nothing
    if (names.some((n) => n !== n.trim() || /[›\n]/.test(n))) throw new Error(`can't list: ${names.join(' | ')}`);
    return names.join(' › ');
  });
}

const all = join(dir, 'all.json');
const listed = playwright(['--list', '--reporter=json'], all, ['ignore', 'ignore', 'inherit']);
if (listed.status !== 0) throw new Error('playwright --list failed');
const every = tests(all);
if (new Set(every).size !== every.length) throw new Error('two tests have the same name');
// one project after the other: dealt test by test, the phone copy of each would go to one machine and the laptop copy,
// often skipped, to the next
const byProject = projects.flatMap((p) => every.filter((t) => t.startsWith(`[${p}] `)));
if (byProject.length !== every.length) throw new Error('a test of another project is in the list');
const mine = byProject.filter((_, i) => i % parts === part - 1);
if (!mine.length) throw new Error('no tests in this part');
writeFileSync(join(dir, 'list.txt'), mine.join('\n'));
console.log(`part ${part} of ${parts}: ${mine.length} of ${every.length} tests`);

const ran = join(dir, 'ran.json');
// a WebKit page is several busy processes: with four at once on GitHub's four cores, 5 tests in 750 needed a second try
const workers = projects.some((p) => p.startsWith('webkit')) ? ['--workers=3'] : [];
const { status } = playwright(['--test-list', join(dir, 'list.txt'), ...workers], ran, 'inherit');
if (status !== 0) process.exit(status ?? 1);
const missing = new Set(mine);
for (const t of tests(ran)) missing.delete(t);
if (missing.size) {
  console.error(`${missing.size} tests never ran:\n${[...missing].join('\n')}`);
  process.exit(1);
}
