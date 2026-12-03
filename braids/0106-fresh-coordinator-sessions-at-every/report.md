# Report: Fresh coordinator sessions at every strand border

Skill and docs change, no CLI change.

## What changed

- New `.agents/skills/braid/references/handoff.md`: when a hand-off is written (strand border, daily; the PM's daily note), the fresh-session message, and the fields, written once so a later trigger (the size valve) can point at it.
- braid skill: "After the merge" step 7 writes the hand-off before the next worker launches; "Launch a subagent" step 4 and "Fixes" say a new strand or new work gets a fresh worker and only fix rounds on the same PR go to the same one. `references/resuming.md` reads `handoff.md` first.
- braid-pm skill: new step "Hand-offs" (fresh-session message with `freshContext: true` to coordinators; daily self-restart, to be tried live); the plan template has a `## Resuming` note.
- Docs: `docs/braids-format.md` lists `handoff.md`; `docs/decisions.md` has D0106.1 with the measured cause. README, getting-started, cli, board, autonomy, development, roadmap and npm-distribution: unchanged (none describe coordinator sessions).

## Verified

- Pointers to the hand-off: `rg -n -i "handoff" .agents/skills` shows `braid/SKILL.md` (After the merge, step 7), `braid/references/resuming.md:7`, `braid-pm/SKILL.md` (step 5, Hand-offs) and the reference itself.
- Fresh-worker rule, no contradiction: `rg -n -i "child|t3_thread_send"` on the braid skill. Launch step 4 and Fixes are changed. The other hits send fixes, a `continue` after a failed run, or a researcher's answer to the same item's worker, which is the same item's work and stays consistent.
- PM message text matches Goal rule 1: quoted in `handoff.md` (the "Fresh session for braid <n>…" line); the PM skill points there.
- Gate: `npm run verify` exit 0; tests 1017, pass 1016, fail 0, skipped 1 (about 22 min on a clean `npm ci`).
- `braid check` accepts `handoff.md`: files other than the named ones are ignored inside a braid folder (`docs/braids-format.md`); `braid check` run below.

## Assumed or not checked

- assumed: the PM's queued `freshContext` self-restart works in T3; untested, the skill tells the PM to try it live.
- not checked: the daily rule in a live coordinator session.

## Impact

Shared: the braid and braid-pm skills and the new reference, read by every coordinator and PM. A coordinator now ends its turn at each strand border and a PM restarts it; PM-less braids tell the user instead. Briefs that wait on a coordinator mid-strand are unaffected.

Decisions: none beyond the brief.
For later items: the size-valve trigger (0104, Fast fixes and bounded threads) can point at `handoff.md`; braid 0105 (Workers keep command output out of their context) edits the same skills, so merge `main` if it lands first.
Needs the user: none
