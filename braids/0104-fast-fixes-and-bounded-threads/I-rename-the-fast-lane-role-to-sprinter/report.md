# 0104/I report

## What changed

- Role `fix` is `sprinter`: `braid launch --role sprinter` (launch, record, cap of 3, `braid clean`, requests, help), `models.sprinter` replaces `models.fix`, the board shows a recorded sprinter as the item's coordinator. `--role fix` is refused as unknown (new test).
- Thread title is `🏃 <repo> <id> sprinter: <title>` (my pick: 🏃 for "sprinter"); `sprinter` is a title role in `src/braids/roles.ts`, `braid title` and the title parser.
- Item label `fast` is `sprinter` (relayed from the user): launch requires `kind:story`, `tier:S`, `sprinter`; a `fast` item is refused naming the needed label (new test); no alias.
- Relabelled 20 briefs (front matter line 5): 0104 0105 0106 0107 0108 0109 0110 0112 0113 0114 0116 0118 0119 0120 0121 0122 0123 0127 0128 0129 0131 
- Skills (braid, braid-pm, fast-lane.md, workflow.md), README, docs/cli.md, board.md, roadmap.md and docs/decisions.md (D0104.5: why, roles are nouns, user 2026-12-04) say sprinter. "Fast lane" stays as prose. Test `board-fix-coordinator.test.ts` is now `board-sprinter.test.ts` (git-pin import kept).
- BRAID.md and its template are unchanged: neither has a `models.fix` line, and `models.sprinter` is optional (falls back to the coordinator's model).
- `src/board/valve.ts` is untouched.

## Verified

- Gate: `npm run verify -- -Tests <12 files>`: 142 tests, 142 pass, 0 fail, docs-gate passed, typecheck ok (about 6 min; output in ~/.braid/artifacts/braid/0104/gate.log).
- Test set: the picker suggested every test (shared src/cli.ts changed); I ran the launch, title, board-sprinter, board-t3-mcp, cli, git-pin, marks, reviews, start-clean, requests-record, requests and board-requests tests, the ones the rename reaches. CI runs the rest.
- Old names gone: `rg -e '--role fix|models\.fix|role: "fix"|fix coordinator'` outside braids/, epics/, archive and decisions-history hits only docs/decisions.md D0104.5, which names `--role fix` as unknown on purpose.
- `rg '^labels:.*"fast"' braids` finds no hits. `braid check` OK (123 braids, 235 strands).
- valve.ts: not in `git diff --stat`.

## Assumed or not checked

- assumed: the full test suite passes; CI runs it.
- Briefs of other 0104 items and past reports still say "fix coordinator" in prose (history; left alone).

## Impact

- `--role fix` and the `fast` label stop working (never on a release; no alias). A `BRAID.md` with `models.fix` is no longer read; none exists here.
- Items labelled `fast` in other projects must be relabelled `sprinter` before launch.

For later items: none.
Needs the user: none.
