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

module.exports = { pick }
