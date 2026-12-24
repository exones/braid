# 0188/B Teams on one project: report

**Research: what breaks or collides when several people, each with their own T3, agents and braids, work on one repository with braid, and what is the smallest useful team mode?** — answered

**Answer:** braid's shared Git records already survive two writers: requests, ideas, holds and lifecycle events from two machines all land, because every write fetches, rebases and retries [S4] (R1). What breaks is the parts that assume one person. Two people get **the same braid number** whenever both plan before either pushes, and the skill tells a coordinator not to push until the user approves [S1][S2] (R1, measured). Everything keyed by that number then mixes. Every request is for **"the user"**, so each person's board and phone get everyone's questions, and anyone can answer them [S5][S14] (R1). **Hold all** stops everyone's braids [S8] (R1). Another person's PM looks gone, so their PM questions go straight to you [S6]. The smallest useful team mode adds **a claimed number, a person on each record, and a "mine" view**, and changes nothing for a single user. Confidence in the basis: high for the rows the simulation shows (numbers, records, answers, holds, `pm/<slug>`), medium for the board rows, which rest on code reading because the simulation ran no T3 and no board.

## Frame

- **The decision it feeds:** whether to offer braid to teams now, what to build first, and what 0188/D's store must provide.
- **Sub-questions:** for each shared thing in the brief, what two people get today; what a team mode needs (identity, ownership, permissions, shared versus personal state); which options exist and what each costs.
- **Candidates for each row:** safe / races but recovers / silent loss or wrong result / hard failure.
- **Candidates for the whole:** (a) braid is single-user by design and teams need a shared store first (0188/D); (b) a few targeted fixes make it usable by a small team on Git alone; (c) teams work today if they follow some rules.
- **Starting assumptions:** a "team" is 2 to 5 people on one GitHub repository. Each person has their own machine, T3, provider accounts, `~/.braid` and board. They all push to one `origin`. (assumed: the brief's definition; a large team changes the severities, not the rows.)

## The collision table

Severity: **H** hard failure, **W** silent loss or wrong result, **R** races but recovers, **S** safe. "R1 case n" is the two-clone simulation (`run/two-clones.sh`, output in `run/two-clones.txt`).

| # | Shared thing | What happens today with two people | Sev. | Evidence |
|---|---|---|---|---|
| 1 | **New braid numbers** | `braid new` takes one above the highest number it sees locally and on every fetched branch. It reserves nothing and commits nothing. Two people planning from the same `main` both get `0002`. Once one person pushes any branch carrying the folder, the other's next `braid new` sees it and gets `0003`. The window is long: the braid skill commits locally and pushes nothing until the user approves the plan. Both branches merge into `main` with no Git conflict, then `braid check` fails and the board drops the second folder. Before that, every record keyed by the id is shared by two braids: the lifecycle file `lifecycle/0002.json`, `holds/0002.json`, requests with `id: 0002`, and `braid:0002` "done when" conditions. | H, then W | R1 cases 1, 1b, 2, 4 (measured); [S1] `numbers.ts:100-131`, `edit.ts:296-325`; [S2] SKILL.md lines 66-72; [S3] `store.ts:285-288`; [S17] `lifecycle.ts:78`; inferred: the shared record keys |
| 2 | **New strand letters** | Same mechanism per braid: two `braid strand new 0001` from one base both give `0001/A`. This is rarer, since a braid usually has one owner. | H (rare) | R1 case 3 (measured); [S1] `nextLetter` |
| 3 | **`braid-requests` writes** (requests, lifecycle, holds, snoozes) | Concurrent writes from two machines both land: a refused push is fetched and redone up to 5 times, and a file both sides changed goes through the record's merge [S4][S5]. One gap: two writers that *create* the branch at the same moment. The loser gets `cannot lock ref … reference already exists`, which is not one of the refusals that get retried, so its request stays on the local branch until that person's next braid write pushes it. Until then nobody else sees it. | R | R1 cases 5, 5d (measured); [S4] `gitbranch.ts:677-735` |
| 4 | **`braid-inbox` writes** | Same writer, same result, including the first-creation gap. | R | R1 cases 6, 6b (measured); [S4] |
| 5 | **Who a question is for, and who answers** | A request is `to` `user`, `pm`, a braid number or `self`, and the asker is reached through a thread id. There is no person. `braid requests` in Bob's clone lists Alice's questions. Bob answered one, and the record says "answered by the user"; only the Git author of the record commit shows it was Bob. Every person's Needs You lane and Questions panel shows every person's questions [S14 line 9: "someone asked you (a request)"]. | W | R1 case 5c (measured); [S5] `requests.ts:30,39`; [S14] |
| 6 | **Whose PM** | A request `--to pm` goes to the user when the PM's thread is "archived, failed, or unknown to T3" [S6]. Every thread in another person's T3 is unknown to yours, so on Bob's board every question Alice's coordinators send Alice's PM escalates to Bob at once, marked "the PM thread is gone". | W | inferred from [S6] `pm.ts:48-54, 63-80` (no T3 in the simulation) |
| 7 | **Wakes, reminders, nudges, stalls** | Each machine has its own "acting board" for the repository (a lease in `~/.braid/acting/`), so two people run two acting boards [S9]. Each tries to wake, remind and nudge every request's thread. Sends to the other person's threads fail in its own T3, are retried at each refresh and are written as "send failed" on the shared record. The owner's board still delivers, and re-reads the record before sending ("a second board of the project may have woken it"), so nothing is sent twice [S7]. A board that can't see another person's agents may show their working braids as stalled. | R, noisy; stalls W | inferred from [S7] `wake.ts:251-310, 360-432`, [S9], [S14] lines 104-116 |
| 8 | **Holds and Hold all** | A hold is a record on `braid-requests` that every clone reads after a fetch [S8]. Bob's Hold all held Alice's braids. Alice's `braid start` read the holds from her stale local refs and went ahead (exit 0, and the branch line `branch braid/0001-seed-braid` with its commit: `run/two-clones.txt` lines 103-104; inferred: the start was also recorded on `braid-requests`, since `start` records it after the branch push (`start.ts:45`, `closeStarted`, called at `:179`), but the run output doesn't print it). After a plain `git fetch` the same start was refused. The hold texts go only to threads the holder's T3 knows; Alice's board would send them to her threads once it fetches. | W | R1 case 7 (measured); [S8] `start.ts:32-41` checks before the fetch at `:48`; inferred: who tells Alice's threads |
| 9 | **Usage pacing** | Readings come from each machine's own T3 provider caches, and limit pauses stay in that machine's `.braid/pauses.json` [S11]. Each person is paced on their own accounts, which is right. The thresholds (`limits:`) in the shared `BRAID.md` apply to everyone. | S | [S11]; R1 (`.braid/` per clone) |
| 10 | **Models and providers** | `BRAID.md` `models` names a T3 provider *instance* (`Claude_Everix / claude-opus-5-5`), and `braid launch` passes it as `providerInstanceId`. Another person's T3 has its own instance names, so their launches name an instance they don't have. | H | inferred from `src/commands/launch.ts:180` and `BRAID.md` `models` |
| 11 | **Notifications** | `~/.braid/notify.json` is per person [S10], but each person's board pushes the Needs You it computes, which includes everyone's questions (rows 5, 6). Bob's phone gets Alice's questions. | W | inferred from [S10], rows 5-6 |
| 12 | **Programmes `pm/<slug>`** | Each programme has one writer, its PM [S12]. Two people starting `pm/release` both cut the branch; the second push is refused (fetch first) [S26]. That is loud and safe. The board reads every `pm/*` branch [S12 `plans.ts:1-4`], so every person's board shows every programme, and its Hold and Go switch and its Close: the board's Hold and Go write the plan's `hold:` line on `pm/<slug>` (`src/board/switch.ts:1-4`), and a finished programme's card offers "Finished? Close it" (`src/board/programme.ts:73`, `docs/board.md:343`). inferred: that another person can press them on a programme that isn't theirs (no check of who presses is in that code; not run). | R (loud) | R1 case 8 (measured); [S12]; [S26]; `switch.ts:1-4`, `programme.ts:73` |
| 13 | **Local state and locks** | `.braid/` is per clone (R1 lists its caches) and the record lock is a file in it [S4], so it serialises writers on one machine only. Across machines the push's fast-forward check arbitrates (row 3). | S | R1; [S4] `gitbranch.ts:652-662` |
| 14 | **Checkouts and branches** | Worktrees go under each machine's `$BRAID_WORKTREES_DIR` [S16]. Item branches are named from the id, so they collide only when the ids do (row 1). | S | [S16]; R1 case 1b |
| 15 | **Merges into `main`** | These are GitHub PRs, as in any team. braid adds two things. `main` moves faster, so a braid branch's final PR goes stale more often and CI reruns; GitHub's merge queue answers exactly that [S22]. And a programme's `merge: all` lets one person's PM merge into the `main` everyone shares. braid's own merges need no permission beyond the person's GitHub write access. | R | [S22]; AGENTS.md "Hard limits"; inferred: the staleness |
| 16 | **Skill and CLI versions** | Each machine installs skills and the CLI from a ref and stamps them in `.braid-install.json` beside the installed skill [S13]. inferred: nothing in the repository records which version a teammate runs. The search `rg -c -i "braid-install|cliVersion" --glob '!braids/**' --glob '!epics/**' --glob '!archive/**' .` found only the installer and its docs and tests (`scripts/Install-Skills.ps1` 10, `test/pester/Install-Skills.Tests.ps1` 8, `test/pester/Install-Policy.Tests.ps1` 2, `docs/getting-started.md` 2), and no reader of a recorded version in `src/`. The record branches are read and rewritten by every version, and "an older braid … drops top-level fields it doesn't know" when it rewrites a request file. The project supports no older braid version (AGENTS.md, Impact areas: upgrade), which works for one person on the latest version, not for a team. | W | [S13]; `requests.ts:60`; AGENTS.md |
| 17 | **Thread ids across T3s** | `--thread` is checked against the asker's own T3 and refused when that T3 says the thread doesn't exist, so an answer can't name another person's thread [S15]. Request records do carry thread ids, which mean nothing in another person's T3 (rows 6, 7). | R | log `Fixed:` 2026-12-22; [S15] |

