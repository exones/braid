**Research: how could braid items connect to external trackers (GitHub issues first, Jira second), what is natural, what fights braid's model, and what are the options for the user's decision?** — answered for GitHub (docs plus read-only runs), answered from docs for Jira. This is an options report: it recommends nothing as settled.

**Answer:** There are eight options for the user to weigh, plus three mixes of them. Five are for GitHub:

- **A. Link-only:** a braid keeps one issue URL in its brief.
- **B. One-way import:** `braid new --issue <url>`.
- **C. Link plus close-on-merge:** a closing keyword in the story's PR or the braid's final PR into `main`.
- **D. Sub-issues for strands**, which braid closes itself.
- **E. Two-way sync.**

Three are for Jira:

- **J1. Jira link:** the issue key in branch names, PR titles and remote links.
- **J2. Jira import.**
- **J3. Jira write-back.**

Each option below has its pros, its cons, how complex it is to build, how fragile it is, what it costs the user to run, what changes for one person and for a team, and a first story sketch.

Three findings shape every option:

1. **Closing keywords work only on PRs into the default branch.** A strand PR into the braid branch closes nothing [G1, G20, S13]. Only a story PR or the braid's final PR into `main` can close an issue.
2. **Issue numbers fail as braid numbers.** Issues and PRs share one number sequence [S17, G2], and each new braid would need a GitHub write while online.
3. **Issues do give a shared view.** A team can see who owns a braid (the assignee) and who is working on what (linked PRs) [G1, G11, S13].

What fights braid's model:

- **Writing the brief from the tracker.** The brief has one writer per branch [S7].
- **Questions as comments.** Issue comments and Jira comments are flat, with no options or answer state [G17, J1, S4].
- **Writing status back to Jira.** Jira changes status only through workflow transitions that differ per project [J1, J7, J10].

For the team setup, every GitHub-issues design is compared with 0188/B's git-only F1 and F2 per concern, including the user's rule that a braid's questions go to the person who owns it (the team table below).

*Leaning, not a decision:* mix M1 (A + B + C) costs the least to run and couples braid least to GitHub. For teams, F1 and F2 first, with issues read as a shared view (design T1, or T2 for routing questions by owner). The user decides.

Confidence in the basis:

- **High for GitHub.** The facts come from primary docs and match a real issue closed by a PR into the default branch [S14].
- **Medium for Jira.** It is docs only, with no Jira site [J1–J14].
- **Medium for sizes.** They are inferred from the code paths named, with no prototype.

## How this was answered

- **Frame.** The decision fed is the user's "its own story" for external tasks. Per the user (via the PM, 2026-12-22), the user decides later from the full picture, so the options are laid out, each with a first story sketch, and nothing is settled.
- **Sub-questions:**
  1. Where does each braid concept land in GitHub and in Jira?
  2. Can GitHub close an issue from braid's merges?
  3. How does braid hear about changes without a server?
  4. What auth does each option need?
  5. What do tools that already sync do when the models disagree?
- **Candidates:**
  - (a) link-only with close-on-merge
  - (b) one-way import
  - (c) status write-back, braid to tracker
  - (d) two-way sync

  Before searching I assumed close-on-merge would work for strands. It doesn't [G1].
- **Method.** Two researcher subagents read the outside sources (G for GitHub, J for Jira, GitHub for Jira and Linear). I read braid's code paths from the brief's "Start here" [S1–S12] and ran `gh` read-only [S13–S15].
- **Deviation from the proof plan.** The brief asks for "one real issue and PR in this repository". exones/braid has no issues at all (0, measured [S13]), and creating one is not allowed. So the issue half used a public issue on cli/cli read-only [S14], and the PR half used this repository [S13].

## The mapping table

The fit words mean:

- **natural:** the concept maps one to one.
- **lossy:** it maps, but detail is lost or must be stored elsewhere.
- **fighting:** the tracker's model works against braid's.

