---
id: '0214'
title: "A review can be launched for a braid's extra pull request"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

A coordinator can launch the recorded reviewer for a pull request that belongs to a braid but isn't on its own branch, such as an early part or a follow-up. Today it is refused, so the review is started by hand, off the record and perhaps with the wrong model.

Expected size: about 100 lines in 6 files (inferred, not counted).

## Start here

Line numbers are from `main` at ef578c0d8. Check them against today's `main` first.

- `src/commands/pr-ref.ts:65-84`, `wrongItem` and `requireItemPr`: a URL of this repository is checked like a bare number, yet the refusal says "pass the PR's URL".
- Its callers: `src/commands/launch.ts:240-247`, `src/commands/facts.ts:96`, `src/commands/pr-wait.ts:170`.
- `git show 6bd022140`: why a URL of this repository is checked; read it before changing the rule.
- `src/commands/limits.ts:99-111`: `--role review` is refused; `launch` says `review`, `BRAID.md` says `reviewer`.
- `docs/cli.md:114`: "A PR number or a PR URL".

## Plan

1. `pr-ref.ts`: `requireItemPr` refuses a head that is another item's own branch (`keyOfBranch`) in both forms; a bare number on any other wrong branch is refused with the full URL in the hint; a URL of this repository on such a branch is accepted and returns one line naming the branch.
2. `launch` (stderr), `facts` (a line of output) and `pr wait` (end of stdout) print that line.
3. `launch --role` takes `reviewer`; `limits --role` takes `review`.
4. Tests (failing first), `docs/cli.md`, help text, decisions D0214.1.

## Change

- `src/commands/pr-ref.ts`: a PR's full URL in this repository is accepted for the named item, also when its branch isn't the item's own, and the command prints one line that names the branch. A bare number is refused as today.
- A PR on another braid's or another strand's own branch stays refused in both forms, and the message doesn't advise the URL there.
- The refusal of a bare number advises the full URL only where that works.
- `braid limits --role` and `braid launch --role` both take `review` and `reviewer`.
- Shared: `wrongItem`, used by `braid launch`, `braid facts` and `braid pr wait`.

## Already decided

- The user chose this fix on 2026-12-28 (bumpy-lemon-dc9f).
- Reported three times: leftovers 2026-12-24-8tt4 (a follow-up of a Done braid), 2026-12-25-jyz5 (a branch `early/<number>-…`), 2026-12-27-n860 (another branch, and the role's two names).
- The full URL is the user's or coordinator's explicit word for that PR; the check against another item's branch stays, because it catches a real mix-up.

## Out of scope

- `braid handover` for an early PR (leftover 2026-12-23-qs7u).
- What `braid accept` accepts as an item's PR.

## Completion

- [ ] `braid launch <id> --role review --pr <url>` works for a PR of this repository on a branch such as `early/<number>-…` or `docs/<number>-…`, also for a Done braid, and the review is on the braid's record.
  Proof: tests that fail before the change.
- [ ] A bare number with such a branch, and either form with another item's own branch, is refused; every hint in the message works when followed.
  Proof: a test per case.
- [ ] `braid facts` and `braid pr wait` follow the same rule.
  Proof: a test for each.
- [ ] The review of an extra PR never counts as the review of the item's own PR.
  Proof: a test, or the place in the code that ensures it, named in the report.
- [ ] Both commands take both role names.
  Proof: a test for each command.
- [ ] `docs/cli.md` says the new rule.
  Proof: the passage is named in the report.
