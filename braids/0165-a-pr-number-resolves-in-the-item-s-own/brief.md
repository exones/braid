---
id: '0165'
title: "A PR number resolves in the item's own repository"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

`braid launch --role reviewer --pr <n>` picks a same-numbered PR in the wrong repository (leftover 2026-12-14-4tc2, reported by another project's PM): an item whose PR lives in a second repository (a data repository, PR #16) got a reviewer task pointing at the main repository's PR #16. The sprinter fixed the task by hand. A bare PR number is assumed to belong to the current repository.

## Start here

- `src/commands/launch.ts` (`--pr` for `--role review`), and every place braid turns a bare PR number into a URL or a `gh` call: `braid facts`, `braid accept`, `braid pr wait`, the board. Find them with `rg -n "pr view|pulls/|/pull/" src`.

## Already decided

- `--pr` (and the other commands taking a PR) also accepts a PR URL (`https://github.com/<owner>/<repo>/pull/<n>`), used as given: the task, `gh` calls and links name that repository.
- A bare number is checked: its PR's head branch must be the item's branch (the braid's or strand's branch, as `braid launch` already knows it). If it isn't, refuse, changing nothing: `PR #<n> in <owner>/<repo> is not <id>'s (head <branch>); pass the PR's URL`.
- Tier S fast lane: one PR into main, the user merges. If the places that resolve a bare number are many more than the four named, say "not small after all" with the list.

## Completion

- [ ] A review launch with a PR URL in another repository writes a task naming that repository's PR
  Proof: a test with a stubbed `gh`.
- [ ] A bare number whose PR's head isn't the item's branch is refused with the message above, in launch, facts, accept and pr wait
  Proof: tests per command.
- [ ] Help text and docs/cli.md describe the URL form
  Proof: the diff.
- [ ] The worker gate from BRAID.md passes
  Proof: its summary line in report.md.
- [ ] report.md written with `## Verified` and `## Assumed or not checked`
  Proof: report.md in the PR.
