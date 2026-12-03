# PM hand-off 2026-12-03T1840Z (after the usage fast lanes)

- Time: 2026-12-03T1840Z
- Moment: after-fast-lanes (the user's go for a PM context reset)
- Thread: 9b3a8157-f696-45de-ac39-f35a4a90cf9b
- Previous hand-off: none

## Where things stand

- Programme state: held ("hold all for emergency work on reducing usage"). The emergency fast lanes F1-F12 are done: merged into main through #457; the board and skills are installed from main at c66cdb7f (#457 in, #456 not).
- Settings in place (memory agent-wait-settings): Claude 30-min foreground Bash and 1h subagent cache; Codex 30-min background wait.
- Running children: none of this PM's.

## Open PRs

- #456 (worker pre-PR self-check, 0117), head b3e87269: the user has reservations (workers reviewing themselves; impact assessment already in the skills) and will look later. Leave it as is; don't merge, close or install it. Request calm-parrot-gp0p stays open.
- #442 (0087/A quick gate runs only the affected tests), head 4bb10979: 0087's first strand PR, part of the 0087 resume below.

## Decisions since the plan's last big update (all in the plan's change log)

- gate: worker / braid in BRAID.md for 0087: worker = targeted tests before any PR a worker opens (strand or story); braid = full or none before the braid branch PR into main; this repo's braid setting relies on CI.
- CI checks are waited on for every PR; ci: section format with checks and braids-only.
- Single-strand braids run as a story (one PR, #457); strands not too fine-grained ("imagine a normal developer").
- Coordinator questions for the PM go to the PM thread, not the board; the board is for the user.
- Every user question goes in chat too, labelled (a), (b), with its board code.

## Next (exact)

1. Lift the programme hold for 0087 only (the user's go, 2026-12-03): tell 0087's held coordinator (mcp:launch:fffd5f02ce052d9915b025a9bbb0d285506d76a00cd6509ede003cfdcda47587) to write its hand-off now, then send it the fresh-session message queued with freshContext: true, with the plan extension: BRAID.md gate becomes gate: worker / braid, ci checks waited on, a final PR relying on CI (no local verify:full). BRAID.md changes are the user's merge.
2. Then 0093, 0086 and 0089 one at a time; 0085 widened.
3. Follow-up PR with leftovers: Codex board check (background_terminal_max_timeout under 30 min), #447 nits (ENABLE_PROMPT_CACHING_1H, per-project repeats), #443 and #446 nits, #448 provider column (leftover d6ak), decisions-history conflicts.
4. Not this PM's: the other project's hold, its TeamCity-on-strand-PRs plan and its PM's reset wait for the user.
