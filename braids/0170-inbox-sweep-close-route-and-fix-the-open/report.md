# 0170 Inbox sweep: close, route and fix the open leftovers: report

## What it delivered

- **0170/A, triage** (PR #607): `triage.md` gives each of the 299 leftovers open at the cut one verdict:

  | Verdict | Rows |
  | --- | --- |
  | closed-fixed | 27 |
  | closed-obsolete | 7 |
  | routed to an owner braid | 62 |
  | fixed in a strand of 0170 | 62 |
  | proposed to the PM | 38 |
  | propose-small (left open for the PM's plan row P74, Sweep #2) | 103 |

  The verdicts are applied to the inbox, and the PM has the routing list.
- **0170/B, braid clean leftovers** (PR #610).
- **0170/C, CLI and records leftovers** (PR #613).
- **0170/D, board leftovers** (PR #617). It also built the three board controls the user approved (tidy-lantern-49l6, answer B):
  - the Queued stub;
  - Held → Queue;
  - Held → To backlog, including for started braids.

  On phones, the card buttons show icons only.
- **0170/E, tests and flaky tests leftovers, with the docs** (PR #620). 0170/F (Docs) was folded into it on the PM's request; F is dropped.

## Completion

All five boxes hold; see `## Verified`.

## Decisions

- 0170/F was folded into 0170/E because each strand costs about an hour of review and CI. This was the PM's request; I logged it.
- The PM closed:
  - 2026-12-16-cruc, already fixed by 0169;
  - the record half of 2026-12-16-k4ho, without a change, because it would be a record-format change.
- 2026-11-26-x4s2 is half fixed. Its push for an escalated request on a Done item was not built, because it changes decided behaviour. It is leftover 2026-12-17-i27l.
- main was merged into the braid branch at 6481d7e1, bringing in 0173. Its conflicts were resolved by keeping both sides.

## Impact

The braid's total, from each strand's `## Impact`, all handled within the strands:

- **components:**
  - the `braid` CLI: `clean`, `start`, `launch`, `log`, `answer`, `ask`, `accept`, `unqueue` and `backlog` on a held braid;
  - the board: the Held card buttons, the Queued stubs, the phone icon buttons, the queue wake text and the Held details;
  - the test scripts (`Test-Node.ps1`).
- **data:**
  - a new log file name for delegated-task threads;
  - the `accepted` event's default `review` text now names the PR URL;
  - To backlog on a Held card releases the hold and writes a `backlog` event.

  None is a new record format.
- **upgrade:** `braid log` run by an agent without `--thread` writes that thread's file. Older records are read as before.
- **docs:** updated in 0170/C, 0170/D and 0170/E. 0170/E's report lists each doc as updated or unchanged.
- **install:** none.
- **client communication:** no skill changed. The board and `braid backlog` changes are for users.

## Verified

- **Box 1, every leftover has one verdict.** A script compared `triage.md` with `braid inbox --all --leftovers` on 2026-12-17:
  - all 299 rows: `rows 299 {"fix":62,"propose-small":103,"route":62,"closed-fixed":27,"closed-obsolete":7,"propose":38}`;
  - each row's inbox state matches its verdict (closed rows dropped, routed and fix rows taken, propose rows open): `mismatch 0`;
  - every open leftover not in `triage.md` was noted on 2026-12-17, after the cut: `open not in triage 25`.
- **Box 2, closed-fixed rows name their evidence.** The 0170/A review on PR #607 read 20 of 29 closed-fixed rows against main. The wrong closed-fixed ones (14vt, as5q) and a wrong closed-obsolete one (822w) were corrected over its two review rounds.
- **Box 3, the PM has the routing list.** The PM's plan commit 8dd3a33a on `pm/autonomous-dev-machine` notes the routed ids on their owners' rows (P36, P14, P34, P26, P10, P43); the hand-off `handoffs/2026-12-17T1351Z-limit.md` records that the PM has the list. Each routed id reads `taken` in the inbox (box 1's script), and the final review's script found every one taken into its owner.
- **Box 4, the fix strands' rows.** The reports of B, C, D and E map every assigned id to its commit or its reason. `braid ci 0170` is green at a912327 (verify on Ubuntu and Windows).
- **Box 5, the docs.** 0170/E's report, `## Docs`, lists each doc checked as updated or unchanged.

## Assumed or not checked

- inferred: the fixture copy in 0170/E fixes 2026-12-15-56x9 and 2026-12-17-0khj. The failure did not reproduce in E's worktree; 0170/D measured it on another checkout.
- not checked: the board changes against real T3 threads, a real phone, or dragging a Held card in a browser. Long press was tried only in Edge's touch emulation.

## Open

The PM owns these leftovers, for P74:

| Leftover | What |
| --- | --- |
| 2026-12-17-1uam | To backlog's retry after a partial failure is refused |
| 2026-12-17-i27l | the push for an escalated request on a Done item |
| 2026-12-17-ogzl | test gaps found in the 0170/E review |

The 38 `propose` rows (bigger items for the PM's plan), the 103 propose-small rows and the earlier B and C leftovers are also the PM's.
