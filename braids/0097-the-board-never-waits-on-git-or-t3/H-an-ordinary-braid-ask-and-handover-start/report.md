# 0097/H: an ordinary braid ask and handover start fewer git processes

## What changed

- The write that opens a request now hands `braid ask` and `braid handover` the record as it saw it (`openRequest`'s `peek`): the open requests, the lifecycle and the snoozes. The "blocks …" line and handover's recap no longer read `braid-requests` a second time: expected by reading, 3 `git` processes fewer each (counted for `handover` before the merges, never for `ask`).
- A write's view of a record branch keeps what `readMany` read, so the peek and the write share one `git cat-file`.
- The "blocks …" line leaves out the requests that the write itself replaced. The recap takes the record from before the write, which differs only in requests without an answer.
- No read of the braid or plan branches repeats in either trace, so none is cut.

## Counts

**By reading, both targets are missed: `ask --kind decision` 22 against at most 18, `handover` 39 against at most 23.** 22 is expected, never counted. 39 was counted once, before the merges of the new base and of the braid branch.

Every `git` process (`GIT_TRACE2_EVENT`, git's own children included) in a used clone of this repository, on one Windows machine, `run/measure.ps1`, raw rows in `run/counts.csv`:

| Command | main `1973dc6a3` | braid branch `8d89f3d7` | with the change, before the merges |
| --- | --- | --- | --- |
| `ask --kind decision` | 28 (1 run) | 25 (1 run) | not counted; 22 expected (25 less the 3 record reads) |
| `handover` | 46 (3 runs) | 42 (1 run) | 39 (1 run) |

The user stopped local tests and measurements on 2026-12-23, so the script did not run on the final code. There `test/ask-handover-processes.test.ts` runs in CI on a small generated project: it pins the processes braid itself starts, 10 for the ask and 20 for the handover, and prints the count with git's children as a diagnostic. In CI run 51441785616, on Ubuntu and Windows alike, the used clone gave 10 (19 with git's children) for the ask and 20 (31) for the handover. The pins can't be set against the table: another project, and they leave out git's and `gh`'s own processes.

### Readiness of the local counts

From what was recorded at the time: the `Plan:` log entry (expected), `run/counts.csv`, and the seed line each run of the script printed. Pass 1 was one run of each case; pass 2 was meant to be three and was stopped after three `handover` cases.

| Fact | Expected | main (live) | `8d89f3d7` (live) | with the change (live) |
| --- | --- | --- | --- | --- |
| commit and build | one `tsc` build per commit | `1973dc6a3`, `tsc` | `8d89f3d7`, `tsc` | the source later committed as `2f8e13092`, `tsc` |
| data set | one seed for all | main `1973dc6a3`, `braid-requests` `670d967` | the same | the same |
| remote | a local bare repository | the same; the script stops on any other | the same | the same |
| reset | fresh clone and home folder per run, the command once, then counted | by the script | by the script | by the script |
| `.braid/` caches before the counted run | present | not kept | not kept | not kept |
| counted runs, `ask` / `handover` | 3 / 3 | 1 / 3 | 1 / 1 | 0 / 1 |
| CPU load, `ask` / `handover` (%) | recorded per run; a busy machine, no times | 99 / 77, 94, 93 | 87 / 90 | none / 90 |
| free disk | recorded per run | not kept | not kept | not kept |
| environment | T3 off `PATH`, a dummy `gh` token, a stand-in `gh` for `handover` | as expected (set by the script) | the same | the same |
| Node, git | 26.13.0, 2.55.0.windows.3 | not recorded per run | not recorded per run | not recorded per run |
| other processes, power, runtime config | not named | not recorded | not recorded | not recorded |

- `run/measure.ps1` also writes the free disk and the files in `.braid/` before the counted run to its own `counts.csv`. Neither was kept: `run/counts.csv` has the counts and the load only. So this PR doesn't show that the `.braid/` caches were present in a counted run.
- Pass 1's script counted two of its own `git` calls inside `handover`'s trace; `run/counts.csv` has the corrected rows.

### What is left

From the traced commands of the runs above (`handover`: the run with the change; `ask`: the run on `8d89f3d7`, less the 3 record reads):

| `ask --kind decision`, 22 expected | | `handover`, 39 | |
| --- | --- | --- | --- |
| the record write: fetch 3, push 7, the rest 7 | 17 | the record write, as for `ask` | 17 |
| `gh`'s own `git` calls | 2 | the item looked up on the braid branches (from a `main` checkout) | 5 |
| the braid branches and the plan branches, for the "blocks …" line | 3 | the recap: fetch of the PR's branches | 3 |
| | | the recap: the item at the head, its report and logs | 5 |
| | | the recap: five diffs | 5 |
| | | the inbox, for "Sweep due" | 4 |

0097/N (A write to the record makes fewer trips to GitHub) builds a write on the known tip and fetches only after a refused push. By its brief it removes the write's fetch, 3 processes of each command: expected 19 for `ask` and 36 for `handover`; 0097/N isn't built. The recap's own fetch stays. Of the write's other processes, 5 run on the local remote's side and, inferred, don't run here against GitHub. `ask` then stays 1 over its target in this setup, and `handover` stays far from 23.

## Open

- The braid branch (with 0097/L) is merged in. Three files conflicted, docs only: `docs/board.md` takes the braid branch's two sentences on the head-branch lookup, which contain ours and add 0097/L's rules; `docs/cli.md` keeps both sides' changes to the `braid accept` row; `docs/decisions-history.md` keeps both new entries. No code conflicted.
- The braid branch doesn't have `cdd8143e` (`main` with 0194/B) as an ancestor, so this PR still brings it.
- By reading the merged code: the "blocks …" line and the recap still take the record the write saw, and nothing merged adds a `git` process to `ask` or `handover` (the braid branch changes only the async runner of the reads they use), so the pins should fit.
- Completion box 1's proof was three runs of each side with the script. The PM changed it (funny-pickle-qo4g, answer A): the earlier counts plus the CI test; the final counts in a real clone are expected, not measured.

## For later items

- `braid next` (101 processes in 0097/C's fresh clone) and `braid wait <n> --for pm` (31) read far more than they print.
- The remaining cost of `ask` is the record write itself.
- Idea, to bring `handover` near 23: read the recap's facts in fewer diffs (5 to 2, the `-G` search needing its own), count the inbox for "Sweep due" from what braid keeps or leave the line out of `handover` (4), and skip the braid-branch lookup when the PR's head branch already names the item (5). With 0097/N that is about 24, by reading; none of it is tried.

Needs the user: none

## Docs

- Unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, the CLI's help, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md: no command, option, output or record format changed.

## Impact

- components, shared functions: `BranchView.readMany` under the blocking driver keeps the texts it read for the view's life (every record-branch write uses it; a blob's text never changes). `viewAll` is now exported; `viewLifecycle` is new; `recapCommand` takes optional `requests` (`braid recap` passes none). The `peek` of `openRequest` is used only by `ask` and `handover` (`rg "openRequest\(" src`).
- components: `braid ask` and `braid handover` print the same text from the record before the write.

## Verified

- CI is green on `verify (ubuntu-latest)` and `verify (windows-latest)` at `4768bfbd`, the last commit that changes code (run 51441785616): 2282 tests; Ubuntu 2278 passed, 4 skipped; Windows 2281 passed, 1 skipped; 0 failed.
- `test/ask-handover-processes.test.ts` ran and passed on both, in that run's job logs. Its diagnostics are the same on both: ask 14 processes by braid (23 in all) in the first run and 10 (19) in the used clone; handover 20 (31) in both.
- The lowered `braid ask` budget of `test/process-budget.test.ts` passed on both, in the same run.
- Local counts, before the merges: `run/counts.csv`; log entry of 2026-12-23, `Measured:`.
- Type check: `npm run typecheck`, exit 0, after the merge of the braid branch.
- `unblocksOf`, `unblockLine` and the loading of the braids are unchanged against `main` `46d5c573`: `git diff origin/main HEAD -- src/braids/requests.ts src/braids/branches.ts src/commands/requests.ts` shows no change to them.

## Assumed or not checked

- The local gate and local tests didn't run: the user stopped them on 2026-12-23. CI's full suite is the check.
- assumed: the commits after `4768bfbd` change only this folder under `braids/`; their own CI result isn't in this report.
- inferred: the "blocks …" line equals main's, for a braid and a dependency that live only on a branch too: `unblocksOf` is unchanged and gets the same braids and open requests. The new test expects `blocks 0001, 0002 · decide` and passes on this branch; it was not run on main.
- inferred: an ask with the change starts 22 processes in the used clone of the table.
- inferred: the `handover` count of 39 still holds on the merged code.
- Not shown: that `.braid/` caches were present before a counted run (not kept).
- Not measured: the change on the merged base in the table's setup; times; a real GitHub remote.
