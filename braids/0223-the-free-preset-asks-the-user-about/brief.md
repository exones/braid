---
id: '0223'
title: "The free preset asks the user about security"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Under the shipped preset `free`, a security change always goes to the user before its merge into `main`. Everything else `free` decides stays as it is.

Expected size: about 40 lines in 4 files.

## Cause

The user decided on 2026-12-31 that every security change goes to them before its merge, in every programme, under every preset. The shipped text of `free` (`src/braids/presets.ts`) still says of `security`: decide yourself "always, and log it", ask "never". A project with no rule of its own would follow that.

## Change

- In `free`, the `security` row reads "never" under "Decide yourself when" and "always, before the merge into main" under "Ask me when". The other seven rows, `merge: all` and `continue: yes` stay. The heading says it: everything but security.
- A line under the table says what `security` covers for the user, briefly: secrets and tokens, user rights, what a bot may merge, credentials in logs or on command lines. It adds to the stop cases' own meaning and narrows nothing.
- `braid check`'s warning about `free` then names `data` and `outward` only.
- The docs that describe `free` say the same.

## Already decided

- By the user (2026-12-31): option A, "Change free: security always comes to you, the rest stays as it is".
- `data` and `outward` stay the agents' under `free`; nobody asked to change them.
- `careful` and `steady` already ask; they don't change. No skill, `AGENTS.md`, `CLAUDE.md` or `BRAID.md` changes.
- A project's own preset file keeps its text: only the shipped one changes. A programme running on the shipped `free` gets the new row with the next install.

## Plan

1. In `test/autonomy.test.ts`: change the warning's expectation to `data, outward` and add a test that reads the parsed `free` row by row; run that file on today's preset and see both fail for `security` only.
2. `src/braids/presets.ts`: the `security` row, the heading and a line under the table.
3. The docs and the board's one-line summary of `free` (`src/board/autonomy.ts`, `src/board/demo.ts`), which would otherwise say it merges everything; then `docs/decisions.md`.

## Completion

- [x] `free` sends security to the user and nothing else changes in it.
  Proof: a test that reads the parsed preset row by row and fails on today's code for `security` only.
- [x] `braid check` no longer lists `security` among what `free` delegates.
  Proof: the test of the warning in `test/autonomy.test.ts`.
- [x] The docs describe the behaviour this braid built.
  Proof: `docs/autonomy.md` (the section on `free`) and every other public or internal doc that says what `free` decides; `docs/decisions.md` has the decision with its why.
