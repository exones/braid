# Background: the change spec, verbatim

The PM's goal for this braid (programme pm/autonomous-dev-machine, experiment P45), as sent on 2026-12-02.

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

- Follow AGENTS.md. Skill changes are the user's merge.
- Tests and any live run never touch port 7800, the user's real `~/.braid` (except a scratch HOME), the real requests or inbox branches, real T3 threads, the secret store, or the clipboard. Never touch drive F:.
- Nothing personal in anything committed: no user names, machine or tailnet names, private addresses, home paths, or private project names.

Decided by the user, binding here: humble-island-46us B ("the package": fast lane, CI wait by command, size valve, measurement; no redesign), funny-planet-rc3e (fast lane into this, per-strand resets replaced by the size valve).
