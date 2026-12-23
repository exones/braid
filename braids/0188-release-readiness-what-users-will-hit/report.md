# 0188 Release readiness: what users will hit, teams, external tasks, a database: report

This is a research braid. It built nothing, and it changed nothing in docs/ or the roadmap. It is a summary of five strand reports, each in its own folder with its sources: [A](A-in-the-wild-what-is-missing-and-the/report.md) (In the wild), [B](B-teams-on-one-project/report.md) (Teams on one project), [C](C-external-tasks-github-issues-and-jira/report.md) (External tasks: GitHub issues and Jira), [D](D-a-database-for-braid-state/report.md) (A database for braid state) and [E](E-teams-the-options-per-concern/report.md) (Teams: the options per concern). Each line below names the strand and the section, row or option it comes from.

Following the user's request (2026-12-22, via the PM), every topic is laid out as options for the user to decide. A *leaning* is labelled as one and is not a decision. For teams, requests stay per person: whoever took a braid answers its questions, not the team.

## The short answer

- **In the wild (A).** A stranger is very likely (80 to 95%) to need help before their first braid runs (A, Answer). Six things stop them: braid isn't on npm in its current form; the install path needs a 207 MB clone and PowerShell 7.6; nothing says to install T3 ≥ 0.1.2 and sign in to a provider, or what goes in `BRAID.md`'s `models`; the `BRAID.md` template passes `braid check` with placeholders; several error messages point the wrong way; and nothing says a running board is needed (A, Answer and rows 1 to 8).
- **Teams (B, E, C, D).** braid's shared Git records already survive two writers. What breaks is everything that assumes one person: duplicate braid numbers, every request addressed to "the user", Hold all stopping everyone, and other people's PM questions reaching you (B, Answer). Every team design needs the same two things to keep requests per person: a known owner per braid, and `routeOf` no longer sending everything that isn't `to: pm` to "the user" (E, Answer; `pm.ts:65-69`). The designs fall into three families: derived from my T3, recorded on Git, and handed to a store (GitHub issues or a database) (E, Answer). The side-by-side table below compares them.
- **External tasks (C).** There are eight options plus three mixes: GitHub A to E, Jira J1 to J3, and the mixes M1 to M3. Three facts shape all of them. Closing keywords work only on PRs into `main`. Issue numbers can't serve as braid numbers. Issues do give a team a shared view (C, Answer).
- **A database (D).** braid's slow spots are real and measured, but most aren't caused by files:
  - record writes take a median 22 s for `ask`, 16 s for `answer` and 7 s for `note` (D, R4);
  - read commands take 4 to 15 s with no network (D, R1);
  - the board's reads go to GitHub and T3, which no store of braid's replaces (D, R2).

  SQLite can't be shared across machines through a network drive, a sync folder or Git (D, Answer). A hosted store removes the team races by construction, at the cost of an account, a new runtime dependency, offline writes and the free public audit trail (D, O-D).

## 1. In the wild: the top hiccups

These are A's top rows, ranked by likelihood × how blocking (A, "Ranked hiccups"). The full list has 24 rows, and A also covers the hidden setup and the release gaps.

| # | What the stranger hits | Likely | Blocks | What we can do | Size | Feeds |
|---|---|---|---|---|---|---|
| 1 | No word on installing T3 ≥ 0.1.2 or signing in to a provider; without T3 nothing launches (A row 1) | almost certain | yes | A requirements section; `braid doctor` reads `t3 --version`; the skill refuses with that line | M | 0100, 0102 |
| 2 | The current CLI is not on npm (`latest` is the older 0.1.0); the install is a 207 MB clone plus a build (A row 2) | almost certain | no, but heavy | Publish to npm; `npm i -g`, then `braid skills install` | L | 0102, 0100 |
| 3 | PowerShell 7.6 is required by the only install path; no OS ships it (A row 3) | very likely | yes | `braid skills install` in Node | M | 0100 |
| 4 | `models` needs T3 instance names that only an agent can list (A row 4) | very likely | yes, at the first launch | `braid init` fills `models` from T3's providers | M | 0100 |
| 5 | The `BRAID.md` template passes `check` with placeholder gate and models (A row 5) | likely | yes, later | `braid check` refuses `<…>` placeholders | S | 0100 |
| 6 | With no Node, the installer fails with "'npm' is not recognized" and misleading board lines (A row 6) | likely | yes | A preflight naming each missing tool | S | 0100 |
| 7 | The npm tarball installs on Node 22 and 24 with only a warning, then fails at runtime (A row 7) | likely once on npm | sometimes | A Node version check at CLI start; a decided engines range | S | 0102, 0101 |
| 8 | Waits, wakes, pauses and PM queues need a running board; the Quick start doesn't say so (A row 8) | likely | yes, for programmes | A Quick start step; doctor and the skills warn | S | 0102 |
| 20 | `ask`, `answer`, `handover` and `note` write to the public record branches with no privacy check; only holds and drop reasons are checked (A row 20) | likely on public repos | no, a privacy risk | Run the hold check on those commands; say in the README that the branches are public | S–M | 0093, 0102 |