**One user on two machines** hits rows 1, 3, 7 and 8 too: two acting boards, a number taken on the laptop and not pushed, a hold read late. (inferred: the same code paths; not simulated.)

## The single-user assumptions written down

- `docs/board.md` line 9: "An item is on your side of the board in only two ways: someone **asked** you (a request), or something **broke**". Line 100: "`to` is `user` or `pm`".
- `src/board/acting.ts` header: "of the boards running on this machine, one acts … per repository". There is no idea of another person's board.
- `src/notify/config.ts`: "one ntfy topic covers every project on the machine".
- `.agents/skills/braid-pm/SKILL.md` lines 3 and 8: the PM is "the user's proxy", with "The user, acting as CTO".
- `docs/autonomy.md` and the presets: "I look at the result" (steady). The `I` is the one user, and `BRAID.md` `autonomy:` is project-wide.
- AGENTS.md: "Agents merge only on the user's explicit request". A programme's `merge: all` is "the user's recorded, time-bound request".
- The braid skill, "Plan" step 6: "commit locally; push nothing yet". This is harmless alone and the cause of row 1 in a team.
- AGENTS.md, Impact areas: "No older braid version needs support" (row 16).

## What a team mode needs

- **Identity.** Every record write and every request names a person, not only a role. Requests ask a person (`to: user:<who>`), and answers record who answered. The person's key should already be public, because `braid-requests` is public: a GitHub login is, since PRs show it [S24]. A local user or host name is not. Today only the Git author of a record commit identifies anyone.
- **Ownership.** Each braid and programme has one owner, the person who planned it, as in Linear ("assigned to a single person at a time") [S25]. The owner's board acts for it: wakes, nudges, stalls, pushes. Others see it read-only by default.
- **Permissions.** braid needs none of its own: GitHub's write access already gates pushes and merges [S24], and CODEOWNERS can route PR reviews by path [S23]. braid needs only to scope its own switches. Hold all becomes "hold mine", with "hold the team" spelled out. Anyone can still answer anyone's question, but only when they choose to.
- **Shared versus personal state.**
  - Shared: numbers and letters, requests, holds, lifecycle, programmes.
  - Personal: T3 threads and the thread-to-person map, notifications, usage pacing, worktrees, acting leases, model provider instances, and limit thresholds as a personal override.
  - Versions: one minimum braid version for the repository.

