## 2026-11-30 08:42Z

Decided: moved the YAML reader from Release-Workflow.Tests.ps1 into test/pester/WorkflowYaml.ps1 (a pure move) so the Pages suite reuses it instead of copying 100 lines. Release suite still passes (27/27).

## 2026-11-30 08:42Z

Decided: the job uses the github-pages environment (as GitHub's Pages starter does; deploy-pages reports to it). That is workflow text, not a setting: GitHub creates the environment when Pages is switched on with Source GitHub Actions. Pins: upload-pages-artifact v5.0.0 fc324d35, deploy-pages v5.0.1 368f8252, checked against their latest releases 2026-11-30. upload-pages-artifact leaves out dotfiles, so site/.nojekyll is not uploaded; an Actions deploy runs no Jekyll, so it isn't needed.
