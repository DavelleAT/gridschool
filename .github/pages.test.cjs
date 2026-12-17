const { test } = require('node:test')
const assert = require('node:assert/strict')
const { pick } = require('./pages.cjs')

test('a docs-only HEAD does not disqualify the latest app push, but an older rerun is stale', async () => {
  const github = { rest: {
    repos: { getBranch: async () => ({ data: { commit: { sha: 'docs-only' } } }) },
    actions: { listWorkflowRuns: async (options) => {
      assert.deepEqual(options, { workflow_id: 'app.yml', branch: 'main', event: 'push', per_page: 1 })
      return { data: { workflow_runs: [{ id: 123 }] } }
    } },
  } }
  const run = { head_sha: 'app-change', id: 123 }
  const args = { github, context: { payload: { workflow_run: run } }, core: { notice() {} } }
  assert.equal(await pick(args), 123)
  run.id = 122
  assert.equal(await pick(args), undefined)
})

test('manual new requires the latest app push to pass and still have a site', async () => {
  const latest = { id: 3, conclusion: 'success' }
  const site = { name: 'site', expired: true }
  const github = { rest: { actions: {
    listWorkflowRuns: async () => ({ data: { workflow_runs: [latest, { id: 2 }] } }),
    listWorkflowRunArtifacts: async ({ run_id }) => {
      assert.equal(run_id, latest.id)
      return { data: { artifacts: [site] } }
    },
  } } }
  const args = { github, context: { payload: {} } }
  await assert.rejects(pick(args), /Rebuild main first/)
  site.expired = false
  assert.equal(await pick(args), 3)
  latest.conclusion = 'failure'
  await assert.rejects(pick(args), /Rebuild main first/)
})

test('Pages retries once after a failed attempt and propagates a second failure', () => {
  const workflow = require('node:fs').readFileSync(__dirname + '/workflows/deploy.yml', 'utf8')
  const steps = workflow.split(/^      - /m)
  const attempts = steps.filter(step => step.includes('uses: actions/deploy-pages@v4'))
  assert.equal(attempts.length, 2)
  assert.match(attempts[0], /id: deployment\n/)
  assert.match(attempts[0], /continue-on-error: true/)
  const delay = steps[steps.indexOf(attempts[0]) + 1]
  assert.match(delay, /run: sleep 30/)
  for (const step of [delay, attempts[1]]) assert.match(step, /if: steps\.deployment\.outcome == 'failure'/)
  assert.doesNotMatch(attempts[1], /continue-on-error/)
})
