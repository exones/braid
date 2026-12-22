# 0188/E Teams: the options per concern: report

**Research: for a team where each person runs their own T3, board and agents on their own machine, all on one GitHub repository, what are the possible designs per concern, and what does each cost and risk?** — answered (options laid out; nothing chosen)

**Answer:** every concern has at least two workable designs on Git alone. They fall into three families:

- **Derived from my T3:** a thing is mine when my T3 runs its thread. No new data, but nothing to show anyone else.
- **Recorded on the record branch:** a person on each record, an owner record per braid. This is B's path, and it needs an identity first.
- **Handed to a store:** C's GitHub issues or D's database.

The user's constraint, **requests are per person**, needs two things whatever the family. Each braid has a known owner, and `routeOf` stops treating "not the PM" as "the user" (`pm.ts:65-69` [S2]). Every design below says how it does both. The leaning, **not a recommendation**, is to start with an identity (a GitHub login) and an owner per braid, both resolved behind one reader. inferred: that first step closes off no later option (see "Mixes and orderings"). Confidence in the basis: high for what the designs change, which rests on code read at this base and on B's measured rows. Medium for sizes and fragility, which are inferred unless a row or source is cited. No design was built or run.

## Frame

- **The decision it feeds:** 0188/D's team table and the braid's final comparison of stores. The user decides later, with the full picture.
- **Sub-questions:** per concern (numbering, requests and questions, holds, ownership, boards and T3 per person, notifications, pacing), which designs exist, what they cost to build and run, and how they fail. Per design, how a braid's questions reach its owner and only its owner. Which designs combine, and which first steps keep the others open.
- **Candidate families:** (a) derived: nothing recorded, ownership read from each person's T3; (b) recorded: identity and ownership on `braid-requests` or in briefs, B's option 1; (c) store: C's issues or D's database hold ids, owners and requests. Each concern section names where (c) plugs in, without judging it.
- **Assumptions:**
  - A team is 2 to 5 people (B's frame).
  - Identity is a GitHub login, because `braid-requests` is public and logins already are (B-S24).
  - No older braid version needs support, so everyone runs the same braid (AGENTS.md, Impact areas). One person being behind on *data* (not fetched) is still a case.
- **Size scale:**
  - S: one braid of a day or two, in one area.
  - M: one braid of several strands, or two areas.
  - L: several braids, or a change to a format every reader parses.
  - Sizes are inferred from the files touched.

## Concern 0: identity (needed by most designs below)

| Design | Pros | Cons | Build | Fragility | Cost to run |
|---|---|---|---|---|---|
| **I1 GitHub login**, read once from `gh` and kept in `~/.braid` | Public already (B-S24); the same key C's issue assignees use (B-S24) | Needs `gh` signed in; one person with two accounts is two people | S: a config read, a `braid whoami` | inferred: a wrong or missing login makes every record unowned, which reads as today (everyone sees it) | One sign-in, already needed for PRs |
| **I2 Git author** (`user.email` of record commits) | Free: every record commit has it today (B row 5) | Emails are personal data on a public branch; differs per machine | none | inferred: a person on two machines with two emails is two people | none |
| **I3 git-bug-style identities in Git** (S7) | Works offline, no forge | A second identity system beside GitHub's | M | inferred: identities to merge when someone sets up twice | One setup per person |

I2 is listed for completeness. Its personal-data problem rules it out on a public branch (inferred: `braid-requests` is pushed to the public `origin`, so its records are public, as B's "What a team mode needs" says; an email there is personal data). (c) plugs in here: a store authenticates its own users (B's store list, "Identity").

## Concern 1: ownership

Who owns a braid, how it changes hands, and what happens when the owner is away. Today nothing records an owner. The board only knows which braids have a coordinator in *its own* T3 (`t3.coordinators`, `coordinatorOf` [S4]).

| Design | Owner is | Hand-over | Pros | Cons | Build | Fragility | Cost to run |
|---|---|---|---|---|---|---|---|
| **O1 Derived from T3** | Whoever's T3 runs or last ran its coordinator (`t3.ts:74-84` [S4]) | Start a coordinator on the new owner's machine | No data, no identity; works for "mine" on my own board | Others can't see who owns it; an archived coordinator makes it nobody's; two machines running coordinators make two owners | S: a filter on what the board already reads | inferred: when T3 can't be read, ownership is unknown, so show all or nothing | none |
| **O2 `owner:` in the brief** | The login written at `braid new` | A brief edit committed on the braid branch | Versioned with the braid and reviewed in its PR; offline | Others see it only once the branch is pushed, the same window as B row 1; a hand-over is a commit on someone else's branch | S to M: brief format, `braid new`, `braid edit --owner`, the board | inferred: a stale clone shows the old owner until it fetches the braid branch | none |
| **O3 Owner record on `braid-requests`**: `owners/<braid>.json`, events that only grow, like holds (S5) | The last `owner` event | `braid owner <id> <login>` writes an event | Visible to everyone after one fetch; hand-over at once; history kept; same writer as holds and requests, measured under two writers (B-R1 cases 5, 5d, 7) | A write needs the network; the first-creation gap (B row 3); concurrent hand-overs get an arbitrary winner, as in git-bug (S8) | M: a record type, a reader, a command, the board | B row 3's gap until F1 fixes it; offline: the write waits for the next push | One command per hand-over |
| **O4 Store-held**: C's issue assignee or D's owner column | The assignee (B-S24, B-S25: "assigned to a single person at a time") | Reassign in the store | One owner by construction; the owner is notified (B-S25) | Needs C or D | (c) | (c) | (c) |

**Owner away.** These combine with any of O1 to O4:

- **A1 Wait.** Questions stay with the owner. This is today's behaviour for anything not sent to the PM (`pm.ts:68-69` [S2]). It is simple, and a braid stalls while its owner is away.
- **A2 Timed escalation to a named backup.** It uses the shape braid already has for the PM (20 min, then the user: `pm.ts:75-80` [S2]) and the shape PagerDuty uses ("a single target at a time", then the next rule after a timeout, 30 min by default [S9]). It needs a backup per person or per team (a `backup:` beside the owner, or a team default). The backup must answer *as* the backup, and the record says so (concern 2, Q2). It is M on top of an owner record.
- **A3 Hand over before leaving** (O2 or O3's hand-over). It is explicit and relies on people remembering.
- **A4 Hold the braid while away** (holds exist [S5]). Nothing asks anyone, and nothing moves.

## Concern 2: requests and questions (the per-person constraint)

**Today** (S1, S2, S3):

- A request is `to` `user`, `pm`, `self` or a braid number. Its only address is the asking thread.
- `routeOf` sends anything not `to: pm` to "the user". It sends a PM request to the user after a timeout, or at once when the PM thread is unknown to *this* T3. So on Bob's board, Alice's PM questions escalate to Bob (B row 6).
- The Questions panel lists every request that reaches "the user" [S3].
- Who answered is recorded as `user`, never a person (B row 5).

| Design | How a question reaches its owner | Pros | Cons | Build | Fragility | Cost to run |
|---|---|---|---|---|---|---|
| **Q1 Derived from my T3** (with O1) | My board shows a request only when its asking thread or its braid's coordinator is in my T3. `pmGone` says "unknown", not "gone", for a thread my T3 never had | No data, no identity; fixes B row 6 | A request with `thread: null` (allowed, `requests.ts:96` [S1]) belongs to no one; when the owner archives the coordinator, its open questions vanish from every board; it can't tell "someone else's" from "my deleted thread", so my own gone PM stops escalating | S to M: `routeOf`, `pmGone`, the panel's filter | inferred: T3 down or not read (`pmGone` returns null) means show everything, as today | none |
| **Q2 Addressed at ask time**: `to: user:<login>`, and `by: <login>` on answer events | `braid ask` reads the braid's owner (O2 or O3) and writes it into the request; boards filter `to` = me | Explicit; survives an archived thread; records who answered; an older braid reading `user:alice` treats it as "not the PM", so the user's (`pm.ts:68-69`), the safe direction | A hand-over leaves open requests addressed to the old owner unless they are rewritten; needs identity on every machine | M: `requests.ts`, `ask`, `answer`, `routeOf`, the panel | inferred: the person on answers goes on events, which older code keeps whole (`requests.ts:60` [S1]); old records have no `to` person, so they read as everyone's (B's migration note) | Set the login once |
| **Q3 Routed at read time by owner**: the request keeps `to: user`; `routeOf` looks up the braid's owner at each read | The board asks "who owns this braid now?" (O2 or O3) and shows the request only to them | Hand-over moves open questions at once with nothing rewritten; fits `routeOf`'s "derived at each read" (`pm.ts:1-2` [S2]); a programme's request routes to the programme's owner | Every board needs the owner record fresh (one fetch behind shows it to the old owner); answers still need `by` (as Q2) | M: `routeOf` gains an owner input; the owner reader | inferred: a stale owner record misroutes for one refresh, while the push still goes to someone | none |
| **Q4 Store routes** (C: the issue assignee gets the comment; D: query "open, asked of X") | The store's assignee or query (B-S25: "automatically subscribed to issues that are assigned to you") | Notifications and routing come with the store | Needs C or D; the board then reads two sources during migration | (c) | (c) | (c) |

**Answering someone else's question.** Anyone can still answer one on purpose. Q2 and Q3 record `by: <login>`, and the board's "answer for <owner>" is an explicit act, not the default view. Today nothing stops it, and the record says "the user" (B row 5, measured).

**Forwarded requests and braid-to-braid waits.** `routeOf` also returns "the user" for a forwarded request (`pm.ts:65-66`) and for a request `to: <braid number>` (`pm.ts:68-69`) [S2]. They need different handling:
- **Forwarded** (the PM passed it to the user, `requests.ts:230` writes `to: user`). Q1: it is mine when the PM's thread (`pm`, `requests.ts:103` [S1]) is in my T3, since the forwarding PM is mine. Q2: `braid forward` writes `to: user:<login>` with the programme's owner. Q3: read-time routing to the owner of the request's braid, or of its programme for a PM-run braid (`throughPm`, `pm.ts:44-45`).
- **To another braid** (a wait, `isWait` `requests.ts:315`): the Questions panel already leaves waits out (`questions.ts:215`), and reminders go to the addressed braid's coordinator in the local T3, else its PM (`waits.ts:55-63`). So no person sees them today. In Q1, only the board whose T3 runs the addressed coordinator reminds it (the same as T1). In Q2 and Q3, the wait stays addressed to the braid, not a person, and its escalation, when a reminder finds no coordinator, goes to that braid's owner rather than to whoever's board looks. inferred: from `waits.ts:55-63`, not run.

**PM requests.** In every design, `--to pm` stays. The difference is the PM's escalation target: today it is "the user". It becomes the programme's owner, or a backup under A2. In Q1 to Q3, `pmGone` is only judged for PM threads this board's T3 can know.

### Per-person requests across all designs

| Ownership + routing | Who owns | Changes hands | Owner away | Requests per person? |
|---|---|---|---|---|
| O1 + Q1 | My T3 runs its coordinator | Start it elsewhere | Questions sit on the owner's board only; no one else sees them | Yes while the coordinator lives; no once it is archived or has no thread |
| O2 + Q2 | `owner:` in the brief | Brief commit; open requests keep the old address | A1, A3 or A4; A2 needs a `backup:` too | Yes for new requests; old ones are everyone's |
| O3 + Q2 | Owner record | `braid owner`; open requests keep the old address | as above | Yes; hand-over leaves earlier questions behind |
| O3 + Q3 | Owner record | `braid owner`; open requests follow at once | A2 fits: the read-time route adds "and the backup after N min", like `routeOf`'s timeout | Yes, including after a hand-over |
| O4 + Q4 | Store assignee | Reassign | Store's own (B-S25) | Yes, by the store (C or D) |

## Concern 3: numbering

Today a number is one above the highest seen locally and on fetched branches, and nothing is reserved. Two people planning at once both get the same number (B row 1, measured in B-R1). Strand letters work the same way (B row 2).

| Design | Pros | Cons | Build | Fragility | Cost to run |
|---|---|---|---|---|---|
| **N1 Rules only**: push the plan branch at `braid new` | No code | The braid skill says push nothing before approval (B-S2), so the rule contradicts it; humans forget | S: docs (B's F7) | B row 1 stays whenever someone forgets or is offline | Discipline |
| **N2 Claim on `braid-requests`** (B's F1): `numbers/<n>.json` through the fetch-and-redo writer | The push decides, as committing a PEP claims its number (B-S21); keeps "run 0012" | A network write at `braid new`; the first-creation gap (B row 3) needs a retry | M: `numbers.ts`, `edit.ts`, `gitbranch.ts` | Offline: no claim; B proposes "warn, and claim at the next write", which can still collide then. inferred: an unused claim leaves a gap | none visible |
| **N3 Per-person ranges**: each login claims a block (0200 to 0299) once | Works offline after the one claim; no regex change while blocks fit four digits | Numbers stop reading in time order across people; blocks run out; needs identity | S to M: a range record and `nextNumber` | inferred: two people claiming blocks at once is the N2 race, once per person instead of per braid | Claim a block now and then |
| **N4 Provisional id, renamed on push** (the Rust RFC way: "Don't assign an RFC number yet" (B-S20)) | Planning offline is free | A rename touches the folder, the branch, the log and any request already opened with the provisional id | L | inferred: references to the old id in logs and records go stale | none |
| **N5 Ids without a sequence** (B's option 3) | No collisions at all | Loses ordered short ids; every id parser changes | L | low once done | Longer ids to type |
| **N6 Store-assigned**: C's issue number (B's option 2), D's counter | The server hands out numbers | Gaps; no planning without the store | (c) | (c) | (c) |

## Concern 4: holds

Today there are three holds: a braid's own, its programme's, and Hold all. Hold all holds every open braid (S5, B-S8). `braid start` reads holds before it fetches, so a stale clone goes ahead (B row 8, measured).

| Design | Pros | Cons | Build | Fragility | Cost to run |
|---|---|---|---|---|---|
| **H1 Fetch before reading** (B's F2) | Fixes B row 8 for teams and for one user on two machines | One fetch per `start` and `launch` | S: `start.ts`, `launch.ts` | Offline: the fetch fails; refuse or warn is a choice to make. inferred: warn keeps one person working on a plane | none |
| **H2 Hold all scoped to mine**, with "hold the team" spelled out | My switch stops my braids only; a team stop stays possible | Needs ownership (O1 to O4); two words on the board instead of one | M: `holdall.ts`, `holds.ts`, the board | inferred: an unowned braid must count as someone's; "everyone's" keeps today's safety | none |
| **H3 One Hold-all file per person**: `holds/all-<login>.json` | Same effect as H2, with the record saying whose switch it is | An older braid reads only `holds/all.json` (S5); none needs support, so this is acceptable | M, as H2 | as H2 | none |
| **H4 Keep Hold all global; the board names others' braids before it holds** | No ownership needed | It still stops others; only the warning is new | S | none new | A confirm step |
| **H5 Store-held holds** (C: a label; D: a row) | Store events | Needs C or D | (c) | (c) | (c) |

## Concern 5: boards and T3 per person

**Today:**

- One board acts per machine, not per team (S6). B row 7 describes what follows: wakes, reminders and nudges go to every thread; sends to another person's threads fail and are recorded as "send failed"; another person's braids may show as stalled.
- Model instance names in `BRAID.md` are one person's (B row 10).

| Design | Pros | Cons | Build | Fragility | Cost to run |
|---|---|---|---|---|---|
| **T1 Act only for threads my T3 knows**: skip the others, don't mark them failed (part of B's F4) | Removes the cross-noise of B row 7 with no data | A request whose thread exists in no one's T3 any more gets no wake from anyone; stalls of others' braids can't be judged, so they show as "elsewhere", not stalled | M: `wake.ts`, the nudges, the stall rules | inferred: when T3 can't be read, nothing acts (as today) | none |
| **T2 A thread registry on the record**: thread id to login, written at launch | A board can say "Alice's agent" instead of "unknown"; routing (Q1) works without guessing | One write per launch; stale entries; thread ids are already public in requests (S1), so the only new data is the login | M: `launch`, a record type, the board | inferred: a registry write that fails (offline) leaves the thread unknown, and it falls back to T1 | none |
| **T3 A "mine" view by default, "team" one click away** | The board is truthful for each person; the panel already groups by owner programme and braid (`question-list.ts:123-128` [S3]) | Needs an owner (concern 1) | S to M: the filter and the grouping | none new | none |
| **T4 Personal model map**: `BRAID.md` instance names mapped to my T3's instances in `~/.braid` (B's F5) | `braid launch` works on every machine | One more file to keep in step | S: `launch.ts` | inferred: a missing map entry fails loudly at launch, as now | One mapping per machine |
| **T5 Change notification from a store** (D: boards subscribe; B's store list) | One source of "what changed"; no per-machine fetching | Needs D | (c) | (c) | (c) |

## Concern 6: notifications

Today: `~/.braid/notify.json` is per person [S6]. Each board pushes the Needs You it computes, and that holds everyone's questions (B row 11).

| Design | Pros | Cons | Build | Fragility | Cost to run |
|---|---|---|---|---|---|
| **P1 Push only what my "mine" view shows** (follows Q1, Q2 or Q3) | No new setting; my phone gets my questions | Depends on the routing design; nothing pushes while the owner's machine is off | S once routing exists | inferred: owner offline, so no push anywhere; pair it with A2 so the backup's board pushes after the timeout | none |
| **P2 Pushes go to the owner's topic from any board** | Pushes arrive even when the owner's machine is off | The ntfy topic would have to be shared, and on public ntfy the topic name is the access (inferred), so it can't go on the public record | M | Duplicate pushes from several boards unless one acts | Share topics privately |
| **P3 A team topic for team-level events** (team hold, escalated to a backup, programme finished) | One shared channel for what concerns everyone | One more topic to set up; it must stay small or it becomes B row 11 again | S | none new | Everyone subscribes once |
| **P4 Store notifications** (C: GitHub notifies assignees, B-S25 for Linear's equivalent; D: its own) | Comes with the store | Needs C or D | (c) | (c) | (c) |

## Concern 7: pacing (usage limits)

Today this is already per person. Readings come from each machine's own T3 caches, and pauses stay in that machine's `.braid/` (S6, B-S11). Only the thresholds in `BRAID.md` are shared (B row 9: safe).

| Design | Pros | Cons | Build | Fragility | Cost to run |
|---|---|---|---|---|---|
| **R1 Keep as is** | Correct now: each person is paced on their own accounts | One threshold for everyone | none | none | none |
| **R2 Personal threshold override in `~/.braid`** (B's F5) | Each person sets their own headroom | A second place to look | S | none new | Optional |
| **R3 Share readings with the team** (on the record or in a store) | Others see who has headroom, for hand-overs | Usage of personal accounts on a public branch: no on Git; only in a private store (D) | M | inferred: readings age quickly, so a stale reading is worse than none | Private store only |

## Mixes and orderings

Each item traces to the sections above. Nothing here is settled.

- **Steps that need no choice and close nothing:**
  - H1, which is B's F2.
  - The first-creation retry in `gitbranch.ts`, part of B's F1 (B row 3).
  - T4 and R2, which are B's F5.
  - All of them are single-user fixes as well (B's "One user on two machines").
- **Identity (I1) unlocks every recorded design** (O2, O3, Q2, Q3, N3, H2/H3, T2) and is what C's assignees and D's users key on anyway. inferred from the tables: doing it early closes off no later design.
- **One owner reader, many back ends:** read ownership through one function that tries O3 (or O4 later), then O2, then O1. Q3, H2, T3 and P1 then work unchanged whichever store wins. That is how B's option 1 "can be taken over" by option 4. inferred from the routing being "derived at each read" [S2].
- **Combinations that fit:**
  - O3 + Q3 + A2 + T1 + T3 + P1 + H2: B's option 1, completed with away cover.
  - O1 + Q1 + T1: the no-data minimum; with O1 as the fallback for unowned old braids, it also fits inside the first combination.
  - N2 with N3: claims per braid online, a range for offline planning.
- **Combinations that clash:**
  - N1 with the braid skill's "push nothing yet" (B-S2).
  - Q2 with frequent hand-overs, because old questions stay behind; Q3 doesn't have this.
  - P2 with a public record.
  - N4 with requests opened before the rename.
- **Where B's F1 and F2 sit:** F2 (H1) is in the first group and depends on nothing. F1 (N2) is one of six numbering designs. It is the only one that keeps today's short ordered ids without needing a store or identity, and N6 (store-assigned) would replace it if C makes issue numbers the ids (B's "other options' best case"). A claim file is a record that can be dropped later, so F1 does not foreclose N6 (inferred).
- **Three orderings, for comparison:**
  - **Git-first** (B's path): H1 → N2 → I1 + O3 → Q3 + T1 + T3 → H2 → P1 + A2 → T4/R2.
  - **Minimum**: H1 → O1 + Q1 + T1 → docs (N1's rules, B's F7). It has the fewest builds and leaves B rows 1, 5 (audit) and 16 open.
  - **Store-first**: H1 → I1 → wait for C or D → O4 + Q4 + N6 + H5 + T5 + P4. It builds the least on Git and blocks on C or D.
- **Leaning (labelled as a leaning, not a recommendation):** I1 and a single owner reader first, then O3 + Q3. Among the Git-only designs, this is the only pair where the user's constraint holds across a hand-over (the per-person table; O4 + Q4 holds too, but it needs C or D). inferred: whatever store wins later can sit behind the same reader.

## Against, unknowns, searched

- **Against:**
  - The leaning assumes hand-overs happen. In a team of 2 where braids never change hands, O2 + Q2 is as good and smaller.
  - The derived family (O1 + Q1) is the strongest case against any recording: it needs no format and no identity. Its weak point is measured nowhere, because there was no T3 run: how often a coordinator is archived while its questions are open. If that is rare, O1 + Q1 holds further than the tables suggest.
  - A2's backup could be noise for 2 people. A1 (wait) may be enough there.
- **Unknowns:**
  - Whether the board can tell "a thread of another T3" from "a thread my T3 deleted" (Q1). This would be settled by a run of T3's thread lookup on an id it never had.
  - How often braids change hands in practice: there is no team data.
  - Whether ntfy topics on a self-hosted server could be shared safely (P2): not read.
- **Searched:**
  - braid's code at `348ff14c`: `pm.ts`, `requests.ts`, `questions.ts`, `question-list.ts`, `t3.ts`, `model.ts` (`coordinatorOf`), `holds.ts`, `holdrecord.ts`, `acting.ts`, `notify/config.ts`, `board/limits.ts`, `usage/t3db.ts`, with searches for `Owner`, `coordinators`, `readonly thread`, `readonly to` and `PM-run (thread`.
  - External: git-bug (README and data model), PagerDuty escalation policies.
  - Set aside: GitHub's notifications page (404), PagerDuty overrides (not linked from the page read).
  - Not repeated: B's sources, which are cited as B-S<n>.
- **Sources:** `sources.md` in this folder (S1 to S9), and B's.

Decisions: none (research only; the user decides later).
For later items:
- 0188/D's team table can take the "(c)" rows here as the list of what a store must replace: identity, owner, routing by person, holds, a change feed, and private readings (R3).
- The brief's `src/board/route.ts` reference is the board's URL routing. Question routing is `src/board/pm.ts` `routeOf`, which later briefs should name.
Needs the user: none for this strand. For the braid's summary, the user's choice is a family (derived, recorded, store) and whether identity plus an owner reader comes first.

## Impact

- data: `braids/0188-release-readiness-what-users-will-hit/E-teams-the-options-per-concern/` only (brief.md's Plan, the log, report.md, sources.md). No scratch run, no `.braid/` state or record branch written.
- docs: none edited (research only).

## Verified

- Today's routing: anything not `to: pm` is the user's, and a PM request escalates when the PM thread is unknown to this T3: `src/board/pm.ts:47-54, 64-81` read at `348ff14c` (S2).
- The board finds a braid's coordinator only in its own T3: `src/board/t3.ts:74-84`, `src/board/model.ts:1108-1111` (S4).
- A request's only address is its thread, and `to` has no person: `src/braids/requests.ts:31-41, 95-103` (S1).
- Older braids keep events whole and drop unknown top-level fields: `src/braids/requests.ts:60` (S1).
- The measured rows used here (numbers, record writes, answers, holds): B-R1 via B's report, not rerun.
- B's measured rows still apply at this base: `git log --oneline 01d6d795..HEAD -- src` lists 0 commits, so braid's code is the same as at B's base.
- The gate: `braid check --changed origin/braid/0188-release-readiness-what-users-will-hit` exit 0, "braids OK: 178 braids, 329 strands" (plus the standing warning about the shipped preset `free`, not from this change).
- The diff touches only this strand's folder: `git diff --stat origin/braid/0188-release-readiness-what-users-will-hit...HEAD`.

## Assumed or not checked

- inferred: every size (S/M/L), from the files each design touches; nothing was built.
- inferred: the fragility notes marked `inferred:` in the tables (I1, I2, I3, O1, O2, O3 offline, Q1 to Q3, N2's gaps, N3, N4, H1 to H3, T1, T2, T4, P1, P2, R3), and N5's uncited "low once done".
- inferred: how Q1 to Q3 treat forwarded requests and braid-to-braid waits (from `pm.ts:44-69`, `requests.ts:230, 315`, `questions.ts:215`, `waits.ts:55-63`; not run).
- inferred: that `braid-requests` is public because it is pushed to the public `origin` (I2's exclusion).
- inferred: that on public ntfy the topic name is the access (P2); the ntfy docs were not read.
- inferred: that an older braid reading `to: user:<login>` treats it as the user's (from `pm.ts:68-69`); not run, and no older version needs support.
- inferred: that a claim file (N2) can be dropped later without harm, so F1 doesn't foreclose N6.
- inferred: that one owner reader lets C or D take over without changing Q3, H2, T3 or P1.
- assumed: a team is 2 to 5 people; identity is a GitHub login.
