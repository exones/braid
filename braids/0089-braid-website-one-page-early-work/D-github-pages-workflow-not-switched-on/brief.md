---
id: '0089/D'
title: "GitHub Pages workflow, not switched on"
status: To Do
labels: ["kind:task", "tier:L", "ask:outward"]
dependencies: ['0089/C']
order: 40
---

## Goal

A GitHub Actions workflow that publishes `site/` to GitHub Pages, ready for the day the user turns Pages on (Settings, Pages, Source: GitHub Actions). Until then it deploys nothing and changes no setting.

Expected size: about 80 lines in 2 files.

## Start here

- `.github/workflows/ci.yml` and `.github/workflows/release.yml`: the project's workflow style (permissions, how actions are pinned).
- `site/` from 0089/C.
- `test/pester/`: the release workflow's existing Pester checks, as a pattern for reading a workflow in a test.

## Change

- `.github/workflows/pages.yml`: runs only on `workflow_dispatch` for now; uploads `site/` as the Pages artifact (`actions/upload-pages-artifact`) and deploys it (`actions/deploy-pages`) with the least permissions (`pages: write`, `id-token: write`, `contents: read`), one deploy at a time, actions pinned as the other workflows pin them. A comment at the top says how to add the `push` trigger (branch `main`, paths `site/**`) once the first manual deploy works.
- A Pester suite under `test/pester/` that reads the workflow and checks its trigger, permissions, artifact path and pinning.
- In the PR and report.md, the user's steps: turn Pages on with Source GitHub Actions, run the workflow once, check `https://exones.github.io/braid/`.

## Already decided

- Everything in the braid's "Already decided". Turning Pages on, running the workflow and any later `push` trigger are the user's acts: merging this workflow publishes nothing.
- Manual trigger only, so a merge into `main` never fails a run on a repository where Pages is still off.

## Failure modes

- Pages off: a manual run fails at the deploy step with GitHub's message; nothing else breaks, and CI is untouched.
- A run that uploads more than `site/`: the artifact path is `site` exactly; the test checks it.
- Extra permissions or an unpinned action: the test checks both.

## Out of scope

- Repository settings, environments, a custom domain, running the workflow; `ci.yml` and `release.yml`.

## Plan

- `.github/workflows/pages.yml`: `workflow_dispatch` only; workflow-level `contents: read`, `pages: write`, `id-token: write`; `concurrency` group `pages` without cancelling a run in progress; one job on `ubuntu-latest` with the `github-pages` environment: checkout (pinned as `ci.yml`), `actions/upload-pages-artifact` with `path: site`, `actions/deploy-pages`, both pinned to their latest release commits. A header comment says what it does, how the user switches it on, and the `push` trigger to add later.
- Move the YAML reader out of `Release-Workflow.Tests.ps1` into `test/pester/WorkflowYaml.ps1` and dot-source it from both suites.
- `test/pester/Pages-Workflow.Tests.ps1`: findings for the trigger, permissions, artifact path, deploy step and pins; the live file passes, an edited copy per property fails.
- `docs/development.md`: the new suite and the workflow.

## Completion

- [x] `.github/workflows/pages.yml` uploads `site/` only and deploys it, on `workflow_dispatch` only, with `pages: write`, `id-token: write` and `contents: read` and nothing more
- [x] A Pester suite reads the workflow and checks its trigger, its permissions, its artifact path and that its actions are pinned
- [x] report.md lists the user's steps to publish
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open
