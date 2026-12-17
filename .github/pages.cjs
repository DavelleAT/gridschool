// Called by github-script in the serialized Pages job.
async function pick({ github, context, core }) {
  const trigger = context.payload.workflow_run
  // Docs-only commits can move main without starting app.yml. Reruns keep their original ID.
  const { data } = await github.rest.actions.listWorkflowRuns({
    ...context.repo, workflow_id: 'app.yml', branch: 'main', event: 'push', per_page: 1,
  })
  const latest = data.workflow_runs[0]
  if (!latest) throw new Error('Cannot verify the latest app push.')
  if (trigger) {
    if (trigger.id !== latest.id) {
      core.notice('Skipping stale main build ' + trigger.id)
      return
    }
    return trigger.id
  }

  if (latest.conclusion === 'success') {
    const { data: { artifacts } } = await github.rest.actions.listWorkflowRunArtifacts({
      ...context.repo, run_id: latest.id, name: 'site',
    })
    if (artifacts.some(a => !a.expired && a.name === 'site')) return latest.id
  }
  throw new Error('The latest app push has no passing site build. Rebuild main first.')
}

module.exports = { pick }
