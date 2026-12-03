# Experiment: one-shot subagent vs a planned braid (P45)

The user, 2026-12-02: "could we try doing it one shot for a change? Make a brief for the whole change and send it to one sub agent with required context, but don't mention that it's a braid ... then you run the review and see how it did. And also we see how fast it did. And in parallel ... run another coordinator thread with proper braid ... planning the same thing with strands and just leave it without executing ... we will execute the same task later and compare the results."

## Arms

- **One-shot.** One Opus subagent (T3 `delegate_task`, own worktree) gets the change spec below as a plain task, without braid process words (no braid id, no braid-worker skill, no strands). It implements, runs the gate and opens one PR into main. The PM then runs one independent review (reviewer subagent) and records the findings.
- **Braid.** A coordinator thread plans the same spec as a braid with strands (`braid new`, briefs, the plan request to the PM) and stops before any worker. It is executed later, on the user's word, and compared.

Both get the same spec text. Launched 2026-12-02 at 08:20Z, at Claude weekly 90%: the user dismissed the threshold ("it resets tomorrow, and I'm using this remaining usage for this task").

## Log

- 08:20Z one-shot launched: delegate_task thread:delegated-task:command%3Amcp%3A67e76bbf-60f1-46fd-a7f1-8e82d2c8fbec%3Adelegate-task%3A53791a3f-d0ba-4599-8865-482d398d01f1 (Opus 5.5, effort high, own worktree).
- 08:21Z braid arm launched: coordinator mcp:launch:f15ae16e2b0b5a194a5eb55fafbdad180d52b238a29e73e225778697e344339c (Opus 5.5, effort medium), plan only.

## Measures

For each arm, recorded in this file:
- wall time: launch, first PR, gate green, CI green, review done (and, for the braid arm later, each strand and the final PR);
- agent work: runs and turns per thread (T3), usage if T3 shows it;
- quality: review findings by severity, fix rounds, the gate's test counts, whether the result meets the done list;
- the user's effort: questions asked, merges.

## The change spec (same for both arms)

### Goal

Make small, already-diagnosed fixes fast, and stop long agent threads from growing without limit, in braid (this repo: a TypeScript/Node CLI, its board, and the agent skills in `.agents/skills/`).

Background, from the user's other project (2026-12-02): a PM ran three small fixes as plain subagent PRs and had them open within 10 minutes of the go, while comparable fixes through the full process took days. The causes named: handoff layers, two merges and CI rounds, review rounds per step, paperwork per step, a coordinator thread grown to about 1,400 entries (slow wakes that used up the weekly limit) and agents polling CI inside a turn. Web research (Anthropic's long-running harness posts, 2025-11 and 2026-03; Managed Agents, 2026-04): keep state in files, an independent evaluator, and with current models resets are optional, so long threads are kept but bounded.

Measured on 2026-12-02 in T3: a subagent can launch its own subagents (delegate_task works two levels deep); `watch_pull_request` is not available to a subagent.

### What to build

1. **A fast lane for small fixes** (skills).
   - When it applies: the cause is known, the fix is one PR touching named files, about a day or less, and needs no decision from the user. Anything with unknowns, several steps, measurements or user decisions keeps the full process.
   - The PM writes a short brief (`braid new`, tier S: cause, files, done and its proof) and launches a **fix coordinator** subagent with it.
   - The fix coordinator launches a worker subagent; optionally a researcher or explorer subagent first; then a reviewer subagent on the PR; blocking findings go back to the same worker, at most 2 rounds, then it escalates to the PM ("not small after all").
   - It waits for CI on the reviewed head with the new command below (no polling loop in a turn), then sends the PM one message: ready to merge #N at head X, review result, CI result, "not checked live" unless a live check ran. It forwards a hold to its children.
   - The record: the brief, a short report (Verified and Assumed or not checked sections, as `braid accept` requires) and a surprises-only log, in the same PR; the item shows on the board.
   - At most 3 fast-lane fixes in flight per PM.
   - Where: a new reference for the fix coordinator under `.agents/skills/braid/references/`, a short section in the braid-pm skill, a row in the tier table of the workflow reference. Keep the text short.
2. **A CI wait command.** `braid pr wait <number> [--head <sha>] [--timeout <minutes>]` blocks until every check on that head has finished, then exits 0 (all green), 1 (a check failed) or a distinct code on timeout or a moved head, printing one line per check. Uses `gh`. Cross-platform. The skills tell coordinators, fix coordinators and workers to use it instead of sleep-and-poll loops.
3. **A size valve for long threads.**
   - The board reads the size of each coordinator and PM thread it knows (T3 item count) and marks a card whose thread is past a threshold (`limits.thread-items` in BRAID.md, default 3000).
   - At a safe moment (the thread idle, none of its children running, no open request from it) the board sends the thread one message: write your handover now (log checkpoint; for a PM, the plan file and a Resuming note), then continue in a fresh context. Restarting the session with a fresh context is done by the board through T3 if T3's API allows it (check it, and say in the report what it allows); otherwise the board only marks and messages.
   - The coordinator and PM skills say what a handover holds and that a fresh session starts from it.
