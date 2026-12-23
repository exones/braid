# 0188/D A database for braid state: report

**Research: what would improve if braid kept its state in a database, local (SQLite) or shared (hosted), instead of `.braid/` files, Git record branches and T3 reads, and what would it cost?** — answered (options laid out for the user; nothing chosen)

**Answer:** braid's slow and fragile spots are real and measured, but most aren't caused by files.

- **Record writes are slow.** `braid ask` has a median of 22 s, `answer` 16 s and `note` 7 s, against 0.5 s for the local-only `edit` and `log` (R4). The writer holds a lock across a fetch and a push [S2]; inferred: writers queue behind it (where a write's time goes is an unknown below). Today a board action failed on that lock after 79 s (R4).
- **Read commands are slow.** They take 4 to 15 s on this loaded machine even with no network at all (R1).
- **The board's reads go to GitHub and T3**, which no store of braid's replaces (R2, [S7]).

The options:

- **A local SQLite index or cache** could speed up reads. It changes nothing about sharing, and the gain is not measured yet.
- **SQLite as the source of truth** speeds up writes, but it can't be shared: SQLite needs every process on one host and must not ride in a sync folder or Git [S11][S12][S13]. A Fossil-style sync would have to be built [S17].
- **A hosted store** removes the team races (numbers, routing, two acting boards) by construction. It costs an account, a new runtime dependency, offline writes [S19] and the free public audit trail.

**A leaning, labelled as one:** keep Git as the shared truth, fix the two file pains in small items, and decide on a local read index only after a prototype measures it. Decide on a hosted store only if teams beyond B's 2 to 5 people become a goal.

**Confidence in the basis:**

- High for the state map and the measured costs. They are runs here and code read at this base.
- Medium for each option's gains, which are inferred unless a run shows them. The one comparison run (R3) shows the cache file format doesn't matter.
- Low for the hosted store's real latency, which was judged from docs only.

## Frame

- **The decision it feeds:** whether braid should move any state into a database, which one, and in what order, next to 0188/B's Git-only team steps and 0188/E's designs per concern. The user decides later, with the full picture.
- **Sub-questions:**
  1. Which state exists today, who writes and reads it, how it travels between machines, and what it costs.
  2. Which pains a database would remove, and which it wouldn't.
  3. For each option: pros, cons, size, fragility, running cost, and the change for one person and for a team.
  4. For each team concern, which database designs address it, next to B's F1 and F2.
- **Candidate answers:** (a) none pays for itself: the costs are network and process starts, not storage; (b) a local SQLite index pays for reads; (c) a hosted store pays once there is a team; (d) a mix: Git for shared records, SQLite for machine-local state and an index.
- **Assumptions:**
  - A team is 2 to 5 people, each with their own machine, T3 and board, on one GitHub repository (B, E).
  - Identity is a GitHub login (E's I1).
  - No older braid version needs support (AGENTS.md).
  - The machine was loaded at 82 to 100% CPU during every run (log `Plan:`), so only large effects can be told apart.
- **0188/E's designs** (I1, O1 to O4, Q1 to Q4, N1 to N6, H1 to H5, T1 to T5, P1 to P4, R1 to R3) are cited from its merged `report.md` (`E-teams-the-options-per-concern/report.md` on the braid branch).
- **0188/C's GitHub-issues designs** are cited from its merged `report.md` (`C-external-tasks-github-issues-and-jira/report.md`), as C-T1 to C-T3 (its team table) and C-M1 (its mix A + B + C).

## Measurements

**Readiness** (one side per run set; the full table is in the log's `Plan:` entry):

| Fact | Expected | Live |
| --- | --- | --- |
| build | one CLI for every run | installed braid 0.2.0 from `306e7961`; `src/` unchanged up to `348ff14c` |
| data | the real repository | a `git clone --shared` at `348ff14c`, with the real remote-tracking refs: 178 braids, `braid-requests` 803 files and 2240 commits, `braid-inbox` 794 files, 1 `pm/` branch, 146 remote branches, 136 MB pack |
| reset | cold: `.braid/` emptied; warm: caches kept | as expected, scripted in `run/commands.sh` |
| machine | quiet | **not quiet:** CPU load 82 to 100% at every run, 27 node processes, T3, Chrome and Docker running; 24 logical CPUs; 95 GB free on C: |
| versions | | node v26.13.0, git 2.55.0.windows.3 |
| isolation | nothing written to the real `.braid/` or `~/.braid` | own home folders, T3 off, gh signed out, origin a local path; the real `.braid/` cache times compared before and after one run: unchanged |

**Results** (medians in ms, range, 5 runs each, shuffled; raw per-run values in `run/*.tsv`):

| Command | cold | warm | warm again (A/A) | git processes |
| --- | --- | --- | --- | --- |
| `braid list` | 3583 (3258-4714) | 4097 (3413-6635) | 3864 (2421-6688) | 5-6 |
| `braid requests` | 10824 (9798-13807) | 9576 (7650-10453) | 7833 (5347-13842) | 14-22 |
| `braid status 0188` | 15482 (11833-15826) | 13045 (9788-24408) | 10212 (9579-15686) | 17-18 |
| `braid check` | 10656 (8421-11082) | 6048 (5283-7222) | 7273 (4255-9643) | 8-17 |

| Probe (R2, R3) | Runs | Median | Range |
| --- | --- | --- | --- |
| `git ls-remote origin braid-requests` | 5 | 1332 | 1121-1977 |
| `git fetch --dry-run origin braid-requests` | 5 | 2364 | 1768-2544 |
| `gh pr list` | 5 | 2931 | 1914-3315 |
| JSON cache: read 5.8 MB, look up 200 keys (A, A') | 7, 7 | 61, 56 | 47-91, 47-156 |
| SQLite: the same 200 lookups | 7 | 42 | 13-100 |
| JSON cache: add 20, rewrite the file | 7 | 180 | 98-213 |
| SQLite: add 20 in one transaction | 7 | 62 | 35-1476 |

**Verdicts.** The threshold named before the runs was 20%, beyond the A/A spread.

- **Cold against warm:** can't decide for every command. The A/A medians (warm against warm again) differ by 6 to 27%. For `list`, `requests` and `status` every cold range overlaps both warm ranges. `check` cold (8421-11082) doesn't overlap the first warm run (5283-7222), but it overlaps the second (4255-9643), and its own A/A spread is 20% (6048 against 7273), the threshold itself, so the gap can't be told from the noise.
- **JSON against SQLite:** can't decide for reads and for writes, because the ranges overlap. Both sides found 200 of 200 keys.
- **What the runs do settle:**
  - A read command costs seconds and starts 5 to 22 Git processes, with no network.
  - The cache format costs tens to a couple of hundred milliseconds.
- **Measured:** wall time per fresh process, Git processes by `GIT_TRACE`.
- **Inferred:** where inside a command the time goes. 0152/J measured 0.3 to 0.9 s per Git start on this repository (D0152.2 [S6]), which fits 5 to 22 starts.

**Field data (R4, observational):** the same busy machine, many agents at once and an unknown load per command: the durations are what users met here, not a controlled measure, and a quieter machine would likely show less.

| Command (all projects, 2026-12-05 to 12-22) | n | median | p90 | max |
| --- | --- | --- | --- | --- |
| `ask` (record write) | 1101 | 22.1 s | 61.5 s | 477 s |
| `answer` | 612 | 16.1 s | 35.3 s | 99.9 s |
| `withdraw` | 172 | 16.8 s | 36.6 s | 116 s |
| `note` (inbox write) | 638 | 7.1 s | 17.4 s | 53.9 s |
| `new` | 124 | 21.4 s | 67.0 s | 172 s |
| `edit` (local file) | 310 | 0.46 s | 2.4 s | 69.8 s |
| `log` (local file) | 1983 | 0.53 s | 2.0 s | 16.2 s |

## The state map

| # | State | Where | Writers | Readers | Between machines | Measured cost |
|---|---|---|---|---|---|---|
| M1 | Briefs, reports, logs, `run/` | `braids/` on `main` and `braid/*` branches | `braid new`, `edit`, `log`, workers (`src/braids/store.ts`) | every read command, the board | Git push and PRs | Read commands 4 to 15 s (R1); local writes 0.5 s (R4) |
| M2 | Requests, lifecycle, holds, snoozes, number claims (B's F1) | `braid-requests`: 517 requests, 286 lifecycle files, 2240 commits, 135 commits on 2026-12-22 | the record writer: lock in `.braid/`, fetch, commit, push, redo up to 5 times ([S2] `gitbranch.ts:640-735`) | board each refresh, `requests`, `status` | push to `origin`; public | Writes 16 to 22 s median, p90 35 to 61 s (R4); each round trip 1.3 to 2.4 s (R2) |
| M3 | Ideas and leftovers | `braid-inbox`: 794 files, 1036 commits | same writer | `inbox`, the board | push; public | `note` 7.1 s median (R4) |
| M4 | Programme plans | `pm/<slug>`, 1 branch, 2296 commits | the PM, one writer (B row 12) | the board reads every `pm/*` | push | not measured |
| M5 | Read caches | `.braid/` of the main checkout: blob 5.8 MB, tree 3.9 MB, ancestry, done, GitHub, T3, fetch time (11 MB, 18 files) | read commands at exit ([S3] `kept.ts`), up to 30 s for GitHub and T3 | read commands | none (per machine) | 60 to 180 ms to read or rewrite (R3) |
| M6 | Machine-local board state | `.braid/`: `broke.json`, `notified.json`, `pauses.json`, `hold-delivery.json`, `reviews.json`, `t3-tidy.json`, `long-runs.json`, `resumed.json`, the `*.lock` files | the board and commands; `writeBroke` without a lock ([S4] `signals.ts:170-178`) | the board | none, by design (D0162.2: limit pauses and what a board did stay on the machine) | small files; one stray temp file (below) |
| M7 | Per-user state | `~/.braid/`: `projects.json`, `notify.json`, acting leases, `t3.json`, `trace.sqlite` (107 MB plus a 4 MB WAL) | `braid` setup commands; tracing ([S5] `db.ts`, WAL, 5 s busy timeout) | the board, `braid trace` | none | 65 trace writes lost to "database is locked" (a running counter in `trace-failures.json`, not limited to 12-05 to 12-22; the latest today) (R4) |
| M8 | Worktrees | `$BRAID_WORKTREES_DIR` per machine | `braid start`, `clean` | the board, `clean` | none (B row 14) | not measured |
| M9 | T3 threads | T3's own database | T3 | board: one `thread list` and a `show` per running thread each 30 s; `status` through a 30 s cache ([S7] `t3.ts:1-5`, [S3]) | none: each person's T3 (B rows 6, 17) | "can take a minute or more" for many threads ([S7] `t3.ts:166`); 1.6 s of `status` (D0152.2) |
| M10 | GitHub PRs and checks | GitHub | GitHub | board: one `gh pr list` per refresh; read commands through a 30 s cache | GitHub | 2.9 s per call (R2) |

## Pains, and whether a database removes them

| # | Pain | Evidence | Rows | Removed by a database? |
|---|---|---|---|---|
| P1 | Record writes take 7 to 22 s (median) and up to minutes | R4; the writer fetches and pushes inside its lock [S2] | M2, M3 | **Partly.** A local source of truth drops the network from the write path, but then the write isn't shared (S-truth below). A hosted store replaces fetch, commit, rebase and push with one transaction over the network. inferred: well under a second plus a possible cold start [S21], not measured. Writing commands also call T3 and GitHub (e.g. the thread check, B row 17), and a store doesn't remove those |
| P2 | Lock waits and lock failures | "the requests record is locked" six times today in another project; a snooze failed after 78.7 s (R4); `BRANCH_LOCK_WAIT_MS` 60 s [S2] | M2, M6 | **Only if the network leaves the locked section.** SQLite still has one writer [S11][S14], and braid's own SQLite file has lost 65 writes to "database is locked" since tracing began (R4, M7, a running counter). A database shortens the hold; it doesn't remove locking |
| P3 | Read commands take 4 to 15 s with no network | R1 | M1, M2 | **Possibly**, with a local index that answers from one file instead of 5 to 22 Git starts. inferred; needs a prototype run. The cache file format is not the cost (R3) |
| P4 | Board reads each refresh: GitHub, T3, the record fetch | [S7]; R2 | M9, M10 | **No.** GitHub and T3 are other systems. A store can cache them, as `.braid/` already does [S3], but each person's T3 must still be read by that person's board (B row 7) |
| P5 | Stray temp files and lost keys in JSON state | `broke.json.27100.tmp`, 49 bytes, 2026-11-17, in `.braid/`; `writeBroke` and `writeSent` rename without retry or lock [S4][S9] | M6 | **Yes**, SQLite commits atomically. A small fix also removes it: `renameRetry` and the lock others already use [S1][S9] |
| P6 | Merges between machines | Concurrent record writes land; only first creation of the branch can stay local (B row 3, measured) | M2, M3 | **Not a pain today.** The events merge [S6 D96]. SQLite as truth would *create* this pain (a sync to build [S17]); a hosted store replaces it with server order |
| P7 | Queries (by person, open requests asked of X) | Every board reads everything and filters in memory (B's store list); 517 requests | M2 | **Yes, but small at this size.** inferred: a few hundred JSON files parse in milliseconds (R3's scale) |
| P8 | Same braid number from two people | B row 1 (measured) | M1, M2 | **Hosted store: yes** (a counter). **Local SQLite: no.** B's F1 does it on Git |
| P9 | Two acting boards, cross-noise (B rows 7, 11) | B (inferred) | M9, M6 | **Hosted store with change notification: yes.** E's T1 does it with no data |

Not a pain, and a database would lose it: the record branch is a free, public, reviewable audit trail with history ([S6] D96), readable offline and from any clone.

## The options

Sizes follow E's scale: **S** one braid of a day or two; **M** several strands or two areas; **L** several braids or a format every reader parses. inferred unless a row says otherwise.

### O-A Files and Git, as today (with the small fixes)

- **Pros:**
  - Nothing new to run.
  - Public history for free ([S6] D96).
  - Offline writes queue on the local branch.
  - Concurrent writers measured to land (B rows 3, 4).
  - No runtime dependency ([S8]).
- **Cons:**
  - P1 to P3 stay.
  - Team races need B's F1 to F4 and E's designs.
- **Build:** the fixes are S:
  - `writeBroke` and `writeSent` through `renameRetry` and a lock (P5).
  - B's F2 (H1).
  - B's F1 (N2, M).
- **Fragility:**
  - A lock held across a push (P2).
  - The first creation of a record branch (B row 3).
  - Being behind means one fetch (B row 8, fixed by F2).
- **Running cost:** none beyond today.
- **One person:** as today. **A team:** B's path; per-person routing needs E's I1 + O3 + Q3.

### O-B A local SQLite index or cache (Git stays the truth)

- **What it is:** one SQLite file per machine (`.braid/index.sqlite` or in `~/.braid`). It holds what reads need: briefs per branch head, request and lifecycle events per record commit. It is rebuilt from Git when missing or when a head moves, like git-bug's "SQLite index in `.git/git-bug`" [S18].
- **Pros:**
  - Targets P3, the one measured local cost.
  - No new dependency: `node:sqlite` is built in [S10], and braid already uses it [S5].
  - It can be deleted at any time: Git still holds everything.
  - Sharing doesn't change.
- **Cons:**
  - The gain is unproven. R3 shows the cache format doesn't matter, so any gain must come from fewer Git starts. inferred.
  - It is one more cache to keep right.
  - `node:sqlite` is "Release candidate", not "Stable" [S10].
  - It is synchronous [S10], so the board would use it off the request path, as it does Git.
- **Build:** M. It touches the read path of `store.ts`, `branches.ts`, `requests.ts` and the board's `inputs.ts`, plus a rebuild step.
- **Fragility:**
  - A stale index shows old data until the next rebuild. Keying on object ids, as `kept.ts` does, avoids staleness [S3].
  - Lock contention like M7's if many processes write it. inferred: keep writes to one rebuild at a time.
  - Never on a network or synced folder [S11][S13].
- **Running cost:** none (local file; tens of MB inferred from M5's 11 MB).
- **One person:** faster reads if the prototype shows it. **A team:** nothing changes; each machine indexes its own fetch.

### O-C SQLite as the source of truth

Two scopes, which differ a lot:

- **C1, machine-local state only (M5, M6):** `.braid/` JSON files become tables in one local database.
  - **Pros:**
    - Atomic writes (P5).
    - One lock instead of many files.
    - Queryable.
  - **Cons:**
    - P5 has a smaller fix (O-A).
    - Data braid already wrote must still load (AGENTS.md, upgrade): an import step.
    - One more `database is locked` path, like M7's 65 losses (R4: a running counter since tracing began, not a count for one period).
  - **Build:** M. It touches the ten or so writers listed in M6.
  - **Fragility:** single writer [S11]; a 5 s busy timeout already loses trace writes under load (R4).
  - **Running cost:** none.
  - **One person:** fewer odd files; no speed change at these sizes (R3). **A team:** nothing changes (machine-local by design).
- **C2, records too (M2, M3):** requests, lifecycle, holds and ideas move into a local database, and Git stops carrying them.
  - **Pros:** writes become local and fast (P1, inferred: R4's `edit` 0.5 s stands for a local write).
  - **Cons:**
    - Nothing is shared any more. SQLite must not be shared over a network filesystem or copied while open [S11][S12][S13], so sharing needs a sync protocol: Fossil's hash-named artifacts and push/pull [S17], or Beads' Dolt history on a Git ref [S15].
    - The public audit trail is lost unless it is exported.
  - **Build:** L to XL (the record format, every reader, a sync, an import).
  - **Fragility:**
    - Two machines diverge until synced, which is P6 created.
    - Beads' engine is pinned, and a version changed its merges [S15].
  - **Running cost:** none in money; the sync is upkeep.
  - **One person:** faster writes; a second machine sees nothing until sync. **A team:** worse than today without the sync.

### O-D A shared hosted store

- **What it is:** a hosted SQLite (Turso/libSQL with embedded replicas [S19]) or Postgres (Neon [S21]), or a small service of braid's own. Numbers, requests, holds, owners and a thread registry live there; boards read and subscribe.
- **Pros:**
  - The team races go by construction: a counter for numbers (P8, B row 1), queries by person (P7), one writer of record instead of push races.
  - Change notification instead of polling (P9, B's store list).
  - Turso's replica reads locally and reads its own writes at once [S19].
  - Free tiers fit braid's size easily: 803 record files against 10 M rows written a month [S20]; 1 GB [S21].
- **Cons:**
  - An account per team, and a secret on every machine (via the keyring, as T3's token is [S6] D123, inferred).
  - A new runtime dependency (`@libsql/client` or a Postgres driver [S22]). That is an "ask me" dependency in the steady preset.
  - Writes need the network: Turso sends them to the primary, not the local file [S19].
  - A cold start after 5 idle minutes on Neon's free plan [S21].
  - The public audit trail is gone unless exported.
  - braid becomes a service to reach, not a CLI on Git.
- **Build:** L to XL. A store interface behind every record reader and writer (B's option 4), an import of the record branches, offline queueing, auth, and the board's subscription.
- **Fragility:**
  - Offline: writes fail or queue (not stated for Turso beyond `offline` [S19]).
  - A provider outage or price change stops every board. The free plan's compute "suspends" [S21].
  - One person being behind is solved by the store (it is the one truth). A person who can't reach it is cut off, which today's offline Git writes avoid ([S6] D96).
- **Running cost:** free to about $5 a month at this size [S20][S21]; an account and a sign-in per person; upkeep of a schema with migrations.
- **One person:** slower setup (an account), likely faster writes (inferred), and offline loss. **A team:** the cleanest fix for B rows 1, 5 to 8 and 11.

### Mixes

- **X1 = O-A + O-B (+ C1):** Git for everything shared, a local SQLite index for reads, and optionally machine-local state in SQLite. git-bug's shape [S18].
  - Size: M plus S fixes.
  - Keeps every property of today.
  - Targets P3 and P5.
  - Leaves P1, P2 and P8 to B's Git steps.
- **X2 = Git records + a hosted coordination store:** only what races goes to a store (number counter, owner and routing, thread registry, change feed); requests and history stay on Git as the audit.
  - Size: L.
  - Two sources to keep consistent, so reads must say which wins. inferred.
  - E's "one owner reader, many back ends" fits here.
- **X3 = a versioned database synced through Git** (Beads with Dolt [S15]):
  - Size: L to XL, and an engine binary to install.
  - It keeps offline writes and history, and replaces JSON merges with cell merges, which can now conflict [S15].

### Follow-up braids per option

| Option | Follow-up | Size |
|---|---|---|
| O-A | `writeBroke` and `writeSent` through `renameRetry` under a lock (P5); B's F2 (holds after a fetch) and F1 (claim numbers); release the record lock before the push where the writer can, or retry it (P2): first a spike on where the lock time goes | S, S, M, S spike |
| O-B | A spike first: a prototype index for `list`, `status` and `requests`, measured against R1 with an A/A on a quiet machine. Then, only if the spike shows a clear gain, the index behind the read path | S spike, then M |
| O-C1 | Machine-local `.braid/` state in one SQLite file, with an import of today's files | M |
| O-C2 | Not proposed without a sync design: a spike on Fossil-style or Dolt-style sync first | spike M, then L-XL |
| O-D | A spike on the store interface and offline queueing against Turso and Postgres (free tiers, no accounts until the user agrees); then the store behind B's F1 and E's owner reader; then the board's subscription | M spike, then L to XL |
| X1 | O-A's fixes, then O-B's spike, then C1 | as above |
| X2 | E's I1 and the owner reader on Git first, then the coordination store behind it | S to M, then L |

## Teams: designs per concern

Columns: **Git-only** is B's F1 and F2 plus E's recorded designs. **Index** is O-B, **Local truth** is O-C, **Hosted** is O-D, **Mix X2** is a hosted coordination store with requests on Git. Every cell cites its source.

| Concern | Git-only (B F1, F2; E) | Index (O-B) | Local truth (O-C) | Hosted (O-D) | Mix X2 |
|---|---|---|---|---|---|
| Numbering | F1 = E's N2: a claim file through the fetch-and-redo writer, M; offline: claim later and maybe collide (E N2) | none: each machine indexes its own fetch (P8) | worse: two local counters never meet without a sync [S17] | a counter in the store (E N6 for D); offline: no new numbers [S19]; L | the counter in the store; briefs stay on Git |
| Requests and questions | E's Q2 or Q3 on the record: `to: user:<login>` or routing by owner at read, M | faster panel reads (P3, inferred); no routing change | not shared, so others can't see or answer | query "open, asked of X" (B's store list; E Q4), with change notification | routing reads the store's owner; request files stay the audit |
| Holds | F2 = E's H1: fetch before reading, S; E's H2/H3 scoped Hold all, M | none | a hold no other machine sees: unsafe (B row 8 worse) | a row read live; scoping by owner (E H5) | holds stay on Git (H1, H2) or move: either works |
| Ownership | E's O3 owner record on `braid-requests`, M; O1 derived from T3, S | faster owner reads | not shared | owner column (E O4); reassign in one write | the store holds owners; E's one owner reader falls back to O2/O1 |
| Boards and T3 per person | E's T1 (act only for my T3's threads), M; T2 thread registry on the record, M | none for T3 (P4) | none | a thread registry plus change feed (B's store list; E T5): one board acts per thread by construction | the registry in the store |
| Notifications | E's P1 (push what my view shows), S after routing | none | none | store notifications (E P4); still needs ntfy or similar per person (inferred) | as Git-only, fed by the store's routing |
| Pacing | already per person (B row 9; E R1); thresholds override, S (B F5) | none | readings stay local: right (D0162.2) | E's R3: share readings only in a private store | as Git-only |
| Identity | E's I1 GitHub login, S | none | none | the store's own users, plus a mapping to logins | I1 for records, the store's auth for writes |
| **Per-person requests** ("if I took the implementation, it's me who answers and not the team") | holds with E's O3 + Q3: open questions follow the owner through a hand-over; O2 + Q2 holds for new requests only (E, per-person table) | doesn't change who gets a question | can't hold: other people's questions aren't visible at all, nor are mine to them | holds by query (`to` = owner, E Q4), at the cost of the store being reachable | holds: routing by the store's owner, history on Git |

Pros, cons, size, fragility and running cost per column are in "The options" above (O-A for Git-only, O-B, O-C, O-D, X2).

**How each design keeps requests per person:**

- **Git-only** keeps it once braid knows an owner and `routeOf` stops sending everything not `to: pm` to "the user" (E, citing `pm.ts:68-69`).
- **Hosted** keeps it the same way, with the owner in the store.
- **Index** neither helps nor hurts.
- **Local truth** breaks it.

**Why GitHub issues (0188/C) are not a column here.** The table compares stores of braid's own state. C's designs are of two kinds:
- **C-T1 (issues as a shared view) and C-T2 (the assignee is the owner)** keep requests, holds and history on `braid-requests` (C, team table). They are a source of ownership, not a store. C-T2 can feed any column's owner: in Git-only through E's one owner reader, in Hosted beside the store's owner column. C-T2 keeps requests per person through the assignee, at one assignee read per ask (C, the per-person row).
- **C-T3 (issues as the store)** is the only one that would replace a database. C rates it the costliest and most fragile: every write online, comment rate limits, questions as flat comments, every id renumbered. C also says it "moves ids, ownership and questions out of git's audit trail", which "conflicts with what B and 0188/D require of a store" (C, "What the table shows"). C's finding that issue numbers fail as braid numbers (issues and PRs share one sequence; a GitHub write per `braid new`) also rules issues out as the number counter, which leaves numbering to F1 on Git or a counter in a hosted store.

So issues sit beside any column as a view or an owner source (C's leaning: F1 + F2 first, then C-T1 or C-T2), not as a store option of their own.

## Against, unknowns, searched

- **Against the leaning:**
  - If the board's slowness the user feels is mostly the record writes (P1), a hosted store would help more than any Git fix. Its write latency was not measured here because no account was created. inferred only.
  - If teams are the near goal, every Git-only step (F1, E's O3/Q3) is work a store would replace. E's "one owner reader" keeps that replacement cheap.
  - Candidate (a), "none pays", rests on R3 and on P4 being outside braid. It would fall if the O-B spike shows reads dropping from seconds to under a second.
- **Unknowns, and what would settle each:**
  - Where a record write's 16 to 22 s go: the lock wait, the fetch, the push, T3 and GitHub calls. A timed breakdown of one `braid ask` on a quiet machine would settle it.
  - A local index's real gain: the O-B spike.
  - A hosted store's write latency and offline behaviour: a spike with a free account, only with the user's go.
  - Whether the load (82 to 100% CPU) inflates R1 by a lot: a rerun on a quiet machine.
- **Searched:**
  - braid's code: every "Start here" file, `rg` for each `.braid/` file name, for `process.pid}.tmp`, `REFRESH_MS`, `fetchBranch` and `thread list`.
  - `docs/decisions.md` for storage, SQLite, record and audit.
  - `package.json` dependencies.
  - The machine's `.braid/` listing, `~/.braid/trace.sqlite` (read only), the board log, `trace-failures.json`, and `git log` and `ls-tree` of the record branches.
  - External: Node's `node:sqlite`, four SQLite pages, Beads, Fossil (two pages), git-bug, Turso (three pages), Neon.
  - Set aside: Supabase, PlanetScale, Cloudflare D1 and Dolt's own docs (not read; see `sources.md`).
- **Sources:** `sources.md` in this folder: R1 to R4 and S1 to S22, plus B's and E's.

Decisions: none (research only; the user decides).
For later items:
- `writeBroke` (`src/board/signals.ts:170-178`) and `writeSent` (`src/notify/notifier.ts:52-56`) rename without `renameRetry` and without a lock. A small fix item could go to the inbox now.
- A timed breakdown of one record write would tell whether P1 is the lock, the network or T3. It should come before any store decision.
- `run/commands.sh` is reusable for the O-B spike. It isolates the home folders and takes `node.exe` by path, because the Volta shim fails under an isolated `LOCALAPPDATA`.
Needs the user: none for this strand. For the braid's summary, the user's choice is whether to queue O-A's fixes, whether to run the O-B spike, and whether a hosted store is worth a spike with a free account.

## Impact

- data: `braids/0188-release-readiness-what-users-will-hit/D-a-database-for-braid-state/` only (report.md, sources.md, run/, the log). The real `.braid/` and `~/.braid` were only read (`trace.sqlite` opened `readOnly: true`); the runs used a throwaway clone and home folders, since removed. A copy of `blob-cache.json` was made in a scratch folder for R3.
- docs: none edited (research only).

## Verified

- Read command costs, cold, warm and A/A: `run/commands.tsv` (60 runs, all exit 0), summarized by `node run/summarize.mjs run/commands.tsv command,variant ms`; log `Measured:` 2026-12-22.
- Git processes per command: `run/commands-procs.txt`.
- Network round trips: `run/network.tsv` (15 runs, all exit 0); log `Measured:`.
- JSON against SQLite: `run/cache.tsv`. Both sides found 200 of 200 keys, so the check compared something. Log `Measured:`.
- Field durations, the board's lock failures and the trace's "database is locked" count: log `Measured:` (R4), from read-only queries of `~/.braid/trace.sqlite` and reads of the board log.
- The stray temp file's writer: log `Found:`, `src/board/signals.ts:170-178`.
- The real `.braid/` is untouched by the runs: its cache files' times, compared before and after one clone run, didn't change (log `Fixed:` context). A write at 16:31 came from another agent's command while my runs were failing at exit 126.
- braid's `src/` is the same in the installed CLI and at `348ff14c`: `git log --oneline 306e7961..348ff14c -- src` lists 0 commits.
- The gate: `braid check --changed origin/braid/0188-release-readiness-what-users-will-hit` exit 0, "braids OK: 178 braids, 329 strands" (plus the standing warning about the shipped preset `free`, not from this change).
- The diff touches only this strand's folder: `git diff --stat origin/braid/0188-release-readiness-what-users-will-hit...HEAD`.

## Assumed or not checked

- inferred: where a read command's time goes (Git starts and brief parsing), from D0152.2's measurements and the process counts; no profile was taken.
- inferred: every option's gain (O-B reads, O-C2 and O-D writes), sizes and fragility notes not citing a run or source.
- inferred: a hosted store's write latency ("well under a second plus a cold start"); no account was created.
- inferred: lost keys in `broke.json` from two concurrent writers; not reproduced.
- inferred: that the field durations (R4) are dominated by the record write; R4 gives totals only.
- assumed: the machine's load affected both sides of each comparison alike (interleaved, shuffled); a quiet-machine rerun was not possible.
