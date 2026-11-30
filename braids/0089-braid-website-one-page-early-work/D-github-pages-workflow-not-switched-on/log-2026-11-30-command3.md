## 2026-11-30 08:42Z

Decided: moved the YAML reader from Release-Workflow.Tests.ps1 into test/pester/WorkflowYaml.ps1 (a pure move) so the Pages suite reuses it instead of copying 100 lines. Release suite still passes (27/27).

## 2026-11-30 08:42Z

Decided: the job uses the github-pages environment (as GitHub's Pages starter does; deploy-pages reports to it). That is workflow text, not a setting: GitHub creates the environment when Pages is switched on with Source GitHub Actions. Pins: upload-pages-artifact v5.0.0 fc324d35, deploy-pages v5.0.1 368f8252, checked against their latest releases 2026-11-30. upload-pages-artifact leaves out dotfiles, so site/.nojekyll is not uploaded; an Actions deploy runs no Jekyll, so it isn't needed.

## 2026-11-30 09:27Z

Review round 1 (blocking): the suite now accepts exactly workflow_dispatch alone or with the documented push (main, site/**, flow or block lists); the YAML reader reads one-line flow lists. Added: one job, no job-level uses, no run: step at all in the deploy job (simpler than detecting writes into site/), steps exactly checkout/upload/deploy, upload with only path: site, concurrency group without cancel. 28 cases pass.

## 2026-11-30 09:27Z

Correction: choosing Source: GitHub Actions does not create the github-pages environment. GitHub's docs: a run that references a missing environment creates it, with no protection rules; GitHub recommends limiting it to the default branch.

## 2026-11-30 09:27Z

Decided (PM, giant-bucket-ufck, security): the workflow's pages: write and id-token: write are allowed, on condition that the user's publish steps limit the github-pages environment to main before the workflow is ever run. The environment can be created by hand, so the order is: create github-pages limited to main, then Pages Source: GitHub Actions, then the first run. report.md, docs/development.md and the pages.yml header use that order.
