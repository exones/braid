---
id: '0193/B'
title: "braid merges the way the repository allows"
status: Planned
labels: ["kind:story", "tier:M", "ask:outward"]
dependencies: []
order: 20
---

## Goal

`braid accept --merge` and the merge of a planning PR work in a repository that allows only squash or rebase merges, and braid reads the result right afterwards: Done, clean and the braid branch's CI.

Expected size: about 350 lines in 6 files, half of them tests.

## Start here

- `src/commands/done.ts`: both merges pass a fixed `--merge` with `--match-head-commit` (the strand's, and the story's or final PR's). A story's acceptance is recorded before its merge.
- `src/commands/wait.ts`, the `second` parent: braid branches get no push CI, so `braid ci` takes the answer from a merge commit's second parent. A squash commit has none, so it would end in "no run appeared".
- `src/commands/clean.ts`, `mergedTip`: already knows a squash merge by the merged PR's head. `src/braids/remove-worktree.ts`, `worktreeUnsafe`.
- `docs/braids-format.md`, "Branches": after a squash merge a leftover branch still overlays the checked-out files until it is deleted.

## Change

- First, prove it: on a real squash-only repository, `gh pr merge --merge` is refused, with what message. This is inferred so far; no source with the exact message was found.
- One function that says how to merge into a base branch: the repository's settings (`mergeCommitAllowed`, `squashMergeAllowed`, `rebaseMergeAllowed`) narrowed by the branch's rules (`gh api repos/{owner}/{repo}/rules/branches/<base>`: `allowed_merge_methods` and `required_linear_history`). Merge commit if allowed, else squash, else rebase. Both merges in `done.ts` use it, always with `--match-head-commit`.
- It is read before anything is recorded. When nothing is allowed, the accept is refused and nothing changes. When the settings can't be read, it merges as today and GitHub's own refusal is shown. When only the rules can't be read, the settings decide.
- The output names the way: `merged PR #12 (squash) at <head>`.
- `braid accept <number> --plan --head <sha>`: merges the open PR from a `plan/` branch into the braid branch, the same way. It refuses unless the head matches, the `ci` checks are green, the PR has no conflict and it changes only `braids/`. It records no acceptance and runs no merge gate.
- `src/commands/wait.ts`: when the commit has no run and no second parent, the head of the PR it came from answers (`gh api repos/{owner}/{repo}/commits/<sha>/pulls`).
- Check, and fix only what gives a wrong status, lane or removal: Done and the `done` event's merge commit, `braid clean` for a strand, a story, a braid branch and a planning branch, `braid start` and `braid launch` of the next strand, the overlay of a leftover branch.
- Shared: `ciCommit`, `view` and `ready` in `src/commands/done.ts`, used by `braid ci`, `braid pr wait` and `braid handover`.

## Already decided

- Limits on this computer until the user lifts them (the PM, 2026-12-24): no local tests, builds, type checks or gates, stop no process, no script that lists or watches processes, no bursts of commands. CI proves: open a draft PR early and batch fixes, since a CI run takes 35 to 40 minutes.
- Anything that acts on real repository settings or leaves this computer goes to the PM first, through the coordinator (the PM, 2026-12-24). The PM allowed this on 2026-12-24 (warm-pickle-lwoq), and nothing beyond it: one private repository `braid-squash-proof` with invented content, no secrets, no collaborators and commits with a noreply address; only squash merges allowed, set once and read back; no branch rules, whose cases are tested with a fake `gh`; no CI workflow in it, or one trivial one if the check for green checks needs it.
- One exception to the limits below, from the same answer: a single `npm run build` of this strand's branch, just before the real run. So the code is final and green on CI before that build. The run uses a scratch home folder, no real T3 and no board; the installed `braid` can be the known bad case only if it is still built from a `main` without this strand.
- Starts after 0190/E (braid accept says what happened and what to do next) is in `main`; it builds on 0190/E's messages for a failed merge.
- No check is loosened. No option and no setting for the merge method.
- The real run needs a throwaway private repository on the user's GitHub account, squash-only, with invented content. The user allowed exactly one on 2026-12-23 (thirsty-ladder-0sbb); the worker creates it, after the PM's word. braid's own repository settings are never changed. The sign-in can't delete repositories, so the user deletes it afterwards.
- `braid accept --plan` doesn't check that the user approved the plan: as today, that is the coordinator's rule.

## Out of scope

- Skills (0193/D). Merge queues. A commit message for the squash: GitHub's default for the repository stays.

## Completion

- [ ] It is known whether `gh pr merge --merge` fails in a squash-only repository
  Proof: the command and its output from the throwaway repository in the log.
- [ ] braid merges a planning PR, a strand, a final PR and a story in a squash-only repository, each at the pinned head
  Proof: the throwaway repository's PRs, merged by the built CLI, with each output and each PR's `headRefOid` equal to the accepted head. Setup checked first in a readiness table: settings read back as squash-only, CLI built from this branch, scratch home folder and no real T3. Known bad case: the CLI from `main` is refused on the same repository.
- [ ] Afterwards the items read Done, `braid ci` answers for the braid branch, and `braid clean --yes` removes the merged branches and worktrees
  Proof: those commands' output in the same run, and a test for each with a squash commit in a scratch repository.
- [ ] Where merge commits are allowed, the merge is the same as today
  Proof: the existing accept tests pass unchanged except for the added read; a test with all three allowed expects `--merge`.
- [ ] Squash-only by settings, squash-only by a branch rule, linear history, rebase-only, nothing allowed and unreadable settings each do what Change says
  Proof: one test per case with a fake `gh`; "nothing allowed" also shows that no `accepted` event was written.
- [ ] `braid accept --plan` refuses a moved head, red or pending checks, and a PR that changes a file outside `braids/`
  Proof: one test per refusal.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, on CI
  Proof: both `verify` runs on the PR's code commit, linked in report.md, with their type check and test counts; the gate isn't run on this computer while the limit below holds.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
