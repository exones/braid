# Report: 0105 Workers keep command output out of their context

## What changed and why
Agents' context grew from printed command output, polling and one tool call per known command, and every later turn re-reads it. Three rules went into the skills, said once in braid-worker ("Work") and pointed to from the others:
1. Long or verbose command output goes to a file; read back only the exit code, summary lines and failures.
2. No polling, no background command: another thread or child wakes the agent when its turn ends; a long command (gate, build, tests) runs in the foreground with a tool timeout up to 30 minutes, output to a file; a run that can't fit tells the coordinator or PM until 0095 exists.
3. A command sequence known in advance (the git steps) runs as one script that stops at the first failed step and names it (`set -e`/`&&`, or `$LASTEXITCODE` in PowerShell).

The user decided on 2026-12-03 (D0105.1): `BASH_MAX_TIMEOUT_MS=1800000` and `subagentPromptCacheTtl: "1h"`, measured by a 12-minute foreground run in a T3 subagent (720 s, 1h cache writes only). The settings are documented in docs/getting-started.md ("check them"). The earlier background exception is gone from skills, decisions and the 0094 brief (its dated line removed).

The tool-name list and the output location (`~/.braid/artifacts/<repo>/<number>/` or the item's `temp/`) are said once in braid-worker; the others point to it (braid-pm and braid included).

Files (also docs/getting-started.md, docs/decisions-history.md, the braids/0094 brief): braid-worker (three bullets, gate step), braid-reviewer and braid-researcher (pointers), braid (launch step 4: names the calls, adds rule 3), braid-pm (names the calls), `docs/decisions.md` D0105.1, brief.md (Goal, first box).

Docs checked: `docs/decisions.md` (D0105.1, Updated date), `docs/decisions-history.md` and `docs/getting-started.md` (settings section) updated; README, cli, board, autonomy, development, braids-format, roadmap, npm-distribution: unchanged (they don't describe agent shell habits).

## Verified
- Each rule per skill: `rg -n "Keep command output|Don't poll|Run a known sequence|one script" .agents/skills`: worker has all three bullets; reviewer one line naming all three; researcher rule 11; braid step 4 (rule 3, no-poll calls); braid-pm step 6 (no-poll calls).
- Polling hits judged: braid step 4, braid-pm step 6 (forbid, now name the calls); braid `limits.md` "Don't poll or schedule anything" (forbids, consistent); braid SKILL "watch the PR and end your turn", "waiting only when something will wake you" (consistent, no loops); braid `braid wait --timeout` in strand check is one bounded command, unchanged (D91/D117). No text tells an agent to poll or print a whole long output.
- Gate: `npm run verify` sent to a file in the temp folder. First run (before rule 3): exit 0, tests 1017, pass 1016, fail 0, skipped 1, duration 568955 ms. Final run (after review round 1): exit 0, tests 1017, pass 1016, fail 0, skipped 1, duration 634368 ms (the tool here caps at 10 minutes, so it moved to the background and was read from its file once it ended).

## Assumed or not checked
- assumed: the rules reduce context growth as intended; not measured after the change.

## Impact
Shared: braid-worker, braid-reviewer, braid-researcher, braid and braid-pm skills, read by every agent. Users outside the item: all workers, reviewers, researchers, coordinators and PMs get three more rules; nothing removed. No CLI or code change.

For later items: none
Needs the user: none