The release still lacks the following (A, "Release gaps"):
- npm publication, a changelog and a version story (0101);
- SECURITY.md, CONTRIBUTING.md and SUPPORT;
- a known-limits page and docs for outsiders;
- a privacy check on what goes onto the public record branches;
- a Node version policy and a `braid doctor`.

The licence (MIT) is in place. Telemetry is closed in substance, since braid sends nothing, but the README has no line saying so.

**A's follow-ups, in A's order** (A, "Proposed follow-up braids"):
1. Preflight and clear refusals (extends 0100, S–M).
2. 0100 `braid init` and `braid skills install` with `braid doctor` (M–L).
3. A Node version policy (new, S).
4. 0101 Versions and updates (L).
5. 0093 plus a privacy check on every record-branch write (S–M).
6. Docs for outsiders (extends 0102, M–L).
7. 0102 Release candidate (L).
8. The board at login on macOS and Linux (new, M).

## 2. Teams: the side-by-side comparison

The setup is the user's: each person has their own T3, board and agents, all on one GitHub repository, in a team of 2 to 5 (B, Frame).

Columns:
- **Git only:** B's F1 to F5 and E's recorded designs, with O3 + Q3 as the per-person routing.
- **Issues T2:** C's "assignee is the owner", with requests still on `braid-requests`.
- **Issues T3:** C's "issues as the store".
- **Local SQLite:** D's O-B index and O-C local truth.
- **Hosted:** D's O-D.
- **Mix X2:** a hosted coordination store with requests and history on Git (D, Mixes).

C's T1 (issues as a read-only shared view) adds a GitHub-visible "who owns, who works on what" beside any column (C, team table). It isn't a separate column because it changes no row below.

