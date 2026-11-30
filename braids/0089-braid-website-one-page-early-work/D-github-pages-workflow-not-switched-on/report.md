# 0089/D report

## What changed

- `.github/workflows/pages.yml` (new): publishes `site/` to GitHub Pages. It runs only on `workflow_dispatch`, with the workflow-level permissions `contents: read`, `pages: write` and `id-token: write` and none at job level. One deploy runs at a time (`concurrency: pages`, a newer run waits). Its one job checks out the repository, uploads `site` with `actions/upload-pages-artifact` and deploys it with `actions/deploy-pages` to the `github-pages` environment. Every action is pinned to a full commit SHA with its version in a comment: checkout v7.0.1 as in `ci.yml`, upload-pages-artifact v5.0.0 and deploy-pages v5.0.1 (their latest releases on 2026-11-30). The header comment says the workflow is not switched on, how to switch it on, and the `push` trigger (branch `main`, paths `site/**`) to add once a manual deploy works.
- `test/pester/Pages-Workflow.Tests.ps1` (new) reads the workflow and fails when:
  - the trigger is anything but `workflow_dispatch` alone, or `workflow_dispatch` plus exactly the documented `push` (branches `[main]`, paths `['site/**']`, in flow or block lists);
  - the permissions differ from those three, or a job sets its own;
  - the `concurrency` group is missing or a new run cancels the one in progress;
  - there is more than one job, a job calls a reusable workflow (job-level `uses:`), or any step has `run:`. Any `run:` step in the deploy job fails, not only one that writes into `site/`, because the job needs none and that is simpler to hold;
  - the steps are anything but checkout, upload-pages-artifact, deploy-pages in that order (no third-party publisher, no second upload);
  - the upload takes anything but `path: site` (so no `include-hidden-files`);
  - an action isn't pinned to a 40-character SHA.

  The live workflow passes, the header's `push` snippet pasted in as written passes, the same trigger in block style passes, and 25 edited copies each fail on their property. A missing workflow or one without jobs throws.
- `test/pester/WorkflowYaml.ps1` (new): the small YAML reader, moved out of `Release-Workflow.Tests.ps1` (which now dot-sources it), and extended to read one-line flow lists of scalars such as `[main]`, so the documented `push` trigger can be read.

## Why

The site from 0089/C needs a way to go live that the user switches on. A manual trigger only means a merge into `main` starts no run, so nothing fails while Pages is still off. The suite keeps the workflow from growing permissions, uploading more than `site/`, publishing another way or taking an unpinned action, and it keeps passing when the user adds the documented `push` trigger.

## Validation

- `scripts/Test-Pester.ps1 -Path test/pester/Pages-Workflow.Tests.ps1`: 28 passed.
- `scripts/Test-Pester.ps1 -Path test/pester/Release-Workflow.Tests.ps1`: 27 passed with the shared reader (flow mappings such as `{ release: {} }` still throw).
- `npm run verify` (the gate): passed after the review fixes (docs gate, site check, typecheck, build, `node --test` 993 tests, 992 passed, 0 failed), about 25 minutes on this machine with temp folders on C:. The Pester suites run in CI's `verify:full`.
- The workflow was not run, and no repository setting was touched.

## Docs

- `docs/development.md`: the new Pester suite and the shared reader under `verify:full`; `pages.yml` added to the list of changes after which to run `npm run verify:full` locally (the quick gate doesn't run this suite); a paragraph on `pages.yml` under Continuous integration (manual only, what switches it on, limiting `github-pages` to `main`, the later `push` trigger).
- No other doc in BRAID.md `docs` describes the workflows or the site's hosting.

## Open

- Dotfiles: `upload-pages-artifact` leaves them out by default, so `site/.nojekyll` is not uploaded. An Actions workflow runs Jekyll only if it has a build step for it, and this one has none; GitHub's docs don't say in so many words that `.nojekyll` is unneeded then.
- The `github-pages` environment: GitHub's docs say a workflow run that references a missing environment creates it, with no protection rules ("Running a workflow that references an environment that does not exist will create an environment with the referenced name … the newly created environment will not have any protection rules"). Choosing Source: GitHub Actions does not create it. So any manual run, even while Pages is off, would create it unprotected, and until it is limited to `main` anyone with write access could deploy another branch by starting the workflow on it. GitHub recommends "a deployment protection rule so that only the default branch can deploy to this environment"; that is the user's step 2 below. Sources: [configuring a publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), [managing environments](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-deployments/managing-environments-for-deployment), read 2026-11-30.
- The first manual run is unobserved: the workflow can only be proven on GitHub after the user's steps below.

## The user's steps to publish

1. Merge this into the braid branch and the braid into `main` as usual (this publishes nothing).
2. Before the workflow is ever run: Settings, Environments, **New environment** named `github-pages`. Under Deployment branches choose **Selected branches and tags**, add the branch rule `main`, and save. Only `main` can then deploy the site.
3. Settings, Pages, Build and deployment, Source: **GitHub Actions**.
4. Only now: Actions, **Pages**, Run workflow, on `main`.
5. Open `https://exones.github.io/braid/` and check the page.
6. Optional, once that works: add the `push` trigger shown at the top of `.github/workflows/pages.yml`. The Pester suite accepts exactly that trigger.

For later items: none.
Needs the user: none. The workflow's permissions (`pages: write`, `id-token: write`) were allowed by the PM (request giant-bucket-ufck, security) on the condition that the publish steps limit `github-pages` to `main` before the workflow is ever run; steps 2 to 4 above, the `pages.yml` header and `docs/development.md` keep that order.
