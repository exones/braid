# Report: 0105 Workers keep command output out of their context

## What changed and why
Agents' context grew from printed command output, polling and one tool call per known command, and every later turn re-reads it. Three rules went into the skills, said once in braid-worker ("Work") and pointed to from the others:
1. Long or verbose command output goes to a file; read back only the exit code, summary lines and failures.
2. No polling loops (`t3_thread_wait`, `t3_background_wait`, `task_status`, sleep-and-check): end the turn for another thread or child; a command of its own that may outlast the 10-minute foreground limit runs in the background with output to a file and one `t3_background_wait` (review round 1); the coordinator still runs no background command (D77, D91).
3. A command sequence known in advance (the git steps) runs as one script that stops at the first failed step and names it (`set -e`/`&&`, or `$LASTEXITCODE` in PowerShell).

Background exception (review rounds 1 and 2): only for a command that can't fit the 10-minute foreground limit, with the risk that the agent reruns it if the session ends; it replaces the "no background gate" part of curly-blanket-n836 A (0094, dated line added to its brief); 0095 will remove it. The decision is D0105.1 (decisions.md, dated line in decisions-history.md); braid-pm's "waited for by the board" and the reviewer's pointer to rule 1 were reworded.

The tool-name list and the output location (`~/.braid/artifacts/<repo>/<number>/` or the item's `temp/`) are said once in braid-worker; the others point to it (braid-pm and braid included).

Files (also the braids/0094 brief and docs/decisions-history.md): braid-worker (three bullets, gate step), braid-reviewer and braid-researcher (pointers), braid (launch step 4: names the calls, adds rule 3), braid-pm (names the calls), `docs/decisions.md` D0105.1, brief.md (Goal, first box).

Docs checked: `docs/decisions.md` updated (D0105.1); README, getting-started, cli, board, autonomy, development, braids-format, roadmap, npm-distribution: unchanged (they don't describe agent shell habits).

## Verified
- Each rule per skill: `rg -n "Keep command output|Don't poll|Run a known sequence|one script" .agents/skills`: worker has all three bullets; reviewer one line naming all three; researcher rule 11; braid step 4 (rule 3, no-poll calls); braid-pm step 6 (no-poll calls).
- Polling hits judged: braid step 4, braid-pm step 6 (forbid, now name the calls); braid `limits.md` "Don't poll or schedule anything" (forbids, consistent); braid SKILL "watch the PR and end your turn", "waiting only when something will wake you" (consistent, no loops); braid `braid wait --timeout` in strand check is one bounded command, unchanged (D91/D117). No text tells an agent to poll or print a whole long output.
- Gate: `npm run verify` sent to a file in the temp folder. First run (before rule 3): exit 0, tests 1017, pass 1016, fail 0, skipped 1, duration 568955 ms. Final run (after review round 1): exit 0, tests 1017, pass 1016, fail 0, skipped 1, duration 681950 ms.

## Assumed or not checked
- assumed: braid-pm's "the board waits for the post-merge `ci` run" is who does the waiting (the line said "in the background, with no agent"); not checked in code.
- assumed: the rules reduce context growth as intended; not measured after the change.

## Impact
Shared: braid-worker, braid-reviewer, braid-researcher, braid and braid-pm skills, read by every agent. Users outside the item: all workers, reviewers, researchers, coordinators and PMs get three more rules; nothing removed. No CLI or code change.

For later items: none
Needs the user: none
