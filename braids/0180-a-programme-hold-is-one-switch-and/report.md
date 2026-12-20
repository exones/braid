# Report: 0180 A programme hold is one switch, and Queued shows what can start

## What changed

- **0180/A (The hold is one switch, PR #627):** holding a programme is the plan's `hold:` line on `pm/<slug>`, one commit, nothing written on its braids; braids added later are held too. Hold all is `holds/all.json`. Every reader of holds goes through one reader (`holdsOf`); a plan that can't be read, or diverged copies where either holds, read as held. "Only <n>" is a `despite` release on that braid. `braid release <n>` under a held programme refuses and names `--only` and `--programme <slug> --first <n>`; `braid queue --take <n>` takes a named braid; `braid start` (also `--force`) and `braid launch` refuse held braids. Old tagged records keep holding.
- **0180/B (The board shows the switch, PR #629):** Queued is grouped by programme line, each with its heading and its own number 1; braids held on their own fold into one line per programme that opens to full titles and can be dragged; the stubs are gone. With no filter, Queued, Held and Not started are grouped by project and programme; Needs You and Working stay mixed, sorted by urgency. A held programme has one banner with Release; continuing a braid of a held programme asks "Only <n>", "Release <slug>, <n> first" or Cancel. Hold all reads as one switch. The docs and the braid-pm skill describe the result.

## Completion

- [ ] Holding a programme … releasing returns the lanes and the line order: **open**, waiting on the PM's live check on a scratch project (the box's proof). 0180/A's tests for it pass (its report, Verified).
- [x] No held braid starts because of the upgrade: 0180/A's upgrade table (`A-…/run/upgrade.md`), with the two limits below.
- [x] The board matches the approved mockups, desktop and phone: 0180/B's screenshots and `B-…/run/mockup-comparison.md`; the mockups' Start button on Queued cards is left out by the PM's decision (fluffy-puppy-k3g2, A).
- [x] The docs and the braid-pm skill say the same as the product: 0180/B's report lists each doc checked; the reviewer checked docs against code.

## Impact

- components: the `braid` CLI (`hold`, `release`, `pause`, `resume`, `queue --take`, `start`, `launch`, `status`) and the board (lanes, banners, the continue question, Hold all, steerer, nudge, queue wake). Handled in 0180/A and 0180/B.
- data: the plan's `hold:` line (format unchanged), `holds/all.json` and `despite`/`despiteAll` on `braid-requests`, keys in `.braid/hold-delivery.json` and `.braid/resumed.json`. Handled in 0180/A; nothing new written by the page.
- upgrade: holds from before keep holding (0180/A's table). Two gaps on a machine still on an older braid: its `braid start` starts held braids, and it reads a braid added after Hold all, or a diverged plan, as free. Only updating fixes them (faults on `main` today). Owner: the PM's install note after the merge.
- docs: README, docs/board.md, docs/cli.md, docs/braids-format.md, docs/decisions.md (D0180 rows; D0162.2, D0162.4, D0170.1, D0171.6 changed), roadmap, screenshots. Handled in 0180/A and 0180/B.
- client communication: the braid-pm skill changed ("continue <n>" under a held programme asks; who writes `hold:`; what a release does) and `braid release <n>` may refuse and name two commands. Owner: the PM tells running PMs and coordinators after the merge into `main`.

## Verified

- 0180/A: worker gate on 108 files, tests 1343 of 1343 (A-…/report.md, Verified); review at #627 not blocking; CI green at 46a0e50b.
- 0180/B: worker gate on 21 files, 276 of 276; keyboard and screen-reader check (`B-…/run/keyboard-check.md`); review not blocking at 09142a2c and re-check at 1a1a9295 (#629); CI green at 1a1a9295.
- Braid branch CI green at 46a0e50 (`braid ci 0180`); later commits change only `braids/` or are 0180/B's merge, whose PR head passed CI.

## Assumed or not checked

- open: the first Completion box waits on the PM's live check on a scratch project.
- open: a release commit reverted by hand brings back the ended hold word for word, and it reads free on the machine that released until a new hold (D0180, accepted at 0180/A's review).
- open: leftovers 2026-12-20-5g60 (release record tidy-ups), 2026-12-20-759f (the release dialog's preview is worked out on the page), 2026-12-20-9qef (`braid facts` reads "1,050" as 50).
- assumed: on a real project with T3 signed in, the board tells and counts threads as the tests with a fake T3 show; the PM's live check covers it.