| braid concept | GitHub issues | fit | Jira (from docs) | fit |
| --- | --- | --- | --- | --- |
| A braid: a story or a goal, `braids/<n>-<slug>/brief.md` [S1] | An issue (title, body, labels) [G2] | natural | An issue, often a Story or an Epic (`issuetype`) [J1] | natural |
| The braid's id `0042`, picked by braid [S1] | The issue number `#12`, picked by GitHub. Two ids, so the link must be stored [S2] | lossy | The key `PROJ-123` [J1] | lossy |
| Where the link lives | A new front-matter key: `KEYS` is closed and an unknown key throws (brief.ts:65, 129–130 [S2]). With no older braid to support (AGENTS.md "upgrade"), the new key is safe | natural | The same key holds a Jira URL | natural |
| A strand `0042/A` (one level) [S1, S7] | A sub-issue: up to 100 per parent and 8 levels, with the same owner as the parent [G4, G5] | natural | A sub-task or child issue. The hierarchy is fixed per project, and Linear reports that hierarchy mismatches "may fail" [J1, J10] | lossy |
| Status `Backlog` / `Planned` / `Working` [S1] | All three are `open`. Issue statuses (Backlog, Todo, In progress, In review) would fit, but they are a public preview [G15, G2] | lossy | Status category `new` (Backlog, Planned) and `indeterminate` (Working) [J12]. Reading this is natural | lossy |
| Status `Done`, read from the merged PR [S3, S7] | Closed, `state_reason: completed` [G2]. GitHub closes it from a PR into the default branch [G1, S14] | natural for a story or final PR | Category `done`. Writing it needs a transition that may need screen fields or more than one hop [J1]; Atlassian's own smart commit "will silently fail" on required fields [J7] | reading natural, writing fighting |
| Status `Dropped` with a why [S1, S3] | Closed, `state_reason: not_planned`, plus a comment for the why [G2, G17] | natural (needs a write) | A transition to the project's "won't do" status. Resolution can't be set by smart commits [J7] | fighting |
| A strand's PR merged into the braid branch [S7] | Keywords "are ignored, no links are created" off the default branch [G1, G20]. measured: #649 into the braid branch has empty `closingIssuesReferences` [S13]. Only braid itself could close a sub-issue (Issues write [G12]) | fighting | A remote link per PR, idempotent by `globalId`, struck through when `resolved` [J1, J13] | natural |
| A story PR or the braid's final PR into `main` [S12] | `Closes #N` in its body links it and closes the issue on merge [G1]. Read back with `closingIssuesReferences` [G19, S14] | natural | The issue key in the branch name or PR title feeds GitHub for Jira's development panel [J8] | natural |
| Lanes: Queued, Held, Needs You (not stored [S1]) | Nothing. Projects has a free single-select Status field that the API can set [G14] | lossy (don't map) | inferred: nothing. Lanes are not stored [S1], and Jira's status is per-project workflow [J1] (from docs) | lossy (don't map) |
| Labels: `kind:`, `tier:`, `ui`, `experiment`, `ask:<key>` [S1] | Labels are free text [G2]. `kind:` could map to the issue type [G2, G19] | natural | Labels and `issuetype` [J1] | natural |
| `dependencies` [S1] | Issue dependencies, `blocked_by` / `blocking` [G6] | natural | An issue link of type "blocks" [J1] | natural |
| `related` (braids only) [S1] | No typed relation. A `#n` mention makes a cross-reference event [G19] | lossy | A "relates" link type is assumed to exist in a default site; not checked | lossy |
| The brief body: Goal, Plan, Completion boxes with Proof lines [S1] | The Markdown body imports cleanly. Writing back fights the brief's one-writer rule [S7] | natural to import, fighting to sync | ADF JSON, with no Markdown converter in the docs [J11] | lossy |
| Questions and answers: a request with a kind, options A–D, a key, routing (`to`, forwarded), state from events and `doneWhen` [S4, S10] | Issue comments are flat: only `body`, with no parent or state [G17]. Discussions thread [G18], but they are a separate object | fighting | Comments are flat ADF with no parent [J1] | fighting |
| The log, report.md, review links [S1] | inferred: a closing comment linking the report at most, since a comment is only a `body` [G17] | lossy | inferred: the same, from docs: a comment's body is ADF [J1], or a remote link [J13] | lossy |
| Inbox ideas and leftovers on `braid-inbox` [S1, S7] | An open issue is an idea or bug. A `braid note --ref <issue url>` already carries the link [S8] | natural | An issue in the backlog | natural |
| `autonomy`, holds, `order`, `delivery` [S1] | inferred: nothing. No such field in the issue's fields [G2] or in `gh issue view --json` [S13] | lossy (braid-only) | inferred: nothing. No such field among the issue fields read [J1] (from docs) | lossy (braid-only) |

From the table, braid and a tracker agree on what an item is, its labels, its blockers and its final Done. They disagree on three things:

- **Who owns the text.** braid's brief is a contract with one writer per branch [S7]; an issue is edited by anyone.
- **What a strand merge means.** GitHub acts only on the default branch [G1].
- **How a question is answered.** braid's requests carry options and state [S4]; tracker comments are free text.

## Options

The sizes are rough: S is under a day, M about a day, L several days. The code they touch is named per option.

### A. Link-only

braid stores one issue URL in the brief. `braid view` and the board card show it. braid neither reads nor writes the issue.

- **Pros:**
  - The smallest change.
  - No GitHub calls at all.
  - Works offline.
  - Covers Jira too, because the key holds any URL.
- **Cons:**
  - The issue never learns about the braid.
  - The user copies the issue into `braid new` by hand.
  - Nothing closes the issue.
- **Build:** S. It adds a new front-matter key (`KEYS`, src/braids/brief.ts:65 [S2]) with its check, its writer and the docs/braids-format.md key table [S1], plus a line in `braid view` and on the board card.
- **Fragility:** almost none. A deleted issue leaves a dead link.
- **Running cost:** nothing.
- **One person:** they can see where a braid came from. **Team:** everyone sees the link once the brief is pushed. No GitHub-side view.
- **First story sketch:** "A braid can carry its issue link". The `issue:` key, its check, and its display in `view`, `list` and the board.

### B. One-way import

`braid new --issue <url>` reads the issue once (title, body and labels) and writes a Backlog braid with `issue:` set. `braid note --issue <url>` makes an inbox idea with the URL in `ref` [S8].

- **Pros:**
  - One command from issue to braid.
  - Read-only: it uses the `gh` login braid already needs [S5, G11, G12], with one call per import.
  - braid stays the source of truth.
- **Cons:**
  - A snapshot: later edits to the issue are not seen, unless a follow-up rechecks with a conditional GET, which costs nothing when unchanged [S15, G3].
  - The issue's text is the reporter's words, not a brief, so the coordinator still plans it.
- **Build:** M. It needs A plus a `gh issue view --json` read with a fake `gh` in tests, refusals (closed, already linked from an open braid), and the inbox variant.
- **Fragility:**
  - Offline or with `gh` logged out, the import refuses with the board's existing message [S5].
  - A private issue reads only if the login can.
  - Rate limits don't matter at one call per import against 5,000/h per person [G7].
- **Running cost:** nothing beyond each person's `gh` login.
- **One person:** less copying. **Team:** anyone can turn an issue into a braid. Two people importing the same issue at once both succeed, because the refusal sees only one clone's braids (inferred).
- **First story sketch:** "Start a braid from a GitHub issue". A, plus `braid new --issue` and `braid note --issue`.

### C. Link plus close-on-merge

The story's PR or the braid's final PR into `main` carries `Closes <owner>/<repo>#N`, and GitHub closes the issue when the user merges [G1, S14]. `braid handover` or `braid accept` warns when an item with an `issue:` hands over or merges a PR into `main` whose `closingIssuesReferences` [G19] lack it.

- **Pros:**
  - The issue closes with no braid write and no token.
  - It closes on the user's own merge into `main`, which is already the user's act [S12].
- **Cons:**
  - Strands can't close anything: keywords on PRs into the braid branch are ignored [G1, G20]. A goal's issue stays open until the final PR.
  - The PR body is written by an agent [S11], so a skill line is needed (`process`: skills change only on the user's request).
- **Build:** S on top of A. It adds the warning in `handover`/`accept` (one GraphQL read of the PR) and one skill line.
- **Fragility:**
  - The agent forgets the line: the warning catches it before the merge.
  - A default branch other than `main` still works, because G1 follows the default branch.
  - An issue in another repository needs the `owner/repo#N` form [G1].
  - Unlinking means editing the PR body [G1].
- **Running cost:** nothing.
- **One person:** issues close themselves. **Team:** the shared issue list shows what is finished, with no extra setup.
- **First story sketch:** "Close a braid's issue when it merges into main". A, plus the warning and the skill line.

### D. Sub-issues for strands, and braid closes what it owns

For a goal braid with `issue:`, `braid strand new --issue` links or creates a sub-issue [G4, G5]. On `braid accept` of a strand braid closes it with `completed`, and on `braid drop` with `not_planned` [G2].

- **Pros:**
  - The issue shows the braid's progress per strand (`sub_issues_summary`) [G2, S13].
  - It closes what C can't, at strand level.
- **Cons:**
  - Outward writes on every strand event (`outward`: always ask).
  - The sub-issue belongs to the same owner as the parent [G5].
  - A goal's strands are planned by the coordinator, so creating sub-issues adds GitHub noise to planning.
- **Build:** M. It adds a write path (`gh issue close`, `gh api` for sub-issues), hooks at `braid accept` and `braid drop` (lifecycle events [S3]), a `BRAID.md` opt-in, and tests with a fake `gh`.
- **Fragility:**
  - A write fails offline or on a missing permission, which leaves braid Done and the issue open. It needs retry-at-next-write, as the record branches do [S1].
  - Content-creating limits of 80/min and 500/h [G7] are far off for one team.
  - Whose token writes is a team question (0188/B).
- **Running cost:** each person's token needs Issues write [G12]. No money.
- **One person:** a visible checklist on the issue. **Team:** everyone sees strand progress in GitHub. Writes come from whoever runs the accept.
- **First story sketch:** "Strands as sub-issues". An opt-in setting, linking sub-issues, and closing on accept and drop.

### E. Two-way sync

braid and the issue update each other: status, labels, text, and comments as questions.

- **Pros:**
  - Anyone can work from GitHub alone.
  - The fullest shared view.
- **Cons:**
  - It fights the brief's one writer per branch [S7].
  - Requests carry options, `to` and state, which flat comments can't hold [S4, G17].
  - GitHub issue statuses are a preview, "subject to change" [G15].
  - Every answer becomes a public post.
- **Build:** L or more per tracker. It needs polling with `since`/ETag [G2, G3], because webhooks need a public URL and `gh webhook forward` is "not supported for use in production" [G10]. It also needs sync state in `.braid/`, a conflict rule, and a Markdown parser for answers.
- **Fragility:**
  - Highest of all options. Events are best-effort and unordered [G16].
  - Conflicting edits have no rule; even Linear documents none [J9].
  - Someone working offline or behind diverges until the next poll.
- **Running cost:** Issues write per person, a poller running (the board), and upkeep as the preview API changes [G15].
- **One person:** little gain over B + C. **Team:** a GitHub-only teammate can take part, at the cost of every row above.
- **First story sketch:** "Sync braid status to the issue". One-way status labels on start and drop first, only after D.

### J1. Jira link

The issue key goes into the braid branch name or the PR title, so GitHub for Jira shows the development panel (from docs [J8]). Optionally, braid adds a remote link per PR, upserted by `globalId` and shown struck through once `resolved` (from docs [J1, J13]).

- **Pros:**
  - The key-in-name part needs no braid call to Jira.
  - from docs: Atlassian's own app does the work [J8].
- **Cons:**
  - from docs: the panel comes from the GitHub for Jira integration, which is set up on the Jira site [J8].
  - from docs: a remote link is a write, `POST /issue/{key}/remotelink` [J1].
  - Branch names today are `braid/<n>-<slug>` [S7], so the key must go in the slug or the PR title.
- **Build:** S for the key in the PR title (a skill line, `process`). M for remote links (an API token, a write, a fake Jira in tests).
- **Fragility:**
  - The key-in-name part is low: a missing key just doesn't show.
  - from docs: remote links meet per-issue write limits of "20 write operations per 2 seconds" [J2], and a 413 when an issue's link cap is reached [J1].
- **Running cost:** from docs: the GitHub for Jira app on the site [J8]. For remote links, an API token per person for basic auth, "for simple scripts" [J4].
- **One person and team:** Jira users see the PRs without braid.
- **First story sketch:** "Jira keys on braid PRs". The skill line and a `braid view` hint.

### J2. Jira import

`braid new --issue https://<site>.atlassian.net/browse/KEY` reads `GET /rest/api/3/issue/{key}` (from docs [J1]) and writes a Backlog braid.

- **Pros:**
  - The same flow as B for Jira teams.
  - Read-only.
- **Cons:**
  - from docs: the description is ADF JSON, and Markdown conversion loses detail [J11].
  - from docs: the status category keys come from a Server page [J12].
  - from docs: `/search` is being removed [J1], so any list uses `/search/jql`.
- **Build:** M. It adds an HTTP client, an API token in the OS keyring as braid keeps its T3 token (0188/A), an ADF-to-Markdown converter, and a fake Jira in tests.
- **Fragility:**
  - Offline, the import refuses.
  - from docs: API-token traffic stays under the burst limits only [J2].
  - from docs: deprecations need upkeep [J1].
- **Running cost:** from docs: an Atlassian account and API token per person [J4]. OAuth 3LO instead needs a registered app and rotating refresh tokens [J5]. Connect is a dead end after January 31, 2027 [J6].
- **One person and team:** as in B.
- **First story sketch:** "Start a braid from a Jira issue".

### J3. Jira write-back

braid moves the Jira issue by status category on start, Done and Dropped. It reads the transitions on offer (`expand=transitions.fields`, from docs [J1]) and takes one hop. If a hop needs screen fields or isn't offered, it refuses with a message.

- **Pros:** Jira boards show braid's progress.
- **Cons:**
  - from docs: status changes only through transitions, which may need screen fields, may take several hops, and depend on the user's *Transition issues* permission [J1].
  - from docs: Atlassian's own smart commits "silently fail" on required fields [J7].
  - from docs: Linear leaves the issue unchanged on an unmapped status [J10].
  - inferred: Dropped maps to a project-specific "won't do" status, since statuses are per workflow and only the category is fixed [J1, J12] (from docs).
- **Build:** L. It needs transition discovery per project, a mapping in `BRAID.md`, error reporting, and a fake Jira with workflows.
- **Fragility:**
  - inferred: high. A workflow change by a Jira admin changes the transitions on offer [J1] (from docs), so the mapping breaks unless braid checks each time.
  - from docs: per-issue write limits apply [J2].
  - Offline writes are lost unless queued.
- **Running cost:** from docs: a token whose user has *Transition issues* [J1]; inferred: upkeep per Jira project workflow.
- **One person:** rarely worth it. **Team:** the Jira board stays true for non-braid colleagues.
- **First story sketch:** "Move the Jira issue on start, Done and drop". Opt-in, one hop, refuse otherwise.

### Mixes

- **M1 = A + B + C: link, import, close on merge.** This was the first draft's pick; it is now one option. Build M (about a day). No writes, no new accounts. It loses nothing offline except the import.
  - *First story sketch* (kept from the first draft): "Link a braid to a GitHub issue: import it, and close it on merge into `main`".
    - an optional `issue` key, checked by `braid check`, shown by `braid view`, documented in docs/braids-format.md;
    - `braid new --issue <url>` reads `gh issue view --json title,body,labels,state,url` [G11, S13] and writes a Backlog braid; it refuses a closed issue or one already linked from an open braid; `braid note --issue <url>` makes an inbox idea;
    - `braid handover` and `braid accept` warn when a PR into `main` lacks the closing reference [G19], and a skill line writes `Closes <owner>/<repo>#N` (needs the user's go);
    - the board card and `braid list` show the link, with no extra GitHub call per refresh [S5, S6];
    - tests use a fake `gh`.
- **M2 = M1 + D:** adds strand-level closing and progress, at the cost of outward writes and a write token. Build M + M.
- **M3 = M1 + J1 + J2:** the same flow for Jira teams, read-only plus key-in-title. Build S + M on top of M1.
- **Comments as questions** is left out of every mix: each answer would be a public post that can't carry options or state [G17, S4]. A smaller variant is one closing comment linking the report at Done (S, outward).
- **Other trackers, one line each:**
  - **GitLab issues** is assumed to work like GitHub, but GitLab's closing patterns were not read. GitLab issues don't show in Jira's panel [J15].
  - **Linear** brings its own GitHub sync and magic words [J9], so A is enough.

## The team setup: GitHub-issues designs per concern

The setup is the user's (2026-12-22): each person runs their own T3 and braid board, all on one GitHub repository. The user's added constraint: "if I took the implementation, it's me who answers and not the team". A braid's questions go to the person who owns it.

The columns are the designs compared:

- **Git only:** 0188/B's F1 (claim numbers and letters on `braid-requests`, M) and F2 (read holds after a fetch, S), with B's later F3 (a person on the record, M), F4 (board and requests per person, L) and F5 (personal settings, S) [S16]. 0188/E lays out the git-only designs per concern, so its designs sit in this column. C doesn't wait for E.
- **T1. Issues as a shared view:** M1, plus the board reads each linked issue's assignees. Read-only.
- **T2. Issues as the owner:** T1, plus the issue's assignee is the braid's owner. braid routes the braid's requests to that person. The requests stay on `braid-requests`.
- **T3. Issues as the store:** braid ids are issue numbers, questions are issue comments, holds and status are labels.

| Concern | Git only (B; E's designs here) | T1 shared view | T2 assignee is owner | T3 issues as store |
| --- | --- | --- | --- | --- |
| **Numbering** (braid numbers, strand letters) | F1 solves it: a claim on the record, M. Offline it claims at the next write. B rows 1–2 [S16] | Not addressed | Not addressed | Solves it only if ids become issue numbers. Ids jump, because issues and PRs share one sequence: measured [S17], [G2]. One write per `braid new` [G7, G12], no `braid new` offline, and every existing id renumbered. B option 2 [S16] |
| **Requests and questions** (everyone's board lists everyone's) | F3 + F4: a `who` on records and a "mine" view, M + L. B row 5 [S16] | Not addressed | Partly, inferred: the assignee [S17] gives the owner that braid could filter "mine" by (the owner is what B's F3 adds [S16]). F4's view is still needed (B row 5 [S16]) | Questions as comments: flat, no options or state [G17, S4]. Every answer is a public post. Answers are parsed from free text |
| **Per-person requests: the owner answers, not the team** (own row) | F3's owner field and `braid ask --to user:<login>`. The owner is set in the record when the person starts the braid. B row 5, F3 [S16] | Not kept: assignees are shown, not used | Kept: the request's `to` is the assignee's login. Several assignees are possible (a list [S17]), so braid takes the first or refuses. No assignee falls back to the starter. Cost: one assignee read per ask (a 304 is free [S15, G3]). Offline it uses the last read | Kept through an @mention of the assignee (notification assumed, not read), at T3's costs |
| **Holds** (Hold all reaches others; stale refs) | F2 (fetch first, S), then F4's scoped holds. B row 8 [S16] | Not addressed | Partly, inferred: "Hold all mine" could scope by assignee [S17]. F4's scoped holds are still needed (B row 8, F4 [S16]) | inferred: a "held" label [G2]. That means an online read before every start (`braid start` checks holds before acting, B row 8 [S16]) and Issues write for everyone to set it [G12]: the costliest cell |
| **Ownership** (whose braid) | F3: owner on the record, M [S16] | Shown in GitHub's UI to everyone, braid users or not [G2, G11]. One conditional list call per refresh [S15, G7] | Decided by GitHub: assigning needs Issues write [G12], or the person assigns themselves in GitHub. Ownership moves out of git's audit trail [S16 store needs] | As T2 |
| **Who is working on what** | F4's "mine" view, inside braid only | Open, assigned issues with linked PRs in the Development sidebar [G1, G11]. Visible without braid. Goes stale for unlinked braids | As T1 | As T1 |
| **Boards and T3 per person** (whose PM, acting boards, thread ids) | F4 with a thread registry, L. B rows 6, 7, 17 [S16] | Not addressed: T3 threads aren't on issues | Partly, inferred: the assignee [S17] says whose board should act on a braid, but thread ids still need F4's registry (B rows 7, 17 [S16]) | Not addressed. Webhooks need a public URL [G10], so boards still poll |
| **Notifications** (my phone gets your questions) | F4: push only "mine". B row 11 [S16] | GitHub notifies assignees and mentions on issue activity (assumed, not read). This doesn't cover braid's own pushes | braid pushes only requests whose owner is me | GitHub notifications for every question, through comments, with row 2's costs |
| **Pacing** (usage limits) | Per person already; safe. B row 9 [S16] | Not affected | Not affected | Not affected |
| *Size* | F1 M + F2 S (then F3 M, F4 L) | M1 (M) + an assignee read (S) | T1 + routing by assignee in `routeOf` and `braid ask` (M) | L or more: an id scheme change, comment parsing, labels |
| *Fragility* | Git push races are retried; offline writes are queued (B) | Low: read-only; stale when offline | Medium: one person behind sees an old assignee until the next read. An issue with no assignee or several needs a rule | High: every write online, rate limits on comments (80/min, 500/h [G7]), and edits by anyone |
| *Running cost* | None beyond Git | Each person's `gh` login | Each person's `gh` login; Issues write to assign from braid [G12] | Issues write for everyone; upkeep as GitHub's preview APIs change [G15] |
| *One person versus team* | Fixes one person on two machines too (B) | One person: a link. Team: a GitHub view | One person: no change. Team: questions reach the owner | One person: much more GitHub noise. Team: GitHub-only colleagues can join |

What the table shows, without choosing:

- Only git (F1, F2) addresses numbering and holds cheaply.
- Issues add the GitHub-visible "who owns, who works on what" (T1).
- T2 gives the user's per-person-request rule a single source, the assignee, at a small read cost.
- T3 moves ids, ownership and questions out of git's audit trail. That conflicts with what B and 0188/D require of a store [S16].

*Leaning, not a decision:* F1 + F2 first, then T1 or T2 on top, with F3 if the owner should live in git rather than GitHub.

## Verified

- Closing keywords act only on the default branch, and both PRs here have no closing references:

  ```
  gh pr view 639 --json number,baseRefName,headRefName,state,closingIssuesReferences,mergedAt
  {"baseRefName":"main","closingIssuesReferences":[],"headRefName":"braid/0183-a-calmer-questions-panel","mergedAt":"2026-12-22T11:43:04Z","number":639,"state":"MERGED"}
  gh pr view 649 --json number,state,baseRefName,closingIssuesReferences
  {"baseRefName":"braid/0188-release-readiness-what-users-will-hit","closingIssuesReferences":[],"number":649,"state":"MERGED"}
  ```

  Docs: [G1], [G20]. Log `Found:` 2026-12-22.
- exones/braid has no issues, so the issue check used cli/cli:

  ```
  gh api -X GET search/issues -f q="repo:exones/braid is:issue" --jq '.total_count'   ->  0
  gh api -X GET search/issues -f q="repo:exones/braid is:pr" --jq '.total_count'      ->  649
  gh api 'repos/{owner}/{repo}' --jq '{default_branch, has_issues, visibility}'      ->  {"default_branch":"main","has_issues":true,"visibility":"public"}
  ```

  Log `Found:` 2026-12-22.
- A real issue closed by a PR into the default branch, read-only on cli/cli:

  ```
  gh issue list -R cli/cli --state closed --search "linked:pr reason:completed" --limit 1 --json number,state,stateReason,closedAt,closedByPullRequestsReferences,...
  -> #15387 "CLOSED" "COMPLETED" closedAt 2026-12-18T16:53:42Z, closedByPullRequestsReferences [#15389]
  gh pr view 15389 -R cli/cli --json number,baseRefName,state,closingIssuesReferences,mergedAt
  -> {"baseRefName":"trunk","closing":[15387],"mergedAt":"2026-12-18T16:53:40Z","number":15389,"state":"MERGED"}
  gh api -X GET repos/cli/cli --jq .default_branch   ->  trunk
  ```

  This is [S14].
- A conditional GET with the issue's ETag costs no rate limit:

  ```
  gh api -X GET repos/cli/cli/issues/15387 -i                                   ->  Etag: W/"d9d8…99e1", X-Ratelimit-Remaining: 4909
  gh api -X GET repos/cli/cli/issues/15387 -i -H 'If-None-Match: W/"d9d8…99e1"'  ->  HTTP/2.0 304 Not Modified, X-Ratelimit-Remaining: 4909
  ```

  This is [S15], with log `Measured:` 2026-12-22.
- Issues and PRs share one number sequence, and assignees can be read:

  ```
  gh api -X GET 'repos/cli/cli/issues?state=all&per_page=3' --jq '[.[] | {number, is_pr: (.pull_request != null)}]'
  -> [{"is_pr":true,"number":15421},{"is_pr":true,"number":15420},{"is_pr":true,"number":15419}]
  gh issue list -R cli/cli --state open --limit 3 --json number,assignees
  -> [{"assignees":[],"number":15411},{"assignees":[],"number":15401},{"assignees":[],"number":15394}]
  ```

  This is [S17].
- `gh issue view --json` offers the fields the import and the later steps need (26 fields, including `blockedBy`, `closedByPullRequestsReferences`, `issueType`, `parent`, `stateReason`, `subIssues`). This is [S13]; gh 2.103.3.
- The front matter refuses unknown keys, so a new `issue` key needs a CLI change: src/braids/brief.ts:65 and :129–130 [S2].
- Docs: none edited. The diff touches only this strand's folder (`git diff --stat` in the PR).
- The gate, `braid check --changed braid/0188-release-readiness-what-users-will-hit`, exits 0. A braids-only PR runs no npm gate (the brief's Completion).

  ```
  braids OK: 178 braids, 328 strands
  warning: shipped preset free: preset free lets the agents decide security, data, outward (allowed; make sure it is meant)
  ```

  The warning is about the shipped `free` preset, not this strand.

## Assumed or not checked

- from docs: every Jira claim [J1–J14]. No Jira site was used.
- inferred: Jira Cloud's status category keys match the Server page [J12].
- assumed: a "relates" issue link type exists in a default Jira site.
- inferred: the sizes (M first story; S, M, M, S, L later) are from the code paths named, not from a prototype.
- not checked: whether a closing keyword in a strand's commit message closes the issue once the braid branch merges into `main` with a merge commit. G1 says a commit keyword closes "when you merge the commit into the default branch", but nothing here ran it, and it would need an issue to be created.
- not checked: GitHub issue statuses' write path. G15 and G16 disagree, and the feature is a preview. No option relies on it.
- not checked: GitLab issues' closing patterns (one-line note only).
- assumed: GitHub notifies assignees and @mentioned people. This is common knowledge, but no GitHub notifications page was read (team table, rows 5 and 11).
- inferred: the team table's cells beyond B's measured rows. They rest on B's report [S16] and the sources named per row, with no two-person run here. 0188/E's git-only designs were not read: E runs in parallel.
- inferred: the mapping-table cells marked `inferred:` (lanes, the log, `autonomy`/holds/`order`/`delivery`), from the fields read [G2, S13, J1]: no field for them was found.
- inferred: the team table's T2 "Partly" cells and T3's "held" label cell, built from the assignee read [S17], B's rows [S16] and [G12]; not run.
- inferred: in J3, the "won't do" mapping, the breakage after a workflow change, and the upkeep per workflow.
- inferred: the sizes, fragility and running costs per option. They come from the code paths and sources named, with no prototype.

For later items: the skill line of options C and M1 ("write `Closes <owner>/<repo>#N` in a story or final PR whose braid has `issue:`") changes `.agents/skills/`, which needs the user's ask. It is proposed here, not made.

Needs the user: the choice among the options and team designs above. Two decisions come with some of them:

- `process`: the skill line that options C, J1 and M1 need.
- `outward`: whether braid may write to GitHub issues (D, E) or to Jira (J1 remote links, J3).

## Impact

no impact outside its own code