## Options

| | Option | Rows it fixes | What it changes (code) | Cost | Single user | Migration |
|---|---|---|---|---|---|---|
| 1 | **Git-only team mode in small steps**: claim numbers on the record, a person on records, a "mine" board, scoped holds, personal model overrides, a version floor | 1, 2, 5, 6, 7, 8, 10, 11, 16 | `numbers.ts`/`edit.ts` (a claim file such as `numbers/0002.json` on `braid-requests`, written through the existing writer with fetch-and-redo, so the server decides, as committing a PEP claims its number [S21]); `requests.ts` and `holdrecord.ts` (a `who` field); `board/pm.ts` `routeOf` and `wake.ts` (act only for my threads); `holds.ts`/`start.ts` (fetch first; scope); `launch.ts` (personal instance map) | M to L in total, as 5 to 6 S/M braids | Nothing visible: the owner is always me, and "mine" is everything | Old records have no `who`: read as unowned and shown to everyone, as today |
| 2 | **Server-assigned numbers**: the braid number is the GitHub PR or issue number, as Rust RFCs do ("This is going to be the PR number") [S20] | 1, 2 | `braid new` creates a GitHub issue or draft PR first; folders and branches are named after it | M, and it ties braid to GitHub, which overlaps 0188/C | Gaps in the numbers; no planning offline or without GitHub | Existing numbers stay; new ones jump to the issue range |
| 3 | **Ids without a sequence**: random or dated ids, as request codes (`q-7f3k`) already are and as adr-tools users propose ("use dates instead of sequence") [S19] | 1, 2 | Every id parser, branch name, folder regex (`BRAID_FOLDER`, `numbers.ts:56`) and the docs | L | Loses "run 0012" and the order the user reads | All ids, branches and records keep both forms |
| 4 | **A shared store (0188/D)**: numbers, requests, holds, identity and a thread registry in one service the boards subscribe to | 1-8, 11, 16 | The record branches move behind a store interface; one service arbitrates; boards stop polling Git | L to XL, depends on D | A service to install or reach | Import the record branches; keep Git as an audit copy or retire it |

