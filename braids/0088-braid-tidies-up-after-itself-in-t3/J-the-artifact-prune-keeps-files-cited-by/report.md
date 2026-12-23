# 0088/J report: the artifact prune keeps files cited by a pattern and never loses its record

## What changed

- **Citations with a pattern.** Each cited path is also taken cut at its first `…`, `...`, `[`, `(` or `?`, so `shots/…`, `shots/(12 files)`, `run/[1-3].log` and `gate-?.log` keep what they may mean. It only adds citations.
- **The record** (`.braid/pruned-artifacts.json`) is written under a lock. Only the same run's own earlier entry is replaced, so a second run or a run at the same time adds its own. A record that can't be read is left as it is and nothing more is pruned.
- **A file already gone** counts as removed. A partial delete records the bytes that actually went.
- **`docs/cli.md`** "Run artifacts" says to read the dry `braid clean` list before `--own-artifacts`, that no agent runs that command, and how patterns and sibling citations count.

## Why

The review of 0088/H found that a file cited only through a pattern could be deleted, and that a later run replaced the earlier run's record. The deletion can't be undone.

## Open

- Citing a sibling entry (`0005-notes.txt`) still keeps all of `0005/`. Changing it would make the prune delete more than today, which the brief rules out; `docs/cli.md` says so.
- Two runs at the same time can each record the same entry, so `braid doctor`'s total can count it twice. Nothing is lost.
- A damaged record stops the prune until someone renames or removes it; the prune's line and `braid doctor` name the file and say so (review suggestion 1).
- A pattern right after `artifacts/<repo>/` keeps nothing, on purpose: taken literally it would keep everything and switch the prune off. `docs/cli.md` says so (review suggestion 2).
- Docs: `docs/cli.md` updated. Checked and unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items:
- The dry run's line `braid clean --own-artifacts writes it` names the command to whoever reads it. It could say that this step is the user's own, and so could the `braid` skill.

Needs the user: none

## Impact

- components: the `braid` CLI: `braid clean`'s artifact prune keeps more files; `braid doctor` warns of a damaged record; `braid doctor` can list one entry twice (two runs).
- data: `.braid/pruned-artifacts.json` keeps its format and may now hold several entries of one name; older files load as before.
- docs: `docs/cli.md` "Run artifacts".

## Verified

- Each pattern form keeps its files when only another braid's text cites it, and uncited files go: test "a citation with a pattern or an ellipsis after a folder…"; with `…`, `[`, `(` or `?` taken out of the built rule, one at a time, it fails each time.
- Two processes recording at once keep all 120 entries; a second run after a partial delete keeps both entries; a file gone before its turn is removed, not failed; an unreadable record is not written over: the three record tests. Each of these fails with its rule taken out of the built code (no lock; replace by name; write over unreadable; gone is failed).
- After the review: `run/.../gate.log` is in the pattern test; an empty and a truncated record are tested in the prune (the record test) and in `braid doctor` (`test/doctor.test.ts`).
- Gate on the final code, with `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1`: `npm run verify -- -Tests test/artifacts-prune.test.ts,test/doctor.test.ts,test/clean-sweep.test.ts`: docs gate, typecheck and build passed, 33 tests, 33 pass, 0 fail, 346 s. The picker suggested the changed test and every board and clean test (through imports of `artifacts.ts`); under the PM's load rule I ran the changed tests, `doctor` and the sweep that prunes (`clean-sweep`), and leave the rest to CI.
- Read-only dry run on agento, `run/doctor-dry.mjs` of 0088/H from this branch's build. Before, 2026-12-23 (0088/H's report):

  ```text
  artifacts: nothing would be removed (no record says the folder is this project's alone; braid clean --own-artifacts writes it); without that, 35 (371 MB) would be, 6 kept
  ```

  After:

  ```text
  artifacts: nothing would be removed (no record says the folder is this project's alone; braid clean --own-artifacts writes it); without that, 35 (371 MB) would be, 6 kept
  ```

  No difference in the counts or the size. The run was at 85f231a9, before the `...` cut, which only adds citations.

## Assumed or not checked

- assumed: Linux behaves the same; only Windows was run locally, CI runs both.
- assumed: the files kept inside each entry are the same as before; only the counts and the total size were compared with 2026-12-23.
