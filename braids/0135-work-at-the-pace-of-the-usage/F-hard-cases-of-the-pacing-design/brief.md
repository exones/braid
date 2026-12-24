---
id: '0135/F'
title: "Hard cases of the pacing design"
status: Planned
labels: ["kind:spike", "tier:M"]
dependencies: []
order: 5
---

## Goal

Before any code, attack 0135's design and find where it breaks. The question: **which hard cases make the planned pacing (pace per window, slots per provider account by feedback, a gate at `braid launch`, a ranked queue with aging) misbehave, and what must the plan change so it doesn't?** The user, 2026-12-22: "First a spike to preventively find problems, hard cases of our approach." The answer feeds the re-plan of 0135/A to 0135/E: the coordinator turns the report's proposed changes into brief changes and sends the amended plan to the PM before 0135/A starts.

Time box: about 4 hours of work. Report only: no product code, no docs, no edits to other briefs. Follow the [braid-researcher](../../../.agents/skills/braid-researcher/SKILL.md) method: frame each case with competing answers, start from base rates (the trace database's history is the base rate here), look for evidence against the design as hard as for it, and keep measured and inferred apart.

Expected size: report.md of about 400 lines, `sources.md`, and a `run/` folder with the replay script and its outputs.

## Start here

- `braids/0135-work-at-the-pace-of-the-usage/brief.md`: the design under attack, "Already decided" (the user's binding decisions, including the settled model of 2026-12-22, and the coordinator's decisions 1 to 17).
- The strand briefs 0135/A to 0135/E in the same folder: what each would build.
- `src/braids/limits.ts`: how windows are read from T3's caches (`usedPercent`, `resetsAt`, `windowDurationMins`, `SCOPED_WINDOWS`), staleness (a cache older than 10 minutes reads `unknown`), `blind since`, the thresholds as percent left.
- `src/board/acting.ts`, `src/board/steer.ts` (`targetsOf`), `src/board/stop.ts`: the acting lease per provider and how the board finds a provider's running agents from a T3 snapshot.
- `src/commands/launch.ts`: the one gate point and its limits check (exit 3).
- `src/braids/planqueue.ts`, `src/board/programme.ts` and braid 0171's brief (`braids/0171-waiting-braids-go-back-in-the-queue-line/brief.md`, decisions 1 to 4): the programme's queue line, its slots (Working braids, waits included) and the launch refusal. 0135's pace queue is a second queue next to this one.
- `src/trace/db.ts` and `braid trace status`: the trace database on the user's machine. Measured 2026-12-22: limit snapshots since 2026-12-05 (about 1,100 per window for Claude_Everix `seven_day`, codex `primary` and `secondary`, cursor's three pools), about 199,000 calls with tokens per thread, and the launch events. This history is the base rate for most cases.
- `braid limits` now: a Claude_Everix cache 12 minutes old read `unknown`, and codex `blind since 13:40` (2026-12-22 14:18). Stale readings are common, not rare.

## Change

Only in this strand's folder:

