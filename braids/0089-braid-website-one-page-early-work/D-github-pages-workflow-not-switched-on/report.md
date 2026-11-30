# 0089/D report

## What changed

- `.github/workflows/pages.yml` (new): publishes `site/` to GitHub Pages. It runs only on `workflow_dispatch`, with the workflow-level permissions `contents: read`, `pages: write` and `id-token: write` and none at job level. One deploy runs at a time (`concurrency: pages`, a newer run waits). Its one job checks out the repository, uploads `site` with `actions/upload-pages-artifact` and deploys it with `actions/deploy-pages` to the `github-pages` environment. Every action is pinned to a full commit SHA with its version in a comment: checkout v7.0.1 as in `ci.yml`, upload-pages-artifact v5.0.0 and deploy-pages v5.0.1 (their latest releases on 2026-11-30). The header comment says the workflow is not switched on, how to switch it on, and the `push` trigger (branch `main`, paths `site/**`) to add once a manual deploy works.
- `test/pester/Pages-Workflow.Tests.ps1` (new): reads the workflow and reports a finding when the trigger is anything but `workflow_dispatch`, when the permissions differ from those three (or a job sets its own), when the upload path is anything but `site` or a second artifact upload appears, when there is no deploy step, and when an action isn't pinned to a 40-character SHA. The live workflow passes; 11 edited copies each fail on their property; a missing workflow or one without jobs throws.
- `test/pester/WorkflowYaml.ps1` (new): the small YAML reader moved unchanged out of `Release-Workflow.Tests.ps1`, which now dot-sources it like the new suite.

## Why

The site from 0089/C needs a way to go live that the user switches on. A manual trigger only means a merge into `main` starts no run, so nothing fails while Pages is still off; the test keeps the workflow from growing permissions, uploading more than `site/` or taking an unpinned action.

## Validation

- `scripts/Test-Pester.ps1 -Path test/pester/Pages-Workflow.Tests.ps1`: 14 passed.
- `scripts/Test-Pester.ps1 -Path test/pester/Release-Workflow.Tests.ps1`: 27 passed after the reader moved.
- `npm run verify` (the gate): passed (docs gate, site check, typecheck, build, `node --test` 993 tests, 992 passed, 0 failed), about 36 minutes on this machine. The new Pester suite runs in CI's `verify:full`.
- The workflow was not run, and no repository setting was touched.

## Docs

- `docs/development.md`: the new Pester suite and the shared reader under `verify:full`, and a paragraph on `pages.yml` under Continuous integration (manual only, what switches it on, the later `push` trigger).
- No other doc in BRAID.md `docs` describes the workflows or the site's hosting.

## Open

- Dotfiles: `upload-pages-artifact` leaves them out, so `site/.nojekyll` is not uploaded. A deploy from GitHub Actions runs no Jekyll, so the site doesn't need it.
- The first manual run is unobserved: the workflow can only be proven on GitHub after the user's steps below.

## The user's steps to publish

1. Merge this into the braid branch and the braid into `main` as usual (this publishes nothing).
2. Settings, Pages, Build and deployment, Source: **GitHub Actions**. That also creates the `github-pages` environment the job deploys to.
3. Actions, **Pages**, Run workflow, on `main`.
4. Open `https://exones.github.io/braid/` and check the page.
5. Optional, once that works: add the `push` trigger shown at the top of `.github/workflows/pages.yml`.

For later items: none.
Needs the user: none.
