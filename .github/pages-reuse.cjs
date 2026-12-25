// Called by app.yml on a push to main: finds the branch run that already passed every check on this exact commit, so
// main can publish that run's build without testing it a second time. It fails closed: whenever anything is missing,
// different or unclear there's no run to name, and main runs everything itself.
const LAST = 'all checks' // app.yml's last job: it passes only when every other job ran and passed

async function find({ github, context, core }) {
  const { owner, repo } = context.repo
  const no = (why) => core.notice('Testing this commit here: ' + why)
  const sha = context.sha
  if (context.eventName !== 'push' || context.ref !== 'refs/heads/main' || !sha) return no('not a push to main.')
  // Only runs started by hand on a branch. A pull request's run tests a merge with main, which is another commit.
  const { data } = await github.rest.actions.listWorkflowRuns({
    owner, repo, workflow_id: 'app.yml', head_sha: sha, event: 'workflow_dispatch', status: 'success', per_page: 20,
  })
  const passed = data.workflow_runs.filter(r =>
    r.head_sha === sha && r.event === 'workflow_dispatch' && r.status === 'completed' && r.conclusion === 'success' &&
    r.path === '.github/workflows/app.yml' && r.head_repository?.full_name === owner + '/' + repo)
  for (const run of passed) {
    const { data: { jobs } } = await github.rest.actions.listJobsForWorkflowRun({
      owner, repo, run_id: run.id, filter: 'latest', per_page: 100,
    })
    if (!jobs.some(j => j.name === LAST && j.head_sha === sha && j.conclusion === 'success')) continue
    const { data: { artifacts } } = await github.rest.actions.listWorkflowRunArtifacts({
      owner, repo, run_id: run.id, name: 'site',
    })
    const site = artifacts.filter(a => a.name === 'site' && !a.expired && a.workflow_run?.head_sha === sha)
    if (site.length !== 1) continue
    core.notice('This commit already passed every check: ' + run.html_url)
    return run.id
  }
  return no('no finished green run of it with a build.')
}

module.exports = { find, LAST }
