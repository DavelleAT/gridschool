const { test } = require('node:test')
const assert = require('node:assert/strict')
const { pick, publish } = require('./pages.cjs')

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

test('manual new skips missing and expired builds', async () => {
  const github = {
    paginate: { async *iterator(_, options) {
      assert.equal(options.workflow_id, 'app.yml')
      yield { data: [{ id: 3 }, { id: 2 }] }
      yield { data: [{ id: 1 }] }
    } },
    rest: { actions: { listWorkflowRunArtifacts: async ({ run_id }) => ({
      data: { artifacts: run_id === 3 ? [] : [{ name: 'site', expired: run_id === 2 }] },
    }) } },
  }
  assert.equal(await pick({ github, context: { payload: {} } }), 1)
})

test('publish by upload ID without listing artifacts and require Pages success', async () => {
  const calls = []
  const github = { request: async (path, body) => {
    calls.push([path, body])
    return { data: { id: 'build', page_url: 'url', status: calls.length === 3 ? 'succeed' : 'pending' } }
  } }
  const args = { github, context: { sha: 'abc' }, core: { getIDToken: async () => 'token' } }
  await assert.rejects(publish(args, NaN), /Missing/)
  assert.equal(await publish(args, 17007012780, async () => {}), 'url')
  assert.equal(calls.length, 3)
  assert.match(calls[0][0], /^POST .*pages\/deployments$/)
  assert.equal(calls[0][1].artifact_id, 17007012780)
  assert.equal(calls[2][1].deployment_id, 'build')
})
