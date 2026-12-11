---
id: '0152'
title: "braid read commands answer in under a second"
status: Outline
labels: ["kind:goal"]
dependencies: []
related: ['0151']
delivery: epic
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

## Open, for the plan (to settle with the user)

- May a read command show GitHub data up to about 30 s old (a short cache in `.braid/`, with a `--fresh` flag), instead of reading GitHub fresh every call? The PM recommends yes.
- Is the board service, which already runs and reads the same data, in scope as a warm cache the CLI asks first (falling back to reading itself)? The PM recommends deciding after the batching strands, once the baseline shows what is left.

## Completion

- [ ] A benchmark of the commands above exists, runs repeatably and is kept
  Proof: the benchmark's before and after tables in the final report.
- [ ] Every read command above answers in under 1 s on this repository, the median under 0.3 s
  Proof: the benchmark's after table on this repository and on the large project's copy.
- [ ] Output unchanged
  Proof: old-against-new output comparison for each command on both repositories.
- [ ] report.md written: what changed, before and after, Verified, Assumed or not checked
  Proof: report.md in the final PR.
