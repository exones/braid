# 0097/P: braid status reads GitHub and T3 side by side

## What changed

- **Side by side.** The commands' read (`status`, `next`, `start`, `launch`, `accept`, `drop`, and `clean` over all braids) runs `gh` without blocking the process, so the T3 read runs meanwhile. In a project with a remote naming GitHub, the first read's two lists (open PRs, all PRs) are asked together. One list read now serves both ways: `readGithub` (blocking, as before) and `readGithubBeside`, with the same cache, notes and rate-limit words. `accept` keeps its one retry of a timed-out read.
- **No burst of `t3` processes.** After a signed-in read that was tried and failed, these commands, `clean` and `list --open` start at most 20 `t3` processes, `accept`'s two tries together. Order: the command's own item, then the running threads, then the newest records. A listed thread the list shows not working is answered by its row. A thread left unasked is unread: `accept`, `drop` and `clean` refuse or keep as they do today for an unread thread, the others say how many weren't asked, `status` shows `?` for a braid with an unasked thread, `list --open` marks it not stale, and `status` then records no alarms.
- Docs: `docs/cli.md`, `docs/decisions.md` (D0097.2).

## Which commands gained

- Gained: `status`, `next`, `start`, `launch`, `accept`, `drop`, `clean` over all braids.
- Left, `clean <id>`: it asks T3 before GitHub already, so `t3` processes run while `gh` does. A signed-in T3 read still pauses during its blocking `gh` call; changing that means a second non-blocking reader (`readPrStates`).
- Left, `list --open`: it asks T3 only when GitHub's answer says a braid could be stale. `list` and `view` don't read T3.
- Left, `hold`, `release`, `resume`: they read T3 in `src/commands/pauses.ts`, which 0097/R is changing.

## Validation

No test ran on this computer (the PM's rule). Type check and build passed. CI is the proof:

- Red on the old source: [run 51524595937](https://github.com/exones/braid/actions/runs/51524595937) (throwaway draft PR #790, the new tests on `e203ae95`). **Result not yet read.**
- Green on this code: the CI runs of this PR's head. **Not yet read.**
- New tests: `test/beside-reads.test.ts`. No existing test changed.

## Deviations

- "No call more than today": on GitHub the two lists go together, so when the list of open PRs is refused or cut off, the list of all PRs has already been asked: one call more than before (none in a project with no GitHub remote, and none on success).
- The limit's code is about 125 added lines without comments outside the GitHub part (about 150 with them), at the brief's "about 120".

## For later items

- `status`'s Git part (the brief's 1.6 s; not measured here): the reads of the braids, the record and the branches start only after GitHub and T3 have answered, and could run beside them.
- `hold`, `release` and `resume` have no limit on `t3` processes after a failed signed-in read (`pauses.ts`, once 0097/R is in).
- Signed out or with `access: cli`, a command still starts one `t3 thread show` per recorded thread: the same burst. A limit there would make `accept` and `clean` refuse more often, so it needs its own decision.
- `clean <id>` could read GitHub without blocking too.

Needs the user: none

## Impact

- components: `braid status`, `next`, `start`, `launch`, `accept`, `drop`, `clean`, `list --open`. The board: `readInputs` and its readers are unchanged (`rg "readInputs|readGithubAsync" src`); `runGhAsync` now also writes the `end gh` trace line; `snapshotOf`, shared with the board's signed-in read, behaves as before without a limit, which only a command sets.
- data: `.braid/github-cache.json` keeps its format; an answer is now stored into the file as re-read after its call, so two calls made together both stay (`cachedGh` callers: `rg cachedGh src` → `github.ts`, `ghcache.ts`).
- docs: `docs/cli.md` (a new part "T3 after a failed signed-in read", and the `status` row), D0097.2.
- upgrade: no impact; no stored format changed.

## Docs checked

- Updated: `docs/cli.md`, `docs/decisions.md`.
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Verified

- The type check passes: `npm run typecheck`, exit 0, on this code.
- The build passes: `npm run build`, exit 0 (before the docs edit; the sources are the same).

## Assumed or not checked

- assumed: every test in `test/beside-reads.test.ts`, red and green: none ran yet.
- assumed: the `gh` call counts before the change (in the test) are from reading the old source; the red run checks them.
- assumed: `status` is 2 to 3 s faster (the brief's estimate); nothing was timed.
- assumed: the fake `gh` (on Windows a copy of `node` as `gh.exe`) behaves in CI as written.