**The evidence against option 1:** adr-tools has had the same numbering bug open since 2020 with a lock file proposed and not built [S19]. File-based fixes look simple and don't get finished. braid differs because it already has a fetch-and-redo writer and a public record branch, so a claim is one more file through code that is measured to work (R1 cases 5d, 6b).

**The other options' best case:** option 2 removes the whole class of numbering collisions, with no claim step and no record format. release-please and the RFC and PEP processes all let the shared server or branch decide numbers, never the contributor's clone [S18][S20][S21]. If 0188/C makes GitHub issues the source of braids anyway, option 2 comes for free there.

## Recommendation and the smallest useful first step

Choose **option 1** and design its record format so that option 4 can take it over later. Use GitHub's merge queue for row 15 [S22] instead of building anything.

**Smallest useful first step:** follow-ups F1 and F2 together. Claim numbers and letters on the record, and read holds after a fetch. That removes the one hard failure that corrupts shared state (row 1). It also fixes a single user on two machines, so it is worth building even if teams wait. Then F3 and F4 make the board truthful for a team.

## Proposed follow-up braids

| Order | Title | Goal | Size | Rows |
|---|---|---|---|---|
| F1 | Claim braid numbers and strand letters | `braid new` and `braid strand new` write a claim file on `braid-requests` (fetch-and-redo, refused when taken) before the folder is created. The first-creation gap in `gitbranch.ts` is retried too. Offline: warn, and claim at the next write. | M | 1, 2, 3, 4 |
| F2 | Holds are read after a fetch | `braid start` and `braid launch` fetch `braid-requests` before `refuseHeld`. | S | 8 |
| F3 | A person on the record | A `who` (GitHub login, public) on requests, answers, holds and lifecycle events; a braid's and programme's owner; `braid ask --to user:<login>`; old records read as unowned. | M | 5, 8, 16 (audit) |
| F4 | The board and requests per person | The default view is mine: my braids, my programmes, questions asked of me. The acting board wakes, nudges, stalls and pushes only for threads its T3 knows (others are skipped, not marked failed); `routeOf` never escalates another person's PM question to me; Hold all is scoped to mine, with a team hold spelled out. | L (likely two strands) | 5, 6, 7, 8, 11 |
| F5 | Personal settings over `BRAID.md` | A personal map from `BRAID.md`'s model instance names to my T3's instances, and personal limit thresholds. | S | 9, 10 |
| F6 | A version floor for the repository | The record carries the newest writer's braid version, and an older CLI warns before it rewrites records. This needs 0101 (Versions and updates). | S to M | 16 |
| F7 | Docs: working as a team | Rules for teams until F1 to F4 land (push the plan branch early; one Hold all owner; same braid version), then the team mode itself. | S | all |

