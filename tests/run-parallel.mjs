// Run package.json's test commands concurrently. TEST_BROWSER_JOBS defaults to 4.
// TEST_LOG_DIR defaults to test-logs/ and contains a separate directory for each run.
// TEST_ONLY / TEST_SKIP: comma-separated job names (as the summary table names them: e2e-desktop, e2e-phone, pwa...)
// to run only those, or all but those. CI splits the suite into parallel jobs this way.
import {spawn} from 'node:child_process';
import {mkdir, mkdtemp, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dataScripts = new Set(['verify-drills', 'verify-play', 'spot-stream', 'progress-ids']);

function getJobs(testScript) {
  const jobs = [];
  const names = new Set();
  function add(command, script, label) {
    let name = label;
    for (let i = 2; names.has(name); i++) name = label + '-' + i;
    names.add(name);
    jobs.push({command, name, browser: !dataScripts.has(script)});
  }

  for (const entry of testScript.split('&&')) {
    const command = entry.trim();
    if (!command) throw new Error('Empty command in package.json scripts.test');
    const [, file, args] = command.match(/^node\s+(?:\.\/)?(tests\/[\w./-]+\.mjs)(\s.*)?$/) ?? [];
    const script = file ? path.basename(file, '.mjs') : 'command-' + (jobs.length + 1);
    if (file === 'tests/e2e.mjs' && !args) {
      add(command + ' --desktop', script, 'e2e-desktop');
      add(command + ' --phone --skip-shared', script, 'e2e-phone');
    } else {
      add(command, script, script);
    }
  }
  return jobs;
}

function readCounts(lines) {
  const output = lines.join('\n');
  // Prefer the suite's final tally. E2E can print the same failed check twice.
  const tally = output.match(/^\s*(\d+) passed,\s*(\d+) failed\s*$/im);
  if (tally) return {passed: Number(tally[1]), failed: Number(tally[2])};

  const failures = output.match(/^\s*(?:FAILED \((\d+)\):|(\d+) failure\(s\):|(\d+) FAILED)\s*$/im);
  const passed = output.match(/^\s*ok[ \t]+/gm)?.length ?? 0;
  const failed = output.match(/^\s*FAIL[ \t]+\S/gm)?.length ?? 0;
  if (failures) return {passed: passed || null, failed: Number(failures.slice(1).find(Boolean))};
  if (passed || failed) return {passed, failed};

  const boards = [...output.matchAll(/\bAll (\d+) (?:spot practice (?:list )?)?boards (?:verified|have their pattern)/gi)];
  if (boards.length) return {passed: boards.reduce((total, [, count]) => total + Number(count), 0), failed: 0};

  if (/^all Play puzzles verified$/im.test(output)) {
    const levels = [...output.matchAll(/^\w+\s+(\d+) puzzles, givens /gm)];
    return {passed: levels.reduce((total, [, count]) => total + Number(count), 0), failed: 0};
  }
  return {passed: null, failed: null};
}

async function runJob(job, logDir) {
  const started = performance.now();
  const lines = [];
  function report(line) {
    lines.push(line);
    console.log('[' + job.name + '] ' + line);
  }

  const child = spawn(job.command, {
    cwd: root,
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {...process.env, TEST_SCREENSHOT_DIR: path.join(logDir, job.name, 'screenshots')},
  });
  child.on('error', error => report(error.message));
  const closed = new Promise(resolve => child.once('close', (code, signal) => resolve({code, signal})));
  async function readLines(stream) {
    for await (const line of createInterface({input: stream, crlfDelay: Infinity})) report(line);
  }
  const [{code, signal}] = await Promise.all([closed, readLines(child.stdout), readLines(child.stderr)]);
  if (signal) report('Terminated by ' + signal);
  const duration = ((performance.now() - started) / 1000).toFixed(2) + 's';
  await writeFile(path.join(logDir, job.name + '.log'), lines.length ? lines.join('\n') + '\n' : '');
  const counts = readCounts(lines);
  return {script: job.name, ...counts, exit: code ?? 1, duration};
}

async function main() {
  const browserLimit = Number(process.env.TEST_BROWSER_JOBS ?? 4);
  if (!Number.isSafeInteger(browserLimit) || browserLimit < 1) {
    throw new Error('TEST_BROWSER_JOBS must be a positive integer');
  }
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const names = v => new Set((v || '').split(',').map(x => x.trim()).filter(Boolean));
  const only = names(process.env.TEST_ONLY), skip = names(process.env.TEST_SKIP);
  const all = getJobs(pkg.scripts.test);
  for (const name of [...only, ...skip]) if (!all.some(job => job.name === name)) throw new Error('No test job named ' + name);
  const jobs = all.filter(job => (!only.size || only.has(job.name)) && !skip.has(job.name));
  if (!jobs.length) throw new Error('TEST_ONLY and TEST_SKIP leave no jobs to run');
  const logRoot = path.resolve(root, process.env.TEST_LOG_DIR || 'test-logs');
  await mkdir(logRoot, {recursive: true});
  const logDir = await mkdtemp(path.join(logRoot, 'run-'));
  console.log('Logs: ' + logDir);

  const browserQueue = jobs.filter(job => job.browser);
  async function runBrowserQueue() {
    for (let job = browserQueue.shift(); job; job = browserQueue.shift()) {
      job.result = await runJob(job, logDir);
    }
  }
  const dataRuns = jobs.filter(job => !job.browser).map(async job => {
    job.result = await runJob(job, logDir);
  });
  const browserRuns = Array.from({length: Math.min(browserLimit, browserQueue.length)}, runBrowserQueue);
  await Promise.all([...dataRuns, ...browserRuns]);

  const summary = jobs.map(job => job.result);
  console.table(summary);
  return summary.some(result => result.exit !== 0 || result.failed > 0) ? 1 : 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
console.log('EXIT ' + process.exitCode);
