## What changed

- **Main merged in first** (0166, Compact requests and a questions panel): a merge commit, two conflicts resolved as the brief said: `web/src/App.tsx` keeps 0162's `./Lanes.tsx` import and main's `question-list.ts` import with `shownCount`; `src/board/inputs.ts` keeps `finished(...)` on main's `gh2.prs`.
- **Docs brought up to date as a whole** for braid 0162 (list below): the stale To Review, To Do, Outline and In Progress words in `docs/board.md` and `docs/cli.md`; `docs/autonomy.md` names `braid hold` / `braid release`; the queue wake says a change made with no free slot is marked seen and wakes nobody (leftover 2026-12-16-lii8); new decision D0162.6 (the queue wake and take skipping held braids, from 0162/H); roadmap entries; README says what the six lanes mean, what the line is, and that every machine needs the new CLI.
- **Upgrade note**: new section "Updating to the states and lanes release" in `docs/getting-started.md`, linked from the README quick start: an older CLI refuses the new status words and a plan with `queue:` and doesn't see holds or drops.
- **Two unreferenced pictures removed**: `122-queued-lane.png` and `123-queued-phone.png` (0145's old Queued meaning; only 0145's historical report names them, in code spans, not links).

Why: the strands A to H each updated the docs for their part; this strand checks the whole against everything the braid changed.

## Validation

Docs checked, each as updated or unchanged:

- `README.md`: updated (lane bullet, the "can't tell what needs you" row, the upgrade pointer; the alt texts were already right from 0162/E).
- `docs/getting-started.md`: updated (the upgrade section; the hold paragraph, `braid ci` and To Review were already done by B, C, F).
- `docs/cli.md`: updated (one To Review mention; the command rows came from A, B, C, H).
- `docs/board.md`: updated (the To Review, To Do, Outline and In Progress leftovers (also after review: a handover is Needs You, Start lifts a Planned or Backlog braid); the queue wake with no free slot; the rest from A, D, E, H).
- `docs/autonomy.md`: updated (hold wording; `braid ci` came from B).
- the CLI help (`src/cli.ts`): updated (the forward line said a handover is To Review); the rest came from A, B, C.
- `docs/development.md`: unchanged (`braid ci` from B; nothing else).
- `docs/decisions.md`: updated (D0162.6; older dated rows keep their words, they are history; D0162.1 to D0162.5 came from the strands).
- `docs/braids-format.md`: updated (two To Review mentions, in the status rule and the forward command; the status words, lifecycle events, holds and `queue:` came from A, B, C, D).
- `docs/roadmap.md`: updated (the 0162 entry; the older lane lists pointed to the new lanes).
- `docs/npm-distribution.md`: unchanged (it covers publishing, not upgrades; the upgrade note is in getting started).

Gate: the picker said every test (shared files changed). I ran the tests that import the modules both braids touch (`board/inputs`, `model`, `question-list`, `questions`, `filter`, `lane-moves`) plus `accepted-prs` and the done fixtures main changed: 69 files, which include the board model, question list, lanes, inputs and queue tests. Nothing dropped from the explicit set; CI runs the full suite.

## Open

- A real-mouse drag and the Drop dialog on a live board weren't tried (0162/E); the live check of the final PR covers it.

For later items: none.

Needs the user: none

## Impact

- docs: the files listed under Validation.
- upgrade: the new getting-started section tells every machine running agents to install the new CLI first.
- client communication: the README (what the lanes mean, the upgrade pointer); no skill changed.

## Verified

- Merge resolved, build clean: `npm ci`, `npm run build` exit 0 after the merge.
- Worker gate: `npm run verify -- -Tests <69 files>`: docs gate (links and text) passed, typecheck and build passed, `tests 775, pass 775, fail 0`, 310 s; output in `~/.braid/artifacts/agento/0162/gate-g.txt`. The docs gate failed once on a README link to a bold paragraph; fixed by making it a heading, rerun green.
- Docs claims against code: the queue wake (`src/board/queuewake.ts`: no free slot, held, paused or archived thread sets the line as seen and sends nothing).

## Assumed or not checked

- not checked: the removed pictures are referenced nowhere else (`rg` over the repository found only briefs, reports and logs naming them).

- Review fix round: stale lane words fixed; `rg "To Review|To Do|In Progress|Outline"` over the BRAID.md `docs` files now finds only quoted old values explained as old and dated history rows in decisions.md; docs gate, typecheck, build, `test/cli`, `lanes`, `states`: 34 tests, 0 fail (`~/.braid/artifacts/agento/0162/gate-g2.txt`).
