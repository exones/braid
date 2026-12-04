---
id: '0116'
title: "PM context reset as a BRAID.md setting"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Make the PM's context-reset rhythm an explicit project setting, `pm.context-reset` in `BRAID.md` (hours, default 24h), and use the right words across the skills: the event is a **context reset**; the **hand-off** is the file and the method that does it ("it's not hand-off, it's context reset. Hand-off is how we do it, not what we do", the user, 2026-12-03).

Cause: #444 (Fresh coordinator sessions at every strand border, 0106) gave the PM a hand-off and fresh session once a day and coordinators one at every strand border plus daily, with the day hard-coded. In another project the PM thread used about a quarter of that project's tokens, with a median context of 377k; it wants a reset about every 12 hours, which today has no setting.

Expected size: about 40 to 80 lines in 8 to 10 files.

## Start here

- `.agents/skills/braid/references/handoff.md`: #444's reference; the table of when, who and where, and the PM's self-restart.
- `.agents/skills/braid-pm/SKILL.md`: step 5 "Hand-offs" and the `braid usage --since 12h` line under "The digest".
- `.agents/skills/braid/SKILL.md`: "After the merge" step 7 and the PM section's hand-off line.
- `.agents/skills/braid/assets/braid-md.md`: the BRAID.md template and its key notes.
- `docs/getting-started.md` (the list of optional BRAID.md keys, around `evidence-from`) and `docs/braids-format.md` (where hand-offs are described).
- `docs/decisions.md`: the Numbering paragraph at the top, and D0106.1; `docs/decisions-history.md` for the decision log and former wording.
- `src/braids/readiness.ts`, `src/braids/evidence.ts`, `src/braids/check.ts`: how braid reads BRAID.md's front matter today (by key, by regex; no whole-schema validation found by the coordinator, to be confirmed).

## Change

- `.agents/skills/braid/assets/braid-md.md`: an optional `pm:` section with `context-reset: <hours, e.g. 12h; 24h if absent>`, and its note line; same section style as `ci:` in #453.
- `docs/getting-started.md` (the BRAID.md keys list, with the example if it fits) and any other doc that lists BRAID.md keys: document `pm.context-reset`.
- `.agents/skills/braid-pm/SKILL.md`: the PM resets its context every `pm.context-reset` hours (default 24h), at the first quiet moment, by writing its hand-off and restarting itself as the hand-off reference says; tie the `braid usage` line to the same rhythm instead of a fixed 12h if that reads naturally.
- `.agents/skills/braid/SKILL.md`: the coordinator resets its context at every strand border, or at a wave border when strands run in parallel (0011, planned), plus daily.
- `.agents/skills/braid/references/handoff.md` (keep the file name): reword so "context reset" is the event and "hand-off" the file and method; the PM row uses `pm.context-reset`; the coordinator rows add the wave border.
- `.agents/skills/braid/references/resuming.md`, `docs/braids-format.md`: the same wording where they name the event.
- `docs/decisions.md`: a new row `D0116.1` for the setting, and D0106.1 reworded in place for the wording and the PM rhythm, with its former text under the history's "Former wording" and a dated line in the decision log, per the Numbering paragraph.
- `BRAID.md` (braid's own): leave `pm:` unset (the default 24h) unless the worker finds a clear reason; say which in report.md.
- Code, only if needed: if any braid command rejects an unknown top-level `pm:` section (for example `braid check`, readiness, the board's inputs), make it accept the section, with a test. Expose the value to the PM only if an existing read (a `braid config` or `braid status` line) makes it trivial; otherwise the PM reads `BRAID.md` directly, and the skill says so.

## Already decided

- The key is `pm.context-reset`, a section with one key, value in hours with an `h` suffix (`12h`, `24h`); absent means 24h. The PM decides the moment (the first quiet moment after the time has passed); the setting gives only the rhythm.
- Coordinators keep their own rhythm (strand or wave border, plus daily); the setting is for the PM only.
- Wording: "context reset" for the event, "hand-off" for the file and the method. File and folder names (`handoff.md`, `handoffs/`) stay.
- Related to 0114 (Docs-only CI recipe for projects using braid, #453, on `braid/0114-docs-only-ci-recipe-for-projects-using`): it turns `ci:` into a section in the same template, BRAID.md and decisions files. Whichever merges second merges `main` and keeps both; the `pm:` section follows the `ci:` section's style.
- The F10 worker self-check PR also touches the skills nearby; if it merges first, merge `main` and keep both.

## Out of scope

- Parallel strands themselves (0011); only the wave-border wording.
- Changing how the hand-off is written or the fresh session started (#444's method stays).
- A per-coordinator setting.

## Completion

- [x] `BRAID.md` accepts an optional `pm:` section with `context-reset` and braid's commands don't reject it
  Proof: a test (or, if no code reads it, the log's measured check) that `braid check` and the readiness check pass on a BRAID.md with `pm:\n  context-reset: 12h`; with a code change, the new test fails before it and passes after.
- [x] The setting is documented in the BRAID.md template and in docs/getting-started.md's key list
  Proof: the diff of both files; `braid check` and the docs link check pass.
- [x] braid-pm resets its context every `pm.context-reset` hours (default 24h); the coordinator at every strand or wave border plus daily; the hand-off reference, resuming, braids-format and D0106.1 use "context reset" for the event and "hand-off" for the file and method
  Proof: `rg -n -i "hand-off|context reset" .agents/skills docs` output in the log, showing no place where "hand-off" names the event.
- [x] Decision D0116.1 added and D0106.1 reworded per the Numbering paragraph (former wording and a dated log line in the history)
  Proof: the diff of docs/decisions.md and docs/decisions-history.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: fast lane: the worker runs `braid check`, `pwsh -NoProfile -File scripts/Test-PlanDocs.ps1` and only the targeted tests for what it changed, with their output in report.md's Verified section; CI's `verify` checks run the full gate on the PR.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections; braid's own BRAID.md left unset or set, and why
  Proof: report.md in the PR.

## Plan

Edit the BRAID.md template and getting-started key list, the PM, braid and handoff skill texts, resuming and braids-format, D0106.1 and a new D0116.1 with the history. Add a readiness test for a `pm:` section; braid check, readiness and board code read BRAID.md by key, so no code change is expected. Leave braid's own BRAID.md unset.