| Concern | Git only (B, E) | Issues T2 (C) | Issues T3 (C) | Local SQLite (D O-B / O-C) | Hosted (D O-D) | Mix X2 (D, E) |
|---|---|---|---|---|---|---|
| **Numbering** | F1 = E's N2: a claim file through the fetch-and-redo writer, M. Offline: claim at the next write and maybe collide (B F1; E N2) | Not addressed (C) | Ids become issue numbers. They jump, because issues and PRs share one sequence. Every `braid new` needs a GitHub write, nothing new can be numbered offline, and every existing id is renumbered (C; B option 2) | Index: none. Local truth: worse, two counters never meet (D) | A counter in the store; no new numbers offline; L (D; E N6) | The counter in the store; briefs stay on Git (D) |
| **Requests and questions** | Q2 or Q3: `to: user:<login>`, or routing by owner at read time, plus B's F4 "mine" view, M + L (E; B F3, F4) | The owner comes from the assignee; F4's view is still needed (C, inferred) | Questions become flat issue comments, with no options or state, every answer a public post, and answers parsed from free text (C) | Index: faster panel reads, no routing change (D, inferred). Local truth: not shared, so others can't see or answer (D) | Query "open, asked of X", with change notification (D; E Q4) | Routing reads the store's owner; the request files stay as the audit (D) |
| **Per-person requests** | Kept with O3 + Q3, and open questions follow the owner through a hand-over. With O2 + Q2, kept for new requests only (E, per-person table) | Kept: `to` is the assignee's login, at one assignee read per ask. It needs a rule for no assignee or several (C) | Kept through an @mention of the assignee, at T3's costs (C; the notification is assumed) | Index: no change. Local truth: **can't hold** (D) | Kept by query, as long as the store is reachable (D) | Kept: routing by the store's owner, history on Git (D) |
| **Holds** | F2 (fetch before reading a hold, S), then scoped holds, "Hold all mine" (E H2/H3, M) (B F2, F4) | "Hold all mine" could scope by assignee; F4's scoped holds are still needed (C, inferred) | A "held" label, which needs an online read before every start and Issues write for everyone; the costliest cell (C, inferred) | Index: none. Local truth: a hold no other machine sees, unsafe (D) | A row read live, scoped by owner (D; E H5) | Holds stay on Git or move to the store; either works (D) |
| **Ownership** | E's O3 owner record, M, or O1 derived from T3, S (E) | Decided in GitHub: assigning needs Issues write, and ownership leaves Git's audit trail (C) | As T2 (C) | Index: faster owner reads. Local truth: not shared (D) | An owner column; reassign in one write (D; E O4) | The store holds owners; E's one owner reader falls back to O2 or O1 (D, E) |
| **Boards and T3 per person** | E's T1 (act only for my T3's threads), M; a thread registry on the record, M (E; B F4) | The assignee says whose board acts, but thread ids still need a registry (C, inferred) | Not addressed: webhooks need a public URL, so boards still poll (C) | None (D) | A thread registry plus a change feed: one board acts per thread by construction (D; E T5) | The registry in the store (D) |
| **Notifications** | Push only what my view shows, S after routing (E P1; B F4) | braid pushes only requests I own (C) | GitHub notifications for every question, with T3's costs (C) | None (D) | Store notifications, still through ntfy or similar per person (D, inferred) | As Git only, fed by the store's routing (D) |
| **Pacing** | Already per person and safe; thresholds can be overridden, S (B row 9, F5; E R1) | Not affected (C) | Not affected (C) | Readings stay local, which is right (D) | Share readings only in a private store (D; E R3) | As Git only (D) |
| *Pros* | No new service or account. It also fixes one person on two machines. The public audit trail is kept (B, Options; D O-A) | One source for the owner, visible in GitHub to people who don't use braid (C) | Colleagues who use only GitHub can join (C) | Index: faster reads, sharing unchanged (D O-B). Local truth: faster writes (D O-C) | Removes the team races by construction (D O-D) | Only what races leaves Git; the audit stays on Git (D X2) |
| *Cons* | Several S and M builds in sequence. File-based fixes elsewhere were proposed and never finished, as with adr-tools (B, "evidence against") | Owner data leaves Git; one person behind sees an old assignee (C) | Every write online, comment rate limits (80/min, 500/h), edits by anyone (C) | Index: the gain is unmeasured. Local truth: can't be shared without building a sync (D) | An account, a new runtime dependency, offline writes, and losing the free public audit (D) | Two sources to keep consistent, so reads must say which wins (D, inferred) |
| *Build size* | F1 M + F2 S, then F3 M, F4 L, F5 S (B) | M1 (M) + an assignee read (S) + routing by assignee (M) (C) | L or more (C) | Index: S spike, then M. Local truth: M (machine state only); sync L–XL (D) | M spike, then L to XL (D) | S to M on Git, then L (D) |
| *Fragility* | Git push races are retried; offline writes are queued (B) | Medium: a stale assignee, and the no-assignee or several-assignee rule (C) | High (C) | Index: low, a cache. Local truth: high for teams (D, inferred) | Offline is the weak point; real latency known from docs only (D) | Two sources can disagree (D, inferred) |
| *Running cost* | None beyond Git (C) | Each person's `gh` login; Issues write to assign from braid (C) | Issues write for everyone; upkeep as GitHub's preview APIs change (C) | None (D) | An account and a sign-in per person; free to about $5 a month; schema upkeep (D) | As Hosted, for a smaller store (D) |

What the table shows, choosing nothing:
- Only Git (F1, F2) addresses numbering and holds cheaply (C, "What the table shows").
- Per-person requests hold in five columns: Git only, Issues T2, Issues T3, Hosted and Mix X2. Local truth breaks them, and the index doesn't change who gets a question (D, E).
- Issues as the store and SQLite as the local truth conflict with what B and D need from a shared store: an audit trail, offline writes, and something other people can see (C; D).
- Some steps need no choice and close off nothing; all of them are single-user fixes too (E, "Mixes and orderings"):
  - B's F2 (read holds after a fetch, = E H1);
  - the first-creation retry, part of F1;
  - B's F5 (personal settings).
- E's "one owner reader" (try the store's owner, then a recorded owner, then the one derived from T3) lets a later store replace the Git design without changing routing, holds or notifications. That is inferred from routing being derived at each read (E, Mixes).

Three orderings to compare (E, Mixes):
- **Git-first:** H1 → N2 → I1 + O3 → Q3 + T1 + T3 → H2 → P1 + A2 → T4/R2.
- **Minimum:** H1 → O1 + Q1 + T1 → docs. Fewest builds, but B rows 1, 5 and 16 stay open.
- **Store-first:** H1 → I1 → wait for C or D → O4 + Q4 + N6 + H5 + T5 + P4. Least built on Git; blocked on C or D.

