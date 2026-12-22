# 0078/I report

## What changed

- `docs/decisions.md`: D101 and D121 no longer end with sentences quoting wording that is now only in the history. D91 no longer says `braid wait` keeps its flags (the old sentence is already in D91's former wording). New rows for decisions 0078 took and hadn't recorded:
  - D0078.2: `braid wait --once`, and the end at the first failed check (C).
  - D0078.3: a live writer keeps its lock, and a moving queue isn't given up on (J, K, L).
  - D0078.4: the release guard runs in the full gate only; the harnesses are Pester suites (A, B).
  - D0078.5: the board page keeps itself live (O).
  - D0078.6: a merges push that only shrank is quiet (G).
- `docs/decisions-history.md`: a dated log line for each new row, for the three reworded rows and for D46 and D53 (0078/N), which had none.
- `docs/braids-format.md`: a writer waiting for the inbox or requests lock gives up only when the lock hasn't changed hands for 60 s.
- `docs/roadmap.md`: a status line for 0078.
- `README.md`: the docs table lists the decision history.

## Why

The strands updated their own docs as they went. What was left was the decisions record, the roadmap, the history's missing link and the record lock's wait.

## Docs from BRAID.md `docs`

Each was checked against the strand reports and the braid's diff against `main`.

| Doc | Result |
| --- | --- |
| `README.md` | updated (docs table) |
| `docs/getting-started.md` | unchanged (F and R covered it) |
| `docs/cli.md` | unchanged (C, D, F and R covered it) |
| `docs/board.md` | unchanged (G, N, O and R covered it) |
| `docs/autonomy.md` | unchanged (D covered it) |
| Help text (`src/cli.ts`, usage lines) | unchanged (C, D and R covered it; product code is out of scope) |
| `docs/development.md` | unchanged: the quick gate already reads "several minutes", not "about 20 seconds" |
| `docs/decisions.md` | updated |
| `docs/braids-format.md` | updated |
| `docs/roadmap.md` | updated |
| `docs/npm-distribution.md` | unchanged (B covered it) |

`docs/decisions-history.md`, which isn't in that list, is updated too. Its dated 2026-11-05 line still says "about 20 s", which was true then.

## Validation

- Docs gate (links, anchors, tracked text): passed (`frozen=1`).
- Gate (`npm run verify`, run through `braid gate`, Windows): exit 0; 956 tests, 955 passed, 1 skipped, 0 failed.

## Open

`origin/main` has #399 (55ae6cfc), which the braid branch doesn't have yet. It touches `docs/cli.md` and `src/cli.ts`, so the final PR has to take it, as 0078/Q noted. This PR doesn't edit either file.

For later items:
- `AGENTS.md` still says the older hand-written fixtures under `test/fixtures/` stay until converted; none are left (leftover 2026-11-26-dt4j, needs the user).
- `BRAID.md` `docs.internal` could list `docs/decisions-history.md` next to `docs/decisions.md` (needs the user).

Needs the user: none
