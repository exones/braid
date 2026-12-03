# 0104/B report

## What changed

- `braid launch <id> --role fix --thread <PM thread>` prints the `delegate_task` input of a fix coordinator: `isolation: shared`, a coordinator title (`🧠 <repo> <id> coordinator: <title>`), the model from `models.fix` if `BRAID.md` has one, else `models.coordinator`, skill `braid` and `.agents/skills/braid/references/fast-lane.md` in the task.
- Refused (exit 1, nothing started): an item that isn't a story braid with `kind:story`, `tier:S` and `fast`; no `--thread`; a fourth fast-lane fix in flight under the same PM thread (the three are named). In flight = a recorded `fix` child of that PM whose item is not Done, read as the board and `braid status` read it (the record, a merged PR from `gh`, the stored status). A fix `--child` without `--thread` is refused.
- `braid launch <id> --role fix --child <thread> --thread <pm>` records the child with role `fix` and the PM thread (new optional `pm` on a `.braid/reviews.json` record). The cap counts by it.
- The board (`snapshotOf`, src/board/t3.ts) reads a recorded fix child each refresh as the item's coordinator, running else idle (never archived), not as an agent; its worker and reviewer children show under the item as usual. `Where` gained `model`.

## Why

The fast lane (0104) runs a small fix through one subagent coordinator under the PM; the PM needs one command to launch it, a bound on how many run at once, and the board to show them like any coordinated braid.

## Validation

New tests: `test/launch.test.ts` (fix output, `models.fix`, each refusal, the cap with another PM, merged PR + To Do brief frees a slot, stored Done + open PR does not, `--child` without `--thread`, the kept text), `test/board-fix-coordinator.test.ts` (running and idle fix coordinator, the worker child under the item).

## Docs

Updated: `docs/cli.md` (both `braid launch` rows), `docs/board.md` (Agents of an item), the `launch` help in `src/cli.ts`. Checked, unchanged: README.md, docs/getting-started.md, docs/autonomy.md, docs/decisions.md, docs/braids-format.md.

## Open

No review bots on this branch's CI are known to me; none read.

For later items: propose a `models.fix` line in `BRAID.md` (not edited here); 0104/E writes the fast-lane reference the task names.
Needs the user: none

## Impact

- `braid launch` (src/commands/launch.ts): other roles unchanged; `recordChild` takes an optional PM thread; `ReviewRecord` gains an optional `pm`, ignored by older readers.
- Board snapshot (src/board/t3.ts): only records with role `fix` take the new path; every other child is read as before (including the finished-record skipping). A fix record is read from T3 on every refresh (never skipped as finished, so the idle coordinator stays on the card), and records grow until `braid clean` removes them after the item's PR merged; a fix abandoned without a merge keeps its slot until its item reads Done (documented in docs/cli.md). `braid clean` lists a fix record as `fix thread <id>`, record only, keeping the shared checkout.

## Verified

- Gate: `pwsh -NoProfile -File scripts/Verify.ps1` exit 0; node tests 1044, pass 1043, fail 0, skipped 1 (the one skipped is not mine). One earlier run hit a Windows EPERM rename in an unrelated reviews test; it passed on rerun.
- New tests pass: `node --test test/launch.test.ts test/board-fix-coordinator.test.ts` (launch 11/11).

## Assumed or not checked

- assumed: T3's `thread show` gives `model` for a subagent; if not, the card shows the "unknown model" coordinator warning.
- not checked: against a live T3 and board.
