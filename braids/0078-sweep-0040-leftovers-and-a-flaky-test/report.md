Braid 0078 (programme pm/autonomous-dev-machine, row P15) swept the 0040 leftovers and the entries routed to it, fixed the tests that harmed the repository or failed by chance, and split the decisions record. 18 strands merged into the braid branch, each reviewed independently (from 2026-11-28 on Claude Sonnet 5.5, at the user's request, while Cursor's usage is out) and merged by the coordinator under the `free` preset with the PM-run exceptions. Five fixes went to main early as their own PRs: #335 (J and K), #384 (L), #395 (O) and #398 (P).

What changed, by strand:

- **Gate and tests.** A: the docs-gate, install-policy and node-toolchain harnesses are Pester suites; the CR and trailing-whitespace check is a short `git grep`. B: the 685-line release guard is a 276-line Pester suite in `verify:full`, with a negative test per property. E: the help-command test runs in a temporary repository and `src/cli.ts` runs `main` only as the entry point; the done-merge log-name test ignores the date.
- **The request record's lock.** J: a waiter waits as long as the lock keeps changing hands. K: a token in each lock and a test clock make the queue test timing-free. L: a live holder refreshes its lock, release deletes only our own lock, and a writer that lost its lock writes nothing.
- **CLI.** C: `braid wait --once`, and exit 1 when a failure is already visible; `pause --window` docs match its refusal; `notify send` sequence id and help. D: recaps list decisions first; `braid autonomy` and `braid decisions` take a strand id; `--since` takes a time; the preset is read from the PR's base. P: request codes always hold a letter, so a bare code never reads as a braid number.
- **Shims.** F: the requests.json carry-over, the `braid done` alias and the pre-0053 worktree folder are gone (the data case decided by the PM: remove both); old headings and import-backlog stay, still in use.
- **Board.** G: a merges push that only shrank is quiet; lane rule 1 matches the card. N: a strand parked behind a sibling reads "Waiting on <id>", not stalled. O: the board page reopens a dropped stream, refreshes on return and shows a stale marker. R: `braid board service stop|start`, and `Install-Skills.ps1` stops the board, installs, then starts it, never on a half-built install.
- **Docs.** H: `docs/decisions.md` holds the 109 current rules with the `D<braid>.<n>` scheme; `docs/decisions-history.md` holds the rest. I: the docs as a whole, D0078.1 to D0078.6.
- **Merges of main.** M and Q merged main into the braid branch twice, resolving conflicts with 0060, 0072, 0074, 0077 and 0082; the final merge (24f8110, #399) had one test-header conflict.

Taken from the inbox, and what became of each: es8z (E), 6ce8 (E), l7dw's shim and gate parts (A, B, F; `fresh` went to P24 by the PM's decision), diq9 (D; `braid help` and braids-format already mentioned `Decided:` entries), w5cd (1), (3), (4) (D; (1) only partly, see Open), w5cd (2) (out of scope: a skill change, left as leftover 2026-11-25-3l8r), gj9u (H), t7ap (C), hjof (F: the carry-over is gone), 5vky (C: the refusal stays and the docs say so), uanu (C, G), cbe9 (G), cft5 (G: the docs were wrong, not the card), mchu (C), vwv0's decisions part (H), 2hkx (J, K), skgh (L), vd3y (P), n6qp (N), 9dir (R), and the user's phone board bug (O).

Validation: every strand PR had green `verify` on Ubuntu and Windows and an independent review with nothing blocking at its merged head; the braid branch is green at e7eaf1a; the final PR's CI is the check for the last merge of main.

Decisions: the user's and the PM's answers are listed by `braid decisions 0078` (the plan approval q-nnx1, the data case jolly-cactus-6rep, the early merges of #384, #395 and #398, the scope additions N, O, R, and reviews on Sonnet 5.5 until 2026-12-03); the coordinator's own are the `Decided:` entries in the braid log.

Open:
- w5cd (1) is only partly closed: a story's or a final PR's own brief can still set the preset it is judged by (leftover 2026-11-26-1m84).
- Not yet run against the real board: `braid board service stop|start` and the update sequence (R), the page's recovery on a real phone (O), the quiet merges push on a phone (G).
- Leftovers captured along the way are in the inbox, from 0078 and its reviews; three need the user: the AGENTS.md sentence on harnesses (2026-11-26-dt4j), BRAID.md `docs.internal` and the history file (2026-11-28-jbsh), and shortening the decision rows (2026-11-28-cnhf).

For later items: none beyond the leftovers.
Needs the user: none