*Leanings, labelled as leanings, not decisions:*
- **B:** Git-only option 1, with a record format a store can take over later. F1 + F2 first (B, "Recommendation").
- **E:** identity (a GitHub login) and one owner reader first, then O3 + Q3. Among the Git-only designs, that is the only pair where per-person requests hold across a hand-over. O4 + Q4 holds too, but needs C or D (E, Mixes).
- **C:** F1 + F2 first, then issues T1 or T2 on top, with F3 if the owner should live in Git (C, team table).
- **D:** keep Git as the shared truth. Consider a hosted store only if teams larger than 2 to 5 become a goal (D, Answer).

## 3. External tasks: the options

From C's "Options" and "Mixes" (the Build and Fragility lines of each option). Every option is in C with its pros, cons, build size, fragility, running cost and a first story sketch.

| Option | What it is | Build | Fragility | Outward writes |
|---|---|---|---|---|
| A | One issue URL in the brief | S | almost none (a deleted issue leaves a dead link) | none |
| B | `braid new --issue <url>` imports title, body and labels | M | low (refuses offline; one call per import) | none |
| C | A closing keyword in the PR into `main` (strand PRs close nothing) | S on top of A | low (a warning catches a missing line) | none by braid: GitHub closes it |
| D | Sub-issues for strands, which braid closes itself | M | medium (a failed write leaves the issue open; needs retry) | yes, Issues write per person |
| E | Two-way sync | L or more per tracker | highest (unordered events, no rule for conflicting edits) | yes |
| J1 | Jira key in branches, PR titles and remote links | S (key in names), M (remote links) | low; remote links meet write limits | remote links are writes |
| J2 | Jira import | M | medium (refuses offline; burst limits; deprecations need upkeep) | none |
| J3 | Jira write-back through workflow transitions, which differ per project | L | high, inferred (an admin's workflow change breaks the mapping) | yes |
| M1 = A+B+C | Link, import, close on merge (first story sketched in C) | M (about a day) | low | none beyond closing |
| M2 = M1+D | Adds strand progress | M + M | medium | yes |
| M3 = M1+J1+J2 | The same flow for Jira | M1 + S + M | medium | none |

What fights braid's model (C, Answer): writing the brief from the tracker (the brief has one writer per branch), questions as comments (flat, with no options or answer state), and writing status back to Jira.

*Leaning, not a decision (C):* M1 costs the least to run and ties braid least to GitHub.

## 4. A database: the options

From D's "The options", "Mixes" and "Follow-up braids per option". Each option is in D with its pros, cons, size, fragility, running cost, and what changes for one person and for a team.

| Option | Pros | Cons | Size | Fragility |
|---|---|---|---|---|
| O-A Files and Git, with small fixes | Write the stray temp files safely (`writeBroke`/`writeSent`), spike where the lock time goes, plus B's F1 and F2. Nothing new to run; public history and offline writes kept | Slow writes and reads stay; team races need B's F1 to F4 | S fixes (F1 M) | a lock held across a push; first creation of a record branch |
| O-B Local SQLite index (Git stays the truth) | Possibly faster reads; no new dependency (`node:sqlite`); can be deleted any time | The gain is unproven; one more cache; `node:sqlite` is a release candidate | S spike, then M | a stale index until rebuilt; never on a synced folder |
| O-C1 Machine-local `.braid/` state in SQLite | Atomic writes, one lock, queryable | O-A fixes the same pain more cheaply; an import step; one more `database is locked` path | M | single writer; a 5 s busy timeout already loses trace writes |
| O-C2 SQLite as the truth for records too | Faster local writes (inferred) | Nothing shared without building a sync (Fossil or Dolt style); the public audit is lost | spike M, then L–XL | two machines diverge until synced |
| O-D Hosted store (Turso, Neon) | Removes the team races by construction; change notification instead of polling; free tiers fit (free to about $5 a month) | An account and a secret per machine, a new runtime dependency, writes need the network | M spike, then L–XL | offline writes fail or queue; a provider outage stops every board |
| X1 = O-A + O-B (+ C1) | Git for what is shared, an index for reads; keeps every property of today | Leaves numbering, routing and acting boards to B's Git steps | M plus S fixes | as O-A and O-B |
| X2 = Git records + a hosted coordination store | Only what races leaves Git; requests and history stay the audit | Two sources to keep consistent (inferred) | S–M, then L | as O-D for what is in the store |
| X3 = a versioned database synced through Git (Dolt) | Offline writes and history kept | An engine binary to install; cell merges can now conflict | L–XL | a pinned engine whose versions changed merges |

The measurements were taken on a machine at 82 to 100% CPU. Every comparison between options or cache formats therefore reads "can't decide", and only the absolute costs stand (D, Measurements).

*Leaning, not a decision (D):* fix the two file pains in small items, and decide on a local read index only after a prototype measures it.

## Follow-up braids per option

None of these is planned or queued. Each runs only if the user picks its option.

| From | Follow-up | Size | When it applies |
|---|---|---|---|
| A | The eight follow-ups in A's order (section 1) | S to L each | Release readiness, whatever is decided for teams |
| B | F1 Claim braid numbers and strand letters | M | Git only, and Hosted until the store exists |
| B | F2 Holds are read after a fetch | S | Every option (a single-user fix too) |
| B | F3 A person on the record (GitHub login, owner) | M | Git only; also feeds Issues T2 and Hosted |
| B | F4 The board and requests per person | L | Git only and Issues T2 |
| B | F5 Personal settings over `BRAID.md` | S | Every option |
| B | F6 A version floor for the repository (needs 0101) | S–M | Every option |
| B | F7 Docs: working as a team | S | Every option |
| E | I1 identity and one owner reader, then O3 + Q3 | S to M | Git-first, and the first step of X2 |
| C | M1 Link a braid to a GitHub issue: import it, and close it on merge into `main` | M | Trackers; Issues T1 and T2 build on it |
| C | Routing by assignee (T2) | M | Issues T2 |
| C | M3 Jira link and import | S + M | Jira teams |
| D | `writeBroke`/`writeSent` through `renameRetry` under a lock | S | Every option (a bug today) |
| D | A spike on where the record-write lock time goes | S spike | O-A, X1 |
| D | A spike on a local read index, measured on a quiet machine | S spike, then M | O-B, X1 |
| D | A spike on a hosted store interface and offline queueing (free tiers, no account until the user agrees) | M spike, then L–XL | O-D, X2 |

## Needs the user

The strands' own lists of what needs the user, gathered here:
1. **Teams:** which family to pursue: Git-first, the Minimum, Store-first, or a mix such as X2. And whether to queue B's F1 and F2, which every option shares (B, E, D).
2. **External tasks:** whether to plan M1 as its own story, and two cases that are the user's under the preset:
   - process: a skill line writing `Closes owner/repo#N` in PRs into `main`;
   - outward: braid writing to GitHub issues or Jira, for options D, E and J3 (C).
3. **Database:** whether to queue the small file fixes (`writeBroke`, `writeSent`), whether to run the local-index spike, and whether a hosted store is worth a spike with a free account (D).
4. **Release:** which of A's follow-ups go into 0100, 0101, 0102 and 0093, and which become new braids: preflight, Node policy, docs for outsiders, the board at login (A).

## Docs

`docs.update` is `both`, but the brief's "Already decided" sets no docs strand: the user said docs/ and the roadmap are not edited before they decide. Every doc under `docs` in `BRAID.md` is unchanged. The follow-ups carry their own docs boxes.

## Impact

- components: none changed. This braid adds research reports under `braids/` only.
- data: new files in `braids/0188-…/`. No `.braid/` state and no record-branch format changed.
- install, upgrade: none.
- docs: none changed (see "Docs").
- client communication: none.
- Follow-ups per strand: each strand's `## Impact` names none beyond its own folder, and the follow-ups above are for the user to pick (owner: the user, via the PM).

## Verified

- All five strands are Done and merged into the braid branch: `braid status 0188` shows 0188/A #648, 0188/B #649, 0188/C #650, 0188/E #651 and 0188/D #653 merged. Each strand folder has report.md and sources.md.
- Each strand PR had an independent review that found nothing blocking. For E and D, a re-check of the fix-round delta also found nothing blocking. CI (verify on ubuntu and windows) was green at each merged head (the braid log).
- `braid ci 0188` was green at the braid branch's last code commit, and origin/main is already in the braid branch (`git merge-base --is-ancestor origin/main HEAD`).
- Every cell and line in this report traces to the strand report named next to it. I copied them from the strand reports' Answer, Options, Mixes and team tables, and did no new research.

## Assumed or not checked

- The cells each strand marks `inferred:` or assumed stay so here. These include C's T2 and T3 cells on holds, boards and notifications; D's index gains, X2 consistency and hosted latency; and E's sizes and fragility.
- A's Linux and macOS walks are desk walks: no container or VM was allowed (A, How this was answered).
- D's comparisons were run on a loaded machine and read "can't decide" (D, Measurements).
- Jira is from documentation only, with no Jira site (C).
