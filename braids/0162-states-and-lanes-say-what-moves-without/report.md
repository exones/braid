# Report: 0162 States and lanes say what moves without you

## What changed

braid's item states and the board's lanes now say at a glance what will move without the user (the user's state diagram of 2026-12-15, "Already decided" 1 to 20). Eight strands:

- **0162/A** (PR #576): stored statuses use the board's words (`Backlog`, `Planned`, `Working`, `Done`, `Dropped`; old words still read); `braid backlog`, `braid drop` (`--undo`, `list --dropped`), moves recorded as events on `braid-requests` first.
- **0162/C** (PR #577): holds move to `braid-requests` (`braid hold` / `braid release`; `pause --hold` / `resume` keep working); limit pauses stay in `.braid/pauses.json`; old holds there still read.
- **0162/B** (PR #580): the queue is one `queue:` list in the programme's plan file on `pm/<slug>`: `braid queue [--at]`, `unqueue`, `--order`, `--take`; the mid-way wait is `braid wait --for pm|<braid>|--until`, the CI wait `braid ci`; every old form still works and names the new one.
- **0162/D** (PR #585): board model: six lanes (Needs You, Working, Queued, Held, Not started, Done), To Review folded into Needs You, the waits badge in Working (an open 0145 queued record reads as it), new plan row words; leftovers n6ai and kmi7 folded in.
- **0162/E** (PR #588): the board page: six lanes, drag and drop into and inside Queued, ▲ ▼ on the phone, Queue / Unqueue / To backlog / Drop / Hold / Release / Undo drop, the Done filter All / Merged / Dropped. Design approved by the user (windy-potato-l0qj).
- **0162/F** (PR #587, merged on the user's request): the braid and braid-pm skills follow the states.
- **0162/H** (PR #589): the board's `Queue:` message to the PM on a queue change with a free slot; `--take` skips held, limit-paused and blocked braids; `braid answer` on a wait for the PM's go (leftover wa99).
- **0162/G** (PR #590): the docs as a whole, and main (with 0166, Compact requests and a questions panel) merged into the braid; the two conflicts (web/src/App.tsx imports, src/board/inputs.ts done test) resolved, the review found no clash between 0166's questions panel and the six lanes.

## Completion

Every box of the brief is ticked; none is left open. Proofs per box are the strands' tests and reports named on each box's `Proof:` line.

## Impact

- components: the `braid` CLI (status words, `backlog`, `drop`, `queue`/`unqueue`/`--order`/`--take`, `hold`/`release`, `wait --for|--until`, `ci`, `answer` on waits), the board (six lanes, waits badge, drag and drop, six actions, the queue wake), the skills (0162/F), the record branches (`braid-requests`: lifecycle events `backlog`/`planned`/`dropped`, `holds/`; `pm/<slug>`: braid now commits its `queue:` lines). Handled in A to H.
- data: briefs in the new status words; `holds/<braid>.json` and new events on `braid-requests` (public text, scrubbed); `queue:` in plan files; `.braid/hold-delivery.json`. Handled.
- install: no change to the package or `Install-Skills.ps1`.
- upgrade: older briefs, plans, holds in `.braid/pauses.json`, 0145 queued records and every old command form still read and work. An older braid CLI refuses briefs in the new words and plans with `queue:`, and doesn't see `holds/` or drops: every machine running agents needs the new CLI before 0162 reaches main and before the new skills are installed (docs/getting-started.md, "Updating to the states and lanes release"). Owner: the user and the PM, at the merge.
- docs: every doc in BRAID.md `docs` checked by 0162/G (its report lists each).
- client communication: news to running coordinators and the PM after the merge into main (0162/F's list: Planned until started, `braid wait` / `braid ci`, `braid hold` / `release` with public words, the Needs You count includes reviews, the waits badge, the plan row words, the PM pulls `pm/<slug>` before each edit). Owner: the PM, after the merge.

## Verified

- Each strand's gate and CI: A to H, CI `verify (ubuntu-latest)` and `verify (windows-latest)` green on each strand PR's merged head (#576, #577, #580, #585, #587, #588, #589, #590); `braid wait 0162` green on the braid branch at 60eb171 before 0162/G.
- 0162/G after the merge of main: 775/775 tests on the 69 files both braids touch; CI green at 1ce91e56.
- Independent review of every strand, not blocking at its merged head (links in the log).

## Assumed or not checked

- Not tried: a real mouse drag and the Drop / Undo drop dialogs on a real board (0162/E used scripted drag events in a browser and the demo); for the PM's live check.
- Not tried: the queue wake against a live board and T3 (tested with a real git repository and a fake T3 runner, 0162/H); a board restart can miss one queue change (the last seen line is kept in memory).
- Assumed: two real machines behave as the tests' two clones for holds and queue commits (0162/B, 0162/C).
- Assumed: agents follow the new skill text (0162/F); no coordinator or PM has run on it yet.

## Leftovers

Captured to the inbox during the braid, among them 2026-12-15-j6kk, 2026-12-16-ayoi, 2026-12-16-wlut and 2026-12-16-eia1 (from 0162/H's review).
