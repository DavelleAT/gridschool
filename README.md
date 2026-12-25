# Gridschool

A sudoku-technique trainer. You learn each technique in short lessons, practise it, then use it in full puzzles. No account: progress is saved on the device, and it works offline.

Live: https://davelleat.github.io/gridschool/

It's a React + TypeScript app built with Vite, in `app/`.

## Run it

Use Node 22 (22.12 or later in that series). With nvm, run `nvm install` at the repository root to use `.nvmrc`.

```sh
cd app
npm ci
npm run dev        # http://localhost:5173/gridschool/
```

## Test and build

From `app/`:

```sh
npm run typecheck
npm run lint       # ESLint + Prettier check (npm run format fixes formatting)
npm test           # unit tests (Vitest), including the parity tests against legacy/
npm run build      # to app/dist
npm run e2e        # builds, then the Playwright screen tests (npx playwright install first)
npm run check      # all of the above
```

## Deploy

GitHub Actions publishes to GitHub Pages:

- `app.yml` runs the checks above on pushes and pull requests to `main` affecting the app, test inputs or app workflow. On a push to `main` that passes, it keeps the build.
  - To go live without testing twice, start `app.yml` on the branch (`gh workflow run app.yml --ref <branch>`), then push that same commit to `main`. Main finds the green run and keeps its build. For any other commit, including a merge commit, or if anything about that run is missing, main runs every check itself.
- `deploy.yml` publishes that build at `/gridschool/` if its commit still heads `main`. Rerunning an older push skips publication.

Rollback to the old app (tag `legacy-v55`):

```sh
gh workflow run deploy.yml -f site=legacy
```

To return to the new app, run `gh workflow run deploy.yml -f site=new`. This requires the latest `app` push on main to have passed and its `site` artifact to be unexpired. If the artifact expired, rerun that push. A passing push to main that runs `app.yml` also ends the rollback.

## legacy/

The old app (plain HTML, CSS and JS), its tests and its puzzle-data tools. Players don't get it. It stays because the parity tests in `app/` check the new engine and save code against it. A rollback builds from tag `legacy-v55`, not from this folder. See `legacy/README.md`.