Each item above names the rows it fixes, and each row with a fix traces back to a follow-up. Rows 9, 13 and 14 are safe and need nothing. Rows 12 and 15 are loud, and GitHub already handles them.

## What 0188/B needs from a store (input for 0188/D)

- An **atomic counter or a unique claim**: numbers and letters handed out once, offline-tolerant (claim later, or a local range).
- **Identity**: a person on every write, authenticated, public-safe (a login, not a host or user name).
- **Queries by person**: open requests asked of X, braids owned by X, holds by X. Today every board reads everything and filters in memory.
- **A thread registry**: thread id to person and machine, so only the owner's board wakes a thread and others stop marking "send failed".
- **Change notification**: boards subscribe instead of each one fetching and acting, which removes the two acting boards of row 7.
- **An audit trail at least as good as Git's**: who, when, what, readable later. Today that is the record branch's commit history.
- **Offline writes and schema versions**: queue locally and replay, and refuse writes from a schema older than the store's (row 16).

## Against, unknowns, searched

- **Against:** candidate (c), "teams work today with rules", is likely for a team of 2 who push their plan branch at once and agree on one Hold all owner: rows 1 and 8 are then rare. Rows 5, 6 and 11 still make every board and phone show the other person's questions, so it doesn't hold past a trial. Candidate (a), "a store first", is unlikely to be needed for small teams: the Git writer held under concurrent writes (R1), and F1 to F4 need no service.
- **Unknowns:**
  - How a board actually looks with another person's braids. Settle it with a board run on R1's clones with a stub T3.
  - Whether T3 thread ids can collide across machines (assumed not: UUIDs and T3's own ids).
  - How GitHub branch protection on `main` interacts with record branches pushed by several people (assumed unprotected, as here).
  - Team sizes above 5.
- **Searched:**
  - braid's code for each "Start here" file, and `gitbranch.ts`, `pm.ts`, `wake.ts`, `acting.ts`, `launch.ts`, `thread-check.ts` that they lead to (`rg` for `takenIds`, `REASONS`, `pmGone`, `refuseHeld`, `braidHome`, `providerInstanceId`).
  - External: release-please, adr-tools issues (open list, page 1), the Rust RFC README, PEP 1, GitHub's merge queue, CODEOWNERS and assignee docs, Linear's assignment docs, and the git-push manual.
  - Set aside: changesets (its docs pages gave 404 and the README doesn't answer; log `Tried:`).
  - Not looked at: multi-agent orchestrators with team modes; no primary docs were found in the time box.
- **Sources:** `sources.md` in this folder (R1, S1 to S26).

Decisions: none (research only; the user decides on option 1 and the follow-ups).
For later items: 0188/D reads "What 0188/B needs from a store". F2 (holds read after a fetch) is also a single-user fix and could go to the inbox now. The simulation script `run/two-clones.sh` is reusable for F1 to F4: it isolates HOME, USERPROFILE, APPDATA, LOCALAPPDATA, XDG_* and `GIT_CONFIG_GLOBAL`, and turns T3 lookups off with `access: cli`.
Needs the user: none for this strand. For the braid's summary, the user's decision is whether to offer braid to teams and whether to queue F1 and F2.

## Impact

- data: `braids/0188-release-readiness-what-users-will-hit/B-teams-on-one-project/` only (report.md, sources.md, brief.md's Plan, run/, the log). No `.braid/` state or record branch of this repository was written; the simulation wrote only a scratch folder, since removed.
- docs: none edited (research only). The single-user assumptions are listed above for the follow-ups' docs boxes.

## Verified

- Two `braid new` from one `main` give the same number, and a later one after a push gives the next: `run/two-clones.txt` cases 1 and 2; log `Measured:` 2026-12-22.
- Two `braid strand new` give the same letter: `run/two-clones.txt` case 3.
- The duplicate merges into `main` without a Git conflict and `braid check` fails with exit 2: `run/two-clones.txt` case 4.
- Concurrent record and inbox writes both land on an existing branch; on first creation one stays local until its next write: `run/two-clones.txt` cases 5, 5d, 6, 6b.
- Bob answers Alice's question and the record says "the user": `run/two-clones.txt` case 5c.
- Bob's Hold all holds Alice's braid, and her `braid start` goes ahead before a fetch and is refused after it: `run/two-clones.txt` case 7; log `Found:` 2026-12-22.
- A second push of one `pm/<slug>` is refused: `run/two-clones.txt` case 8.
- The simulation caught the known bad case (same number from two clones), so it can fail: case 1.
- The gate: `braid check --changed origin/braid/0188-release-readiness-what-users-will-hit` exit 0, "braids OK: 178 braids, 328 strands" (plus the standing warning about the shipped preset `free`, not from this change).
- The diff touches only this strand's folder: `git diff --stat origin/braid/0188-release-readiness-what-users-will-hit...HEAD`: 6 files, all in this folder (brief.md, the log, report.md, sources.md, run/two-clones.sh, run/two-clones.txt).

## Assumed or not checked

- inferred: row 12, that anyone's board can hold, release or close another person's programme (the switch and the Close are in `switch.ts` and `programme.ts`, which check no person; not run).
- inferred: row 8, that Alice's start before the fetch was recorded on `braid-requests` (the run output shows the pushed branch, not the record).
- inferred: row 16, that no file in the repository records a teammate's braid version (from the `rg` search in row 16; a search shows only what it matched).
- inferred: rows 6, 7, 10 and 11 (PM routing, wakes and stalls on another person's board, provider instances, notifications), from the code cited. The simulation ran no T3 and no board, by the brief's rule.
- inferred: rows 1, 3, 7 and 8 also affect one user on two machines (the same code paths; not simulated).
- inferred: two braids with one number share `lifecycle/`, `holds/` and request ids (from `lifecycle.ts:78` and the id fields; not simulated past `braid check`).
- assumed: a team is 2 to 5 people, each with their own machine and T3, pushing to one GitHub `origin`.
- assumed: T3 thread ids don't collide across machines.
