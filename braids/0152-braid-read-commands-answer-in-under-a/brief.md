---
id: '0152'
title: "braid read commands answer in under a second"
status: In Progress
labels: ["kind:goal"]
dependencies: []
related: ['0151']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). The user, 2026-12-11, after a tool-call breakdown of T3 Code on their machine gave braid a median of 11.9 s per call (git 5.8 s, gh 6.4 s): "maybe we should come up with a braid to make the braid CLI faster, like ten times or something like this. Let's imagine something bold as a goal", then: "yes, I agreed to start a new braid with that, especially knowing that we can drastically improve."

Bold goal: every braid read command answers in under 1 s on Windows on the project's own repository, and most in under 0.3 s. The commands agents call most come first: `view`, `check`, `status`, `list`, `inbox`, `requests`, `autonomy`, `decisions`, `log`, `facts`, `limits`; then the writing commands' read part (`launch`, `ask`, `answer`, `accept`, `forward`, `note`), then `clean`'s dry run (over 5 minutes in agento on 2026-12-11).

## Measured on 2026-12-11 (Windows, this repository, braid at ba64e697)

| Command | Time | git processes | T3 median |
|---|---|---|---|
| `help`, `--version`, `limits`, `decisions` | 0.5 s | 0 | 3–7 s |
| `check` | 4 s | 26 | 10 s |
| `view 0150` | 3.7 s | 8 | 8 s |
| `requests` | 13 s | 41 | 33 s |
| `status 0150` | 27 s | 369 (166 `log`, 165 `show`) | 73 s |
| `inbox --no-fetch` | 31 s | 502 (499 `cat-file blob`) | 24 s |
| `list` | 44 s | 507 (500 `cat-file blob`) | 19 s |

Causes found so far:
- One git process per object. A git start costs about 80 ms on Windows. `list` and `inbox` read the ~500 leftover and idea files of `braid-inbox` one `git cat-file blob` at a time; one `git cat-file --batch` reads the same 500 objects in 0.27 s. `status <n>` runs one `git log` and one `git show` per something (about 165 each).
- GitHub calls through `gh`, one at a time, about 0.7 s each: with `gh` off the PATH, `view` drops from 3.7 s to 1.3 s and `requests` from 13 s to 4.2 s.
- The floor: node starts in 0.2 s, braid's `--version` takes 0.5 s.
- T3's numbers include machine load and chained commands; the ones above are single runs on a quiet machine.

## Already decided

- A baseline comes first: a repeatable benchmark of the commands above on this repository and on a read-only copy of a large project, kept so speed can't quietly regress (in CI or as a gate script; the coordinator proposes which). Measure with the braid-experimenter skill's discipline (quiet machine, noise measured first).
- Output and behaviour stay the same: a faster command prints what it printed before. Equivalence is checked by comparing outputs old against new on the same repository.
- Strand plan is the coordinator's; the user reviews the plan (the user shaped this goal).
- Kept benchmark, proposed by the coordinator (0152/A): a timing script run by hand on Windows, which every strand runs for its before and after table, plus a process-count budget test in CI (the number of `git` processes per command on a generated fixture). Timing in CI would be flaky on shared runners; process counts are exact and are the main cause.
- "A read-only copy of a large project" is a generated fixture about three times this repository's size (0152/A), rebuilt from a seed: no private data, usable in CI. The benchmark also takes any repository path.
- The floor matters: node starts in 0.2 s and braid's `--version` takes 0.5 s, so the 0.3 s median needs 0152/B (load only the command that runs) as much as the git batching.
- Merges and acceptance always read GitHub fresh, never a cache (0152/E).
- Related to 0151 (strand ids go past Z: AA to ZZ, a fast-lane story into `main`): it changes the strand-letter patterns in `src/braids` (`numbers.ts`, `branches.ts`, `store.ts`, `brief.ts` and others). 0151 merges into `main` first; `main` is merged into this braid branch before any strand that touches those files (0152/C, D, F); 0152/A and B don't touch them.

## Settled with the user at the plan (2026-12-11, request funny-parrot-6rsm)

- Read commands may show GitHub data up to about 30 s old (a short cache in `.braid/`, with a `--fresh` flag); merges and acceptance read fresh (0152/E).
- The board service as a warm cache the CLI asks first is decided after 0152/F, on its after table: dropped by the user on 2026-12-12 (request cheerful-rocket-0ghv); 0152/G was removed.
- The large project is the generated fixture of 0152/A.

## Completion

- [x] A benchmark of the commands above exists, runs repeatably and is kept
  Proof: the benchmark's before and after tables in the final report.
- [x] Every read command above answers in under 1 s on this repository, the median under 0.3 s; closed on the numbers of 2026-12-12 by the user (request cheerful-rocket-0ghv): `requests` on the large fixture at 1.28 s and the median at about 0.4 s are accepted. Except these exemptions the user set on 2026-12-12 (request bumpy-blanket-8uie): `facts` (agents run it before a merge, never by default, and it reads GitHub fresh) and `status` (accepted at about 1.2 s warm, up to 3.7 s on this repository; its main cost is T3 thread reads, not braid's to fix); and, set on 2026-12-12 (request sleepy-cloud-fuz7), `accept` (exempt like `facts`: it decides merges and reads GitHub fresh) and `clean`'s dry run (accepted at about 1.5 s, from about 125 s)
  Proof: the benchmark's after table on this repository and on the large project's copy.
- [x] Output unchanged
  Proof: old-against-new output comparison for each command on both repositories.
- [x] report.md written: what changed, before and after, Verified, Assumed or not checked
  Proof: report.md in the final PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
