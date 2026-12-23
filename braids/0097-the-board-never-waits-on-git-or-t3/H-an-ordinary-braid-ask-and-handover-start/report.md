# 0097/H: an ordinary braid ask and handover start fewer git processes

## What changed

- The write that opens a request now hands `braid ask` and `braid handover` the record as it saw it (`openRequest`'s `peek`): the open requests, the lifecycle and the snoozes. The "blocks …" line and handover's recap no longer read `braid-requests` a second time, 3 `git` processes less each.
- A write's view of a record branch keeps what `readMany` read, so the peek and the write share one `git cat-file`.
- The "blocks …" line leaves out the requests that the write itself replaced. The recap takes the record from before the write, which differs only in requests without an answer.
- No read of the braid or plan branches repeats in either trace, so none is cut.

## Counts

**The targets (ask at most 18, handover at most 23) are not reached.** The two sides did not run in the same setup.

Every `git` process (`GIT_TRACE2_EVENT`, git's own children included) in a used clone of this repository, on one Windows machine, `run/measure.ps1`, raw rows in `run/counts.csv`:

| Command | main `1973dc6a3` | braid branch `8d89f3d7` | with the change, before the merge of the new base |
| --- | --- | --- | --- |
| `ask --kind decision` | 28 (1 run) | 25 (1 run) | not counted; 22 expected (25 less the 3 record reads) |
| `handover` | 46 (3 runs) | 42 (1 run) | 39 (1 run) |

The user stopped local tests and measurements on 2026-12-23, so the script did not run on the final code. There, `test/ask-handover-processes.test.ts` is the measurement, in CI, on a small generated project: it pins the processes braid itself starts, 10 for the ask and 20 for the handover, and prints the count with git's children as a diagnostic in the CI log. These numbers can't be set against the table: another project, and the pins leave out git's and `gh`'s own processes.

What is left:

- `ask`: one record write is 17 processes against a local remote (about 6 of them on the remote's side), then `gh`'s own 2 and the braid and plan branches for the "blocks …" line. The write alone nearly fills the target of 18.
- `handover`: the write's 17, the recap's fetch of the PR's branches, its five diffs and reads at the head, the lookup of the item on the braid branches from a `main` checkout, and the inbox count for "Sweep due". The write and the recap's own reads are more than 23.

Readiness of the local runs: both sides from one seed (main `1973dc6a3`), a local bare remote, a fresh home folder per run, T3 off `PATH`, a dummy `gh` token (handover: a stand-in `gh`), Node 26.13.0, git 2.55.0; CPU load 77 to 99 %, so no times are compared. A first version of the script counted two of its own `git` calls inside handover's trace; `run/counts.csv` has the corrected rows.

## Open

- The braid branch (with 0097/L) is merged in. Three files conflicted, docs only: `docs/board.md` takes the braid branch's two sentences on the head-branch lookup, which contain ours and add 0097/L's rules; `docs/cli.md` keeps both sides' changes to the `braid accept` row; `docs/decisions-history.md` keeps both new entries. No code conflicted.
- The braid branch doesn't have `cdd8143e` (`main` with 0194/B) as an ancestor, so this PR still brings it.
- By reading the merged code: the "blocks …" line and the recap still take the record the write saw, and nothing merged adds a `git` process to `ask` or `handover` (the braid branch changes only the async runner of the reads they use), so the pins should fit.
- CI has not run yet. The pins of the new test and the lowered `braid ask` budget (13 to 10) are reasoned from the traces, not run: a mismatch prints the processes it saw.
- Completion box 1's proof asks for three runs of each side with the script. That can't be met while local measurements are stopped: the coordinator decides.

## For later items

- `braid next` (101 processes in 0097/C's fresh clone) and `braid wait <n> --for pm` (31) read far more than they print.
- The remaining cost of `ask` is the record write itself.

Needs the user: none

## Docs

- Unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, the CLI's help, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md: no command, option, output or record format changed.

## Impact

- components, shared functions: `BranchView.readMany` under the blocking driver keeps the texts it read for the view's life (every record-branch write uses it; a blob's text never changes). `viewAll` is now exported; `viewLifecycle` is new; `recapCommand` takes optional `requests` (`braid recap` passes none). The `peek` of `openRequest` is used only by `ask` and `handover` (`rg "openRequest\(" src`).
- components: `braid ask` and `braid handover` print the same text from the record before the write.

## Verified

- Local counts: `run/counts.csv`; log entry of 2026-12-23, `Measured:`.
- Type check: `npm run typecheck`, exit 0, after the merge of the braid branch.

## Assumed or not checked

- assumed: no test has run on this code. The user stopped local tests on 2026-12-23, and the local gate did not run; CI's full suite is the check.
- inferred: the "blocks …" line equals main's, for a braid and a dependency that live only on a branch too: `unblocksOf` is unchanged and gets the same braids and open requests. The new test expects `blocks 0001, 0002 · decide`; it was not run on main.
- inferred: an ask with the change starts 22 processes in the used clone of the table.
- Not measured: the change on the merged base in the table's setup; times; a real GitHub remote.
