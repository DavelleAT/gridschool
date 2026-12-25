const { test } = require('node:test')
const assert = require('node:assert/strict')
const { find, LAST } = require('./pages-reuse.cjs')

const sha = 'a'.repeat(40)
/** GitHub, holding one green branch run of this commit; `change` spoils it. */
function world(change = () => {}) {
  const w = {
    context: { eventName: 'push', ref: 'refs/heads/main', sha, repo: { owner: 'o', repo: 'r' } },
    run: {
      id: 7, head_sha: sha, event: 'workflow_dispatch', status: 'completed', conclusion: 'success',
      path: '.github/workflows/app.yml', head_repository: { full_name: 'o/r' }, html_url: 'url',
    },
    jobs: [{ name: 'build', head_sha: sha, conclusion: 'success' }, { name: LAST, head_sha: sha, conclusion: 'success' }],
    artifacts: [{ name: 'site', expired: false, workflow_run: { head_sha: sha } }],
  }
  change(w)
  w.asked = []
  const github = { rest: { actions: {
    listWorkflowRuns: async (o) => (w.asked.push(o), { data: { workflow_runs: w.run ? [w.run] : [] } }),
    listJobsForWorkflowRun: async (o) => (w.asked.push(o), { data: { jobs: w.jobs } }),
    listWorkflowRunArtifacts: async (o) => (w.asked.push(o), { data: { artifacts: w.artifacts } }),
  } } }
  return { w, args: { github, context: w.context, core: { notice() {} } } }
}

test('main reuses a green branch run of the exact same commit, with its build', async () => {
  const { w, args } = world()
  assert.equal(await find(args), 7)
  assert.equal(w.asked[0].head_sha, sha)
  assert.equal(w.asked[0].workflow_id, 'app.yml')
  assert.deepEqual(w.asked.slice(1).map(o => o.run_id), [7, 7])
})

for (const [what, change] of Object.entries({
  'no run of it': w => { w.run = null },
  'a run of another commit': w => { w.run.head_sha = 'b'.repeat(40) },
  'a pull request (it tests a merge)': w => { w.run.event = 'pull_request' },
  'an earlier push to main': w => { w.run.event = 'push' },
  'a run that failed': w => { w.run.conclusion = 'failure' },
  'a run that was cancelled': w => { w.run.conclusion = 'cancelled' },
  'a run still going': w => { w.run.status = 'in_progress'; w.run.conclusion = null },
  'another workflow': w => { w.run.path = '.github/workflows/other.yml' },
  'a fork': w => { w.run.head_repository.full_name = 'x/r' },
  'a run without the last check': w => { w.jobs.pop() },
  'a run whose last check was skipped': w => { w.jobs[1].conclusion = 'skipped' },
  'no build': w => { w.artifacts = [] },
  'an expired build': w => { w.artifacts[0].expired = true },
  'a build of another commit': w => { w.artifacts[0].workflow_run.head_sha = 'b'.repeat(40) },
  'two builds': w => { w.artifacts.push(w.artifacts[0]) },
  'a push to another branch': w => { w.context.ref = 'refs/heads/x' },
  'a run by hand': w => { w.context.eventName = 'workflow_dispatch' },
})) test('main runs every test itself: ' + what, async () => {
  assert.equal(await find(world(change).args), undefined)
})

test('app.yml: the last check needs every other job, and nothing skips the tests but a build kept from a green run', () => {
  const yml = require('node:fs').readFileSync(__dirname + '/workflows/app.yml', 'utf8')
  const jobs = Object.fromEntries(
    yml.slice(yml.indexOf('\njobs:\n') + 7).split(/^  (?=[\w-]+:$)/m).slice(1).map(s => [s.slice(0, s.indexOf(':')), s]))
  const { all, reuse, e2e, ...rest } = jobs
  assert.match(all, new RegExp(`name: ${LAST}\n`))
  assert.match(all, /if: always\(\)\n/)
  assert.deepEqual(/needs: \[(.*)\]/.exec(all)[1].split(', ').sort(), Object.keys(jobs).filter(j => j !== 'all').sort())
  // a second try of a push (after its build expired, say) tests everything again
  assert.match(reuse, /if: github\.event_name == 'push' && github\.run_attempt == 1\n/)
  assert.deepEqual(Object.keys(rest).sort(), ['build', 'check', 'unit'])
  for (const j of Object.values(rest)) assert.match(j, /if: \$\{\{ !cancelled\(\) && needs\.reuse\.outputs\.kept != 'true' \}\}\n/)
  assert.match(e2e, /if: \$\{\{ !cancelled\(\) && needs\.build\.result == 'success' \}\}\n/)
  // "kept" is said last, after the build is up again as this run's own
  assert.ok(reuse.indexOf('kept=true') > reuse.indexOf('actions/upload-artifact'))
})
