# Report: Fresh coordinator sessions at every strand border

Skill and docs change, no CLI change.

## What changed

- New `.agents/skills/braid/references/handoff.md`: when a hand-off is written (strand border, daily; the PM's daily note), the fresh-session message, and the fields, written once so a later trigger (the size valve) can point at it.
- braid skill: "After the merge" step 7 writes the hand-off before the next worker launches; "Launch a subagent" step 4 and "Fixes" say a new strand or new work gets a fresh worker and only fix rounds on the same PR go to the same one. `references/resuming.md` reads the named hand-off in `handoffs/` first.
- braid-pm skill: new step "Hand-offs" (fresh-session message with `freshContext: true` to coordinators; daily self-restart, to be tried live); the plan template has a `## Resuming` note.
- Docs: `docs/braids-format.md` lists the `handoffs/` folder; `docs/decisions.md` has D0106.1 with the measured cause and `docs/decisions-history.md` its dated log line. README, getting-started, cli, board, autonomy, development, roadmap and npm-distribution: unchanged (none describe coordinator sessions).

## Review round 1

- Added the decision-log line and `Updated:` date.
- `handoff.md` now has the PM's own restart message, naming `pm/<slug>`; braid-pm "Resuming" takes the branch from the message and skips the "moved to thread" notice on a same-thread restart.
- The coordinator opens a request (`braid ask <n> … --kind action --to pm`, to the user without a PM) before ending its turn; the fresh session withdraws it.
- Non-blocking: "same item" wording, `braid status`/`braid next` check, no hand-off after the last strand, one definition of "a day", the "Launched by a PM" bullet, "untested" said once, Launch step 4 split.

## Review round 2

- D0106.1 says "to be tried live"; braid-pm leaves the hand-off request open for the fresh coordinator to close, and `handoff.md` says to go on if it is already closed; braid-pm "Resuming" says a same-thread restart means the plan's `thread` equals the PM's own id. Text only; `main` had not moved, so no gate re-run.

## Merge of main

Merged `main` after braid 0105 (Workers keep command output out of their context) landed; three conflicts, resolved to keep both rules: braid and braid-pm step numbers, Launch step 4 and the decision log. Gate re-run on the merge.

## Review round 3

Each hand-off is now its own file (`braids/<n>/handoffs/<UTC time>-<moment>.md`, chained by a previous-file line) and the fresh-session message names it. Probe: a sample file in this braid's `handoffs/` left `braid check`, `braid list`, `braid status` and `braid view` unaffected; removed after. The PM's files go in `pm/<slug>/handoffs/`; plan files are read by the exact path `pm/<slug>.md` (`src/braids/plan.ts`), so that is inferred unaffected, not run.

## Second merge of main

Merged `main` again (#445, #446, #447, #449 in); conflicts only in `docs/decisions.md` (D0106.1 and D0108.1 rows kept, in number order) and `docs/decisions-history.md` (both dated lines kept). Skill text merged cleanly. Gate re-run.

## Third merge of main

Merged `main` again (#450 and its decision-log tidy); conflicts only in the two decision files: took main's form and re-added D0106.1 and the 0106 log line. Gate re-run.

## Verified

- Pointers to the hand-off: `rg -n -i "handoff" .agents/skills` shows `braid/SKILL.md` (After the merge, step 7), `braid/references/resuming.md:7`, `braid-pm/SKILL.md` (step 5, Hand-offs) and the reference itself.
- Fresh-worker rule, no contradiction: `rg -n -i "child|t3_thread_send"` on the braid skill. Launch step 4 and Fixes are changed. The other hits send fixes, a `continue` after a failed run, or a researcher's answer to the same item's worker, which is the same item's work and stays consistent.
- PM message text matches Goal rule 1: quoted in `handoff.md` (the "Fresh session for braid <n>…" line); the PM skill points there.
- Gate: `npm run verify` exit 0; tests 1017, pass 1016, fail 0, skipped 1 (about 22 min on a clean `npm ci`).
- `braid check` accepts `handoffs/`: files other than the named ones are ignored inside a braid folder (`docs/braids-format.md`); `braid check` run below.

## Assumed or not checked

- assumed: the PM's queued `freshContext` self-restart works in T3; untested, the skill tells the PM to try it live.
- not checked: the daily rule in a live coordinator session.

## Impact

Shared: the braid and braid-pm skills and the new reference, read by every coordinator and PM. A coordinator now ends its turn at each strand border and a PM restarts it; PM-less braids tell the user instead. Briefs that wait on a coordinator mid-strand are unaffected.

Decisions: none beyond the brief.
For later items: the size-valve trigger (0104, Fast fixes and bounded threads) can point at `handoff.md`; braid 0105 (Workers keep command output out of their context) edits the same skills, so merge `main` if it lands first.
Needs the user: none
