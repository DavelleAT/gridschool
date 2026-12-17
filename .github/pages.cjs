// Called by github-script in the serialized Pages job.
async function pick({ github, context, core }) {
  const trigger = context.payload.workflow_run
  if (trigger) {
    // Docs-only commits can move main without starting app.yml. Reruns keep their original ID.
    const { data } = await github.rest.actions.listWorkflowRuns({
      ...context.repo, workflow_id: 'app.yml', branch: 'main', event: 'push', per_page: 1,
    })
    const latest = data.workflow_runs[0]
    if (!latest) throw new Error('Cannot verify the latest app push.')
    if (trigger.id !== latest.id) {
      core.notice('Skipping stale main build ' + trigger.id)
      return
    }
    return trigger.id
  }

  const runs = github.paginate.iterator(github.rest.actions.listWorkflowRuns, {
    ...context.repo, workflow_id: 'app.yml', branch: 'main', event: 'push', status: 'success', per_page: 100,
  })
  for await (const { data } of runs) {
    for (const run of data) {
      const { data: { artifacts } } = await github.rest.actions.listWorkflowRunArtifacts({
        ...context.repo, run_id: run.id, name: 'site',
      })
      if (artifacts.some(a => !a.expired && a.name === 'site')) return run.id
    }
  }
  throw new Error('No passing main push has a site artifact. Rebuild main first.')
}

// The upload returns the immutable ID. Listing by name immediately after upload
// sometimes returns zero entries even when the upload was finalized.
async function publish({ github, context, core }, id, wait = require('node:timers/promises').setTimeout) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Missing Pages artifact ID')
  const endpoint = '/repos/{owner}/{repo}/pages/deployments'
  const { data } = await github.request('POST ' + endpoint, {
    ...context.repo, artifact_id: id, pages_build_version: context.sha, oidc_token: await core.getIDToken(),
  })
  const params = { ...context.repo, deployment_id: data.id || data.status_url?.split('/').pop() || context.sha }
  const statusPath = endpoint + '/{deployment_id}'
  for (let attempt = 0; attempt < 90; attempt++) {
    await wait(5000)
    const { data: { status } } = await github.request('GET ' + statusPath, params)
    if (status === 'succeed') return data.page_url
    if (['deployment_failed', 'deployment_perms_error', 'deployment_content_failed',
         'deployment_cancelled', 'deployment_lost'].includes(status)) throw new Error(status)
  }
  await github.request('POST ' + statusPath + '/cancel', params)
  throw new Error('Pages timed out')
}

module.exports = { pick, publish }
