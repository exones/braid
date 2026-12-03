# Report: 0105 Workers keep command output out of their context

## What changed and why
Agents' context grew from printed command output, polling and one tool call per known command, and every later turn re-reads it. Three rules went into the skills, said once in braid-worker ("Work") and pointed to from the others:
1. Long or verbose command output goes to a file; read back only the exit code, summary lines and failures.
2. No polling (`t3_thread_wait`, `t3_background_wait`, `task_status`, sleep): end the turn, or run what is needed now in the foreground with a long timeout.
3. A command sequence known in advance (the git steps) runs as one script that stops at the first failed step and names it.

Files: braid-worker (three bullets, gate step), braid-reviewer and braid-researcher (pointers), braid (launch step 4: names the calls, adds rule 3), braid-pm (names the calls), `docs/decisions.md` D131, brief.md (Goal, first box).

Docs checked: `docs/decisions.md` updated (D131); README, getting-started, cli, board, autonomy, development, braids-format, roadmap, npm-distribution: unchanged (they don't describe agent shell habits).

## Verified
- Each rule per skill: `rg -n "Keep command output|Don't poll|Run a known sequence|one script" .agents/skills`: worker has all three bullets; reviewer one line naming all three; researcher rule 11; braid step 4 (rule 3, no-poll calls); braid-pm step 6 (no-poll calls).
- Polling hits judged: braid step 4, braid-pm step 6 (forbid, now name the calls); braid `limits.md` "Don't poll or schedule anything" (forbids, consistent); braid SKILL "watch the PR and end your turn", "waiting only when something will wake you" (consistent, no loops); braid `braid wait --timeout` in strand check is one bounded command, unchanged (D91/D117). No text tells an agent to poll or print a whole long output.
- Gate: `npm run verify` sent to a file in the temp folder. First run (before rule 3): exit 0, tests 1017, pass 1016, fail 0, skipped 1, duration 568955 ms. Final run (with all three rules): exit 0, tests 1017, pass 1016, fail 0, skipped 1, duration 1207795 ms.

## Assumed or not checked
- assumed: the rules reduce context growth as intended; not measured after the change.

## Impact
Shared: braid-worker, braid-reviewer, braid-researcher, braid and braid-pm skills, read by every agent. Users outside the item: all workers, reviewers, researchers, coordinators and PMs get three more rules; nothing removed. No CLI or code change.

For later items: none
Needs the user: none