4. **Measurement.** A way to see per item how long it took from launch to PR to merge, from records braid already keeps (if they don't hold enough, say what's missing in the report rather than building a new store).

### Out of scope

Removing coordinators or the PM; fresh sessions at every step; the board merging PRs; changes to BRAID.md, AGENTS.md or CLAUDE.md (propose them in the report instead).

### Done when

- The gate (`npm run verify`) passes, with tests for `braid pr wait` (green, failed, timeout, moved head, with `gh` faked) and the board's size check and safe-moment rule.
- The skills and docs describe the fast lane, the wait command and the size valve; docs made untrue are updated.
- One PR into main with a report: what changed, how it was verified (Verified, with commands and outputs), and Assumed or not checked.

### Rules

- Follow AGENTS.md. Skill changes are the user's merge: open the PR, never merge it.
- Tests and any live run never touch port 7800, the user's real `~/.braid` (except a scratch HOME), the real requests or inbox branches, real T3 threads, the secret store, or the clipboard. Never touch drive F:.
- Nothing personal in anything committed: no user names, machine or tailnet names, private addresses, home paths, or private project names.
- 08:26:50Z braid arm planned: braid 0104, 6 strands (A pr wait, B fast-lane launch and cap and board, C size valve, D item times, E skills, F docs), plan branch plan/fast-lane-and-bounded-threads at 2940be9e; 1 run, 61 thread items, 6 min 21 s. It found a conflict the spec missed: D91 (coordinators run no foreground wait) vs the spec's blocking wait; resolved as pr wait for agents without PR watches. It added code the spec didn't list (`braid launch --role fix`, board support for subagent coordinators). Plan approved by the PM at 08:26Z (thirsty-river-n3qc), execution held.
- ~08:51Z one-shot done: PR #438 (head 1abd9349), about 31 min including four local gate runs of ~8 min; gate 1034 tests (1033 pass, 1 skipped); new tests: 8 pr wait, 7 size valve, 2 times. Built: fast-lane reference + PM section + tier row; `braid pr wait` (exits 0/1/2/3/4); size valve (T3 itemCount, handover message, fresh-context restart over MCP when signed in; state in .braid/threads.json); `braid times` (medians on this repo: start to PR 41m, PR to merge 33m, start to merge 1h25m, 94 items). Also fixed trailing spaces in 0092's background.md that broke the docs gate on main. Found: T3 CLI has no freshContext, only MCP. Not checked live: real T3 send/restart, pr wait on a real PR, the fast lane end to end, the board mark in a browser. Proposals left for the user: AGENTS.md line, BRAID.md limits line, a `launched` lifecycle event.
- 08:53Z independent review launched (Sonnet 5.5, high, own worktree).
- 08:59Z braid arm execution started on the user's word, blind: test wording removed from 0104's brief, background and log (429048b0) and from plan row P45; the planning coordinator stood down; a fresh coordinator mcp:launch:67210ac7cc186205bf9becfcb86d575dd6a264af580c7d8329c7bf999b76232b runs 0104 A-F with no mention of a test. Known leaks: the plan's change log and this file (coordinators don't read them per the skill).
- 09:11Z review of #438 done (Sonnet 5.5 high, 08:52-09:11Z, 19 min incl. its own 12.6-min gate: 1034 tests, 0 failed). Verdict: ready after fixes. Blocking 0. Should fix 3: (1) the blocking 9-min wait contradicts D91 (coordinators run no foreground wait; a hold queues behind it) and the PR doesn't surface it, the conflict the braid arm caught at planning; (2) skills give no tool timeout, so the wait dies at the Bash tool's 2-min default; (3) the valve restarts a thread with freshContext on 'item count grew' alone, without evidence the handover was written: a failed turn can lose work (no test for it). Nits 3: pr wait has no start grace for ci all/none; docs/board.md:156 not updated for the MCP restart; +70 skill lines against 0092's shortening. Live-checked by the reviewer, read-only: pr wait exit 3/4/2 on #438. CI: ubuntu green, windows pending at 09:11Z.
- 2026-12-03 ~06:05Z braid arm resumed after the weekly reset: the board's limit pause cleared by `braid resume 0104 --limit` (reached the current coordinator 67210ac7…). The PM's earlier hold had no record left, so the PM sent the go by message; the coordinator launched 0104/A's worker. Paused from 2026-12-02 ~10:02Z, so about 20 h of waiting are not counted in the braid arm's time. Self-check at 06:20Z.
- 07:19Z 0104/A merged into the braid branch (#440 at e53ef91e): `braid pr wait` with exits 0-4; 1 blocking review round (5 findings, fixed), re-check clean; leftover idea 2026-12-03-fzoz. 0104/B launched (Sonnet 5.5 medium), review at least deep (shared launch and board model).
- 08:18Z outside step (the user): a hand-off-and-fresh-session trial at the next strand border of 0104 (after B merges, before C) and 0087 (after A merges). The coordinator writes braids/<n>/handoff.md and ends its turn; the PM sends a queued freshContext message: reread skills, braid view <n>, read the hand-off, continue. Measured: continues without asking or redoing work, PR watches survive, time to first useful step, thread items before and after.
