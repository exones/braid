---
id: '0179'
title: "Spike: T3's new wake features against braid's own"
status: Planned
labels: ["kind:spike", "tier:M", "experiment"]
dependencies: []
related: ['0135', '0094']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P77 (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). T3 0.1.17 (stable 2026-12-19) and 0.1.18 (nightlies on 2026-12-20) added wake, queue and usage features that overlap plumbing braid built itself. The question: **for each of braid's wake, queue, pacing and limits mechanisms and rules, can braid drop it, narrow it, or must it keep it, now that T3 0.1.18+ does the same?** Time box: one working day. It feeds the follow-up braids the PM adds to its plan, and the user's choice of which to run. It starts only after the user has updated T3 to 0.1.18 stable or later: `t3 usage` (#13920, #60275), the launch-finish notice to a caller in its turn (#60353) and the Claude child kept open for held background notices (#60477) were merged after the v0.1.17 tag; #54278 is in 0.1.17.

The T3 features to check (release notes quoted in ideas gq91 and 5gvn):

1. An agent can ask to be notified when a thread it launched (`t3_thread_launch`) finishes its work.
2. A linked task (child) can notify, or wake, its parent when it needs an answer.
3. Queued turns no longer wait forever behind agent auto steers; a queued message from one linked agent no longer holds up others (#54278).
4. Launch completion notices reach a caller that stays in its turn (#60353).
5. A Claude child stays open until each held background notice gets its wake turn (#60477).
6. Delegates slow down when a provider reports a limit; stalled 429 retries no longer imply quota exhaustion.
7. A read-only `t3 usage` CLI: limits, tokens, costs (#13920; `t3 usage limits` waits for HTTP quota sources, #60275).
8. Candidate wake path, from Claude Code (idea gdop, item 5): MCP event subscriptions (opt-in beta, Claude Code 2.1.349), with T3's MCP events, as a way for the board to wake a coordinator without a queued thread message.
9. A parent watching a PR for its child. Delegated children have `link_pull_request` but no `watch_pull_request` / `unwatch_pull_request` (measured 2026-11-25 in 0060, S8, and 2026-12-02 in 0104), and T3's guidance says "Delegated children never watch". But `watch_pull_request` takes a `threadId` parameter (and `environmentId`). Probe, on scratch threads and a scratch PR only: can a top-level parent call `watch_pull_request` with a child's `threadId`, and does T3 then wake the child (not the parent) on failed or passed checks, keep the child Working while it waits, and wake the parent when that child run ends? No documented reason for the child limit was found; record what T3's tool descriptions and release notes say about it. (Added at the user's request, 2026-12-22, through the PM.)

Expected size: no product code; report.md of about 250 lines, `sources.md`, and a `run/` folder with the probe transcripts and readings.

Look at the T3 release notes (v0.1.16 to the newest 0.1.18 nightly), T3's MCP tool descriptions as the installed T3 exposes them, Claude Code's changelog entries in gdop, and braid's own code, skills and decisions named below: at least 10 sources, of which the release notes and the live probes are primary. Read each one rather than its title, record each in `sources.md` in this folder in the [braid-researcher](../../.agents/skills/braid-researcher/SKILL.md) source line format, and cite source ids (`[S1]`) for claims in `report.md`. Follow braid-researcher's Method (competing answers, evidence against) and braid-experimenter for the probes.

## Start here

- Ideas on `braid-inbox` (`braid inbox`, or `git show origin/braid-inbox:ideas/<id>.md`): 2026-12-17-gq91 and 2026-12-20-5gvn (the scout's notes, the source list), 2026-11-29-jtxm (wakes fail for `mcp:<uuid>` thread ids), 2026-11-28-aof4 (a top-level worker's report heard by no one), 2026-11-23-kq5k (a background command never woke its coordinator), 2026-11-30-2h9i and its correction 2026-11-30-kth9 (a worker stuck on a permission prompt is invisible), 2026-12-12-075a and 2026-12-13-2hlm (a PM's fresh-session send crosses a live coordinator turn), 2026-11-28-2uve (a hold misses subagents that wait on background commands), 2026-12-17-gdop (Claude Code changes; item 5, MCP event subscriptions). Idea boyj (braid limits went blind when T3 stopped writing its cache files) is no longer in the inbox; 5gvn item 1 describes it.
- `docs/decisions.md`: D77 (no background command; a background `braid wait` with `t3_background_wait` killed sessions), D91 (no foreground wait; what wakes a coordinator), D117 (workers as T3 subagents), D118 (`braid pr wait` for agents that can't watch a PR). These are the rules a "drop" would change.
- The skills' wait rules: `.agents/skills/braid/SKILL.md` ("Launch a subagent" step 4, "Coordinator habits": the watch rule), `.agents/skills/braid-worker/SKILL.md` ("Don't poll", "Wait once"), `.agents/skills/braid-pm/SKILL.md` (step 7, Wait; step 5, context resets), `.agents/skills/braid/references/handoff.md` (the queued `freshContext` sends that cross live turns).
- The board's wake plumbing: `src/board/wake.ts` (wakes on met requests), `src/board/deliver.ts` (the one delivery seam, `t3 thread send`), `src/board/nudge.ts` (stall nudges), `src/board/valve.ts` (fresh-session restarts over MCP), `src/board/steerer.ts` and `src/board/stop.ts` (pause, hold, stop), `src/board/t3-mcp.ts` (the signed-in read and T3's events), `src/board/t3-requests.ts` (T3's pending approvals on the board), `src/commands/pr-wait.ts`.
- Limits: `src/braids/limits.ts`, `src/board/limits.ts`, `src/commands/limits.ts` (read T3's private cache files under `$T3CODE_HOME/caches`), `src/usage/t3db.ts` (context size from T3's database).
- Pacing: braid 0135 (Work at the pace of the usage), planned on `braid/0135-work-at-the-pace-of-the-usage` (its brief and strands A to E; no code yet): pace per window, slots per provider, a gate at `braid launch`.

## Change

- `braids/0179-spike-t3-s-new-wake-features-against/report.md`: the answer, one row per braid mechanism or rule (below), and the follow-ups.
- `braids/0179-spike-t3-s-new-wake-features-against/sources.md` and `run/` (probe scripts' transcripts, readings, the readiness table).
- Probes run in throwaway T3 threads on a scratch project or scratch worktree (not the user's checkout, not running braids' threads), each closed or archived afterwards. They send no message to a running coordinator, PM or worker thread.

The report's table covers at least these braid mechanisms and rules, each with a verdict **drop**, **narrow** (say what stays), **keep** or **can't tell**, the T3 feature it maps to, and the evidence:

- the "no background command, foreground waits only once" rule (D77, braid-worker "Wait once") and the memory rule "wait for CI in the foreground" (a background Bash with `t3_background_wait` raced T3's query close);
- `braid pr wait` for agents that can't watch a PR (D118), and the coordinator's PR watches;
- a parent-held watch on the child's thread, replacing the child's blocking `braid pr wait` (feature 9);
- the board's wake on met requests (`src/board/wake.ts`) and its handling of `mcp:<uuid>` thread ids (jtxm);
- reports of top-level (`t3_thread_launch`) threads reaching their launcher (aof4) versus `delegate_task` results;
- a stuck permission prompt reaching the coordinator, PM or board (2h9i, kth9) versus a child waking its parent;
- the PM's fresh-session (`freshContext`) sends and the workarounds for crossing sends (075a, 2hlm): check the request is still open before sending, the third "already running" note;
- hold reaching subagents that wait on background tasks (2uve), with T3's "stopping an fx thread ends its running subagents";
- the board's stall nudges (`src/board/nudge.ts`), as the safety net for lost wakes;
- pacing: whether T3's delegate slow-down and braid 0135's planned pace gate would throttle the same launch twice, and which should own it;
- `braid limits` and the board's limits panel reading T3's cache files versus `t3 usage` (boyj): same numbers, same providers, failure modes;
- MCP event subscriptions (gdop) as a wake path for the board: available with this T3 and Claude Code, reliable enough, what it would replace.

## Already decided

- The user's "friendly-bucket-nlyf A" (2026-12-17): this spike is a programme row. "snowy-camel-fd1w B" (2026-12-20): it is planned now and starts only when the user queues it, after updating T3 to 0.1.17 or later (0.1.16 is installed on 2026-12-20). "0179 A" (2026-12-20), which replaces that version: it waits for T3 0.1.18 stable (0.1.17 is installed now, without #13920, #60275, #60353 and #60477).
- The output is this report and follow-up proposals. The spike changes no product code, skill, `docs/`, `AGENTS.md` or `BRAID.md`; what to drop is decided by the user from the report, then built by the follow-up braids.
- A feature only in a nightly counts as "not yet": the verdict is for the stable T3 the user runs; a nightly-only feature gets "can't tell" with the version it needs.
- Related to 0135 (Work at the pace of the usage, on `braid/0135-work-at-the-pace-of-the-usage`, Working, no code yet): this spike only reads 0135's plan and reports whether the two paces double-throttle; any change to 0135's briefs goes to 0135's coordinator through the PM. No order between them.
- Related to 0094 (Repeated agent steps done by code, Backlog): its "a hold reaches every working agent by code" overlaps the 2uve row; the spike reports, 0094 keeps its scope. No order between them.

## Out of scope

- Building any follow-up, or editing a skill, a rule, `docs/` or the code.
- Codex's model pin and shared allowance (plan row P78).
- Claude Code changes in gdop other than item 5 (MCP event subscriptions).
- Messaging, steering or stopping any thread the probes didn't create.

## Completion

- [ ] T3 0.1.18 stable or later is installed and each probe's setup is checked before it runs
  Proof: a readiness table in report.md and `run/readiness.md`, expected next to live: `t3 --version` (0.1.18+, a stable release, not a nightly), the Claude Code version (for MCP event subscriptions, 2.1.349+), the T3 server running, the probe project and threads named. Below 0.1.18 stable (#13920, #60275, #60353 and #60477 are missing from 0.1.17) the spike stops and reports, with no verdict.
- [ ] Each of features 1 to 5 and 9 (launch-finish notice, child wakes parent, queued turns behind auto steers and across linked agents, launch notice to a caller in its turn, Claude child kept open for held background notices, a parent's PR watch on a child's thread) is probed live, at least three runs each, with its known bad case
  Proof: transcripts or readings in `run/`, per feature: the setup, what was sent, whether and when the wake or delivery arrived, three or more runs with the count that worked. The known bad case per probe is the failure braid saw (a lost wake, a send stuck behind a turn, a background notice dropped when the turn ends); a probe that can't produce that failure on the old path, or can't tell arrival from coincidence, is reported as "can't tell", not as a pass.
- [ ] The background-wait question is settled with evidence: can a coordinator or worker again run a background command or `braid pr wait` and be woken, without the session dying (D77)
  Proof: the competing answers are "safe on 0.1.18", "still unsafe" and "safe only for Claude children"; the deciding finding is repeated runs (at least five) of a background command ending after the turn ended, with the wake arriving or not and the session alive or not, in `run/`. The verdict names which rule (D77, the memory's foreground CI rule, `braid pr wait`) it drops or keeps.
- [ ] The double-throttle question is answered: T3's delegate slow-down against braid 0135's planned pace gate
  Proof: from T3's release notes and docs [S…] and 0135's briefs, what each one throttles (a launch, a turn, a retry), when and on what signal; a live probe if a provider limit can be observed without harm, else marked `inferred:`. Verdict: they stack, one subsumes the other, or they act on different things, and which braid should keep.
- [ ] `t3 usage` is compared with braid's cache-file reading
  Proof: `t3 usage limits` (and its JSON form if any) next to `braid limits --json` taken within a minute, for every provider in BRAID.md `models`, a table of the numbers per provider and window; differences explained; what `t3 usage` lacks (a provider, reset times, a percent) named. Known bad case: a stale cache file (older than T3's last update) must show as a difference.
- [ ] MCP event subscriptions are assessed as a board wake path
  Proof: whether the installed Claude Code and T3 expose them (tool or protocol listing in `run/`), a probe of one event reaching a subscribed Claude session if available, and the verdict with what it would replace (queued `t3 thread send` wakes, nudges); otherwise "not available" with the versions read.
- [ ] report.md has the table of braid mechanisms and rules (the list under Change), each with drop, narrow, keep or can't tell, the T3 feature, and cited evidence; and the follow-up braids, each with a title, one-paragraph goal, size estimate, what it drops or changes, and its order
  Proof: report.md in the PR; every verdict row cites a source id or a `run/` file.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as unchanged (a spike changes none; the doc changes are follow-ups).
- [ ] `sources.md` in the item folder (per source: id, link, version, access date, how it was read (whole, part, search result only), what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [ ] The worker gate from BRAID.md passes
  Proof: the PR changes only `braids/`, so `braid check` and `braid check --changed main` pass, their output in report.md's Verified section.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
