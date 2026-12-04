# 0104 report: Fast fixes and bounded threads

## What changed

- **Blocking CI wait (0104/A, #440):** `braid pr wait <n> [--head <sha>] [--timeout <min>]` blocks until a head's checks finish and answers by exit code (0 green, 1 failed, 2 no answer, 3 timeout); only the named `ci` checks count, and with `ci: all` or no names a finished set waits a 2-minute start grace (D131).
- **Fast lane (0104/B, #441; skills 0104/E, #478):** `braid launch <id> --role sprinter --thread <pm>` launches a sprinter (the fast lane's coordinator) for a tier S `sprinter`-labelled story, capped at 3 in flight per PM; the board shows it as the item's coordinator. The `fast-lane.md` reference, the PM's "Fast lane" section and the skills' CI wait (D0104.5).
- **Size valve (0104/C, #471):** the running board marks coordinator and PM threads past `limits.thread-items` (3000) or idle `handoff-idle` (45 min) at or over `handoff-context` tokens, asks once for a hand-off at a safe moment, and restarts the thread with `freshContext` once a newer hand-off is on record (D0104.3).
- **Item times (0104/D, #475):** `braid times [<id>] [--since]` reads launch, PR, first handover and merge from braid's records.
- **Valve fix (0104/G, #481):** after the PM's live check of #480 failed (a hand-off written seconds after the ask became the baseline, so the thread was marked missing, not restarted), the valve reads the baseline hand-off and the `asked` time before the send.
- **Valve fix across the notice gate (0104/H, #483):** the PM's second live check (at b89ca5f0) failed the same way through the board's notice gate (the first ask is queued, the record written only when a later refresh hears "sent"); the valve now keeps its first reading per thread from the first ask attempt until the record, a restart or 30 minutes, and asks again at a safe moment so the gate's "sent" is consumed.
- **Sprinter (0104/I, #485):** at the user's request before the merge, the fast lane's role and its item label are both `sprinter` (`--role fix` and the `fast` label are refused; 20 finished briefs relabelled; thread title `🏃 <repo> <id> sprinter: <title>`).
- **Docs and the border reset (0104/F, #479):** the docs as a whole; the context reset at a strand or wave border now happens only above `limits.border-reset-context` (default 140000), the agent reading its size from `braid usage --since 2h --top 1000 --json` by its thread id; braid's own `BRAID.md` sets `limits.handoff-context: 190000` (D0104.6; D0106.1 and D0116.1 reworded).

Decisions: the user (through the PM, 2026-12-04): run 0104 to its end (E, then F); keep the strand-border reset only above 140000 tokens (replacing an earlier "drop it"); braid's own `BRAID.md` gets `handoff-context: 190000` because T3 now compacts idle Claude threads over 200k just before the cache expires. Own: the code default for `handoff-context` stays 300000 (0104/F); the process case of 0104/E and 0104/F (skills, `BRAID.md`) merged under the preset because each change was the user's decision; full list: `braid decisions 0104`.
For later items: leftovers 2026-12-04-q2sm, 2026-12-04-va3r, 2026-12-04-b4fs, 2026-12-04-m3xa, 2026-12-04-x7st (`braid usage --thread <id>`), 2026-12-04-t0dh (unknown limits keys fail an older braid), 2026-12-04-p1z6 (`braid times` without a launch), 2026-12-04-319k (valve re-ask guard); a sweep is due, the PM's to put to the user.
Needs the user: process: the final PR changes the braid skills, the hand-off reference, the `BRAID.md` template and braid's `BRAID.md`; the merge into `main` is the user's, through the PM.

## Proposed

`BRAID.md` (not edited; these are the defaults, written out only if the user wants them visible):

```yaml
limits:
  thread-items: 3000
  handoff-idle: 45
  border-reset-context: 140000
models:
  sprinter: Claude_Everix / claude-opus-5-5 / effort=medium   # optional; without it a sprinter uses models.coordinator
```

`AGENTS.md`: none.

## Impact

- `limits:` in `BRAID.md` (`src/braids/limits.ts`): three valve keys and `border-reset-context`, all optional with defaults; existing files read as before.
- The braid and braid-pm skills (installed into other projects): the fast lane, the CI wait, the board-started fresh session, and the conditional border reset (a coordinator under 140000 tokens no longer resets at a strand border).
- `braid usage --json` gains `lastAt`.

## Verified

- Box 1 (fast lane): 0104/B's tests (`test/launch.test.ts` fix role and cap) in #441's CI, green; 0104/E's skill text in #478 (`.agents/skills/braid/references/fast-lane.md`, braid-pm "Fast lane").
- Box 2 (`braid pr wait`): `test/pr-wait.test.ts`, 21 tests with `gh` faked, in #440's CI, green.
- Box 3 (size valve): 0104/C's tests (`test/board-valve.test.ts`) in #471's CI, green; its report's finding on T3's API: `t3_thread_send` takes `freshContext`, `itemCount` is in `t3_thread_list`/`t3_thread_read` (log `Found:` 2026-12-04).
- Box 4 (item times): 0104/D's report has `braid times 0079` and `braid times 0104` output on this repository.
- Box 5 (docs): 0104/F's report lists each doc in `docs` as updated or unchanged.
- Box 6 (gate): `gate.braid` is `none`; CI on the final PR is the evidence. The size read was run on this braid's coordinator thread: 4 matching runs out of 44 threads, newest `contextNow` 128288 (0104/F report), re-run by the reviewer (132262).
- The valve fix: 0104/G's regression test (a hand-off written during the send) fails before the fix and passes after; #481's CI green.
- The valve across the gate: 0104/H's seven tests through the real notice gate with live-like usage (size and cache triggers) fail on b89ca5f0 and a36674de and pass after; #483's CI green.
- Every strand merged after an independent review with nothing blocking and green CI: #440, #441, #471, #475, #478, #479, #481, #483, #485.

## Assumed or not checked

- not checked: the fast lane end to end against a live PM, T3 and board; inferred: a sprinter, as a subagent, can launch its own worker and reviewer (delegate_task two levels deep, measured 2026-12-02).
- The PM's live check of the valve (scratch repo, throwaway thread) failed at 89a50598 (fixed in 0104/G) and at b89ca5f0 through the notice gate (fixed in 0104/H); the next re-check is the PM's, before this PR merges. inferred: a delivery the gate loses for more than 10 minutes leads to a second ask (the gate's existing rule).
- assumed: `statusCheckRollup` from `gh pr view` has the fields `braid pr wait` reads, as in GitHub's schema (tests fake `gh`).