- `report.md`: one section per hard case, each with **what goes wrong** (the sequence of events), **how likely** (measured from the history where it can be, otherwise `inferred:` with the reasoning), **how it would show** (to the user on the board, in `braid pace`, in the decision log, or not at all), **the change to the plan** (which decision or strand changes, and how; or "none: the design already holds", with why), and a severity (breaks the goal, costs usage or time, cosmetic). Then a summary table of all cases, the proposed changes grouped by strand (0135/A to 0135/E, or a new strand), and the open questions only the user can answer.
- `run/`: a replay of the planned controller (decisions 1 to 5 as written) over the recorded limit snapshots, per provider, with the slot trace it would have produced; the same replay with two machines each running the controller on the same readings (the settled model's point 1); the same with readings delayed or dropped as measured. A throwaway script (any language the repo already uses), its input query, and its outputs. Not product code: nothing under `src/`.
- `sources.md`: every source cited, in the braid-researcher source line format (code files at a commit count as sources).

The cases, at least (add any you find; the list is the user's and the PM's, not a limit):

1. Pace readings that lag or jump (T3's cache refresh, a usage figure that moves after an agent's run, stale caches read as `unknown`): how often, how long, and what the controller does with them.
2. A window resetting mid-run: the gap jumps at the reset; slots must not jump with it.
3. Several providers: a role whose provider is over pace while another's isn't (worker on Claude, reviewer on Cursor): the reviewer queued while workers run, finishing blocked by another provider's pace.
4. Long-running agents that keep spending after the slots shrink (no preemption): how far over pace a long worker or a fix round can push a window before it ends.
5. Two machines on the same accounts over- or under-shooting together: each reads the same percentage and keeps its own slots, so both react to the same gap.
6. Reservations that never turn into a running thread (a failed `delegate_task`, a thread that never starts).
7. A queued launch whose thread is gone (closed, interrupted, ended its session, replaced by a fresh session after a hand-off): the wake goes nowhere and the reservation sits.
8. A held braid against a queued one (hold while queued, hold lifted, a running reviewer of a held braid), and the plan's queue line (0171) against the pace queue: two "queued" states on one board.
9. Parallel strands of one braid starving other braids (the settled model: each strand's worker takes its own slot, no cap per braid).
10. Aging against rank: when many items pass the maximum wait, does rank still mean anything; does a low-ranked programme starve.
11. The PM's `limit` against slots: 0171's programme slots (Working braids, waits included) and 0135's agent slots per provider; `braid pace room` for the PM.
12. Usage spent by roles that take no slot (coordinators, PMs, sprinters, checkers; the user's own chats on the same account) swamping the pace: measure each role's share of the tokens from the trace history; a coordinator's own context is often its largest cost.
13. T3 not reporting a window (no `resetsAt`, no length, an unsupported provider, T3 down or slow; `t3 thread list` measured at 50 s here and 131 s in another project): the in-use count and the reading both unknown.
14. The threshold pause (0064, 0074) and the pace together: the pause stops agents, the pace queues launches; who resumes what, and what the slots are after a resume.
15. Codex and Cursor windows of different lengths (a 5-hour session, a week, a month): which window sets the pace, a month-long window early in its month, the tighter-window rule.
16. What the user sees, and when they must act: which of these cases end in Needs You, which stay silent, and which silently cost usage or time.

Also check, from the settled model: where the one ranked list of programmes across all projects lives when two machines each keep their own slots (per machine, or shared, and how the board sets it); whether a sprinter's worker takes a slot (a worker) while the sprinter doesn't; whether dropping researchers from the slots (the settled model) leaves a gap.

## Plan

1. Frame: per case the candidate answers (holds as written; holds with a parameter change; needs a design change in a named strand; needs the user) and what decides it.
2. Read-only queries over `~/.braid/trace.sqlite` (node:sqlite, `readOnly`), scripts in `run/`, outputs as small summaries: the readiness table (snapshots, period, gaps per window); reading gaps and jumps; resets; each role's share of the tokens; launch and run lengths per role; concurrency of slotted agents over time.
3. A replay script (`run/replay.mjs`) of decisions 1 to 5 as written over the recorded snapshots, per provider: one machine, two machines on the same readings, readings delayed and dropped as measured. Checked first on a hand-made series with a known answer (a reset mid-way, a stale gap).
4. The remaining cases traced through the code at the branch's base commit (`launch.ts`, `acting.ts`, `steer.ts`, `stop.ts`, `planqueue.ts`, `programme.ts`, `wake.ts`).
5. report.md (a section per case, the summary table, changes by strand, questions for the user), `sources.md`.

## Already decided

- The user's settled model (2026-12-22, funny-potato-ec12, A to all): two machines each read the same usage percentage and keep their own slots; only workers and reviewers take a slot; one ranked list of programmes across all projects, set by the user on the board, braid order inside each programme, aging, a new programme at the bottom; each parallel strand's worker takes its own slot, no cap per braid. The spike tests these, and reports a case that breaks one as a question for the user, never as a change it assumes.
- Pacing is on the usage percentage alone; no calibration of token kinds (quick-potato-qxsl).
- No older braid versions run anywhere (2026-12-22); existing data must still load.
- The spike proposes; the coordinator changes the briefs after its report, and the PM approves.

## Out of scope

- Product code, docs, other briefs, `docs/decisions.md`, the roadmap.
- Paid experiments or deliberate spending to provoke a case: the history and the replay only.
- Redesigning the goal: a case that would need it is a question for the user in the report.

## Completion

- [x] Every listed case, and any found beyond them, has its section with what goes wrong, how likely, how it shows, the change to the plan and a severity
  Proof: report.md; for each case the likelihood is either measured (the query or replay output under `run/`, cited) or marked `inferred:` with its reasoning.
  The question: which cases break the planned design. Candidate answers per case: the design holds as written; it holds with a parameter change; it needs a design change in a named strand; it needs the user. The deciding finding per case: the replayed slot trace or the measured frequency, or for cases the history can't show, the event sequence traced through the code at the cited commit.
- [x] The replay of the planned controller over the recorded history, for one machine and for two, and with delayed or dropped readings, says how often the slots would have moved, how far, and whether the windows would have stayed under their thresholds
  Proof: the script and its outputs under `run/`, with a readiness table first (expected next to measured: snapshot count, period covered and gaps per window, providers present, the thresholds used); a run on a hand-made reading series with a known answer (a reset in the middle, a stale gap) that gives that answer, so the replay itself is checked.
- [x] Each role's share of the tokens over the recorded period, from the trace database, split slotted (workers, reviewers) and not slotted (coordinators, PMs, sprinters, checkers, researchers, other)
  Proof: the query and its output under `run/`; the shares add up to the total calls' tokens within rounding.
- [x] The proposed changes are grouped by strand (0135/A to 0135/E, or a new strand) and the questions only the user can answer are listed, each with options and a recommendation
  Proof: report.md's last sections.
- [x] `sources.md` in the item folder (per source: id, link, version, access date, how it was read (whole, part, search result only), what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [x] report.md written: what was found, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

The worker gate (`npm run verify`) does not apply: the PR changes only `braids/`; `braid check` and the link check do (`braid check --changed <braid branch>`).
