**Research: how should braid items connect to external trackers (GitHub issues first, Jira second), what is natural, what fights braid's model, and what is the smallest first step?** — answered for GitHub (docs plus read-only runs), answered from docs for Jira

**Answer:** The smallest first step that gives the most is **link-only plus a one-way import**. It gives every braid an optional link to one issue, kept in its brief. `braid new --issue <url>` makes a braid from an issue: title, body and labels read once with the user's `gh` login. The issue closes when the braid's work reaches `main`, because GitHub itself acts on a `Closes <owner>/<repo>#<n>` line in the story's PR or the braid's final PR [G1]. That needs no write token, no webhook and no server, and braid stays the source of truth.

The parts of a tracker that fight braid are these:

- **Close-on-merge for strands.** GitHub ignores closing keywords on PRs into a non-default branch, and strands merge into the braid branch [G1, G20, S7].
- **Status write-back to Jira.** Jira sets status only through workflow transitions that differ per project [J1, J7, J10].
- **Two-way sync of the brief and of questions.** The brief has one writer per branch [S7]. Issue and Jira comments are flat, with no options or answer state [G17, J1, S4].

The first story is about M size; the Jira import is a later M.

For the team setup (each person with their own T3 and board on one repository), GitHub issues help only partly. They give a shared view of who owns what and who works on what. They don't fix 0188/B's hard collisions: numbering, holds, whose PM and acting boards. B's git-only F1 and F2 fix those, and they come first. See "The team setup" below.

Confidence in the basis:

- High for the GitHub facts. They come from primary docs, and a run of one real issue closed by a PR into the default branch matches them [S14].
- Medium for Jira. It is docs only: no Jira site was used, as the brief requires, and some status-category facts are from Server docs [J12].
- Medium for the sizes. They are inferred from the code paths named below, not from a prototype.

## How this was answered

- **Frame.** The decision fed is the user's "its own story" for external tasks: which first story, and in which order the later ones come.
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
| Lanes: Queued, Held, Needs You (not stored [S1]) | Nothing. Projects has a free single-select Status field that the API can set [G14] | lossy (don't map) | Nothing | lossy (don't map) |
| Labels: `kind:`, `tier:`, `ui`, `experiment`, `ask:<key>` [S1] | Labels are free text [G2]. `kind:` could map to the issue type [G2, G19] | natural | Labels and `issuetype` [J1] | natural |
| `dependencies` [S1] | Issue dependencies, `blocked_by` / `blocking` [G6] | natural | An issue link of type "blocks" [J1] | natural |
| `related` (braids only) [S1] | No typed relation. A `#n` mention makes a cross-reference event [G19] | lossy | A "relates" link type is assumed to exist in a default site; not checked | lossy |
| The brief body: Goal, Plan, Completion boxes with Proof lines [S1] | The Markdown body imports cleanly. Writing back fights the brief's one-writer rule [S7] | natural to import, fighting to sync | ADF JSON, with no Markdown converter in the docs [J11] | lossy |
| Questions and answers: a request with a kind, options A–D, a key, routing (`to`, forwarded), state from events and `doneWhen` [S4, S10] | Issue comments are flat: only `body`, with no parent or state [G17]. Discussions thread [G18], but they are a separate object | fighting | Comments are flat ADF with no parent [J1] | fighting |
| The log, report.md, review links [S1] | A closing comment linking the report at most | lossy | The same, or a remote link [J13] | lossy |
| Inbox ideas and leftovers on `braid-inbox` [S1, S7] | An open issue is an idea or bug. A `braid note --ref <issue url>` already carries the link [S8] | natural | An issue in the backlog | natural |
| `autonomy`, holds, `order`, `delivery` | Nothing | lossy (braid-only) | Nothing | lossy (braid-only) |

From the table, braid and a tracker agree on what an item is, its labels, its blockers and its final Done. They disagree on three things:

- **Who owns the text.** braid's brief is a contract with one writer per branch [S7]; an issue is edited by anyone.
- **What a strand merge means.** GitHub acts only on the default branch [G1].
- **How a question is answered.** braid's requests carry options and state [S4]; tracker comments are free text.

## Options

| | A. Link-only | B. Link + one-way import (recommended) | C. B + status write-back | D. Two-way sync |
| --- | --- | --- | --- | --- |
| What it does | Stores the issue URL in the brief. The story or final PR body gets `Closes <owner>/<repo>#N`, and GitHub closes the issue on the merge into `main` [G1]. `braid view` and the board show the link | A, plus `braid new --issue <url>` makes a Backlog braid from the issue (title, body as Goal context, labels), and `braid note --issue <url>` makes an inbox idea | B, plus braid writes the issue: label or status on start, `not_planned` on drop, closing strand sub-issues on accept. For Jira, transitions by status category | The tracker and the brief edit each other: status, text, comments as questions |
| Auth | None for braid: the user's merge closes it | Read through the user's `gh` login (`gh issue view --json`, Issues read [G11, G12]), the same path as the board's `gh pr list` [S5]. Jira: an API token for basic auth, "for simple scripts" [J4] | Issues write [G12]. Jira: a token whose user has *Transition issues* [J1] | The same as C, plus polling every issue |
| Polling or webhooks | Neither | One read at import. Later, "changed since import" with a conditional GET: a 304 costs no rate limit (measured [S15], [G3]) | Writes at braid's own events: start, drop, accept, done [S3] | Polling with `since`/ETag [G2, G3], or `search/jql` for Jira [J1]. Webhooks need a public URL; `gh webhook forward` is "not supported for use in production" [G10], and Jira's REST webhooks expire after 30 days and are app-only [J3] |
| Where the key lives | A new front-matter key, for example `issue: https://github.com/o/r/issues/12` (one URL also covers `https://<site>.atlassian.net/browse/PROJ-1`) [S2] | The same | The same, plus sub-issue URLs on strands | The same, plus sync state (last seen `updated_at`/ETag) in `.braid/` |
| What fights braid | Nothing. Strands close nothing on GitHub [G1], which is right, since the braid isn't done | Issue edits after import are not seen (a snapshot). The issue body is the user's words, not a brief: the coordinator still plans it | Outward writes are a stop case ("security, data, outward: always ask", the steady preset). Jira transitions differ per project and may need screen fields [J1, J7]. GitHub issue statuses are a preview [G15] | The one-writer brief [S7]. Requests with options against flat comments [S4, G17]. ADF against Markdown [J11]. Best-effort, unordered events [G16] |
| Failure modes | The keyword is missed because an agent wrote the PR body [S11]. The default branch isn't `main` (G1 follows the default branch, so it still works). An issue in another repository needs the `owner/repo#N` form [G1] | Offline or `gh` not logged in: import refuses with S5's message. A private issue: `gh` reads it if the login can. A deleted issue: the link goes stale | Rate limits on writes: 80/min and 500/h content-creating [G7]; Jira's per-issue limit of 20 writes per 2 s [J2]. A failed transition leaves the item half-synced, as Linear documents [J10] | Conflicting edits with no rule, which even Linear doesn't document [J9]. Duplicate events [G16, J3]. Offline drift |
| Size | S | M (the recommendation) | M for GitHub, L for Jira | L+ for each tracker; not recommended |
| Overlap with 0188/B (teams) | A shared issue list shows a team what exists and what is closed | An issue's assignee is a natural "who owns it", but identity is left to B | Writes need a decision on whose token writes. B decides identity | B's shared store (0188/D) would be the place for sync state |

**Which first step gives the most with the least coupling:** B.

- inferred: A alone saves the user nothing at the start: they still copy the issue into `braid new` by hand. B adds one read call per import and no write.
- inferred: C adds the outward writes the steady preset says always to ask about. Its Jira half fights the workflow model.
- inferred: D makes braid's brief one of two writers, which breaks "one writer per branch" [S7].

Linear's own sync gives up on unmapped statuses and failed Jira constraints [J10]. A small CLI would not do better.

## The recommended first story

**Title:** Link a braid to a GitHub issue: import it, and close it on merge into `main`

**Goal:** A user with a GitHub issue can start a braid from it in one command, the braid shows where it came from, and the issue closes when the braid's work merges into `main`, without braid writing to GitHub.

**Completion sketch:**

- [ ] A new optional front-matter key `issue` holds one issue URL (GitHub or a Jira browse URL). `braid check` validates its shape, `braid view` prints it, and docs/braids-format.md documents it. Code: `KEYS` in src/braids/brief.ts:65 [S2], the writer, and the key table in docs/braids-format.md [S1].
- [ ] `braid new --issue <url>` reads the issue with `gh issue view --json title,body,labels,state,url` [G11, S13] and writes a Backlog braid. The title is the issue's, the body is quoted under the Goal as the issue's words, and `issue:` is set. It refuses a closed issue or one already linked from another open braid. `braid note --issue <url>` makes an inbox idea with the URL in `ref` [S8].
- [ ] The story or final PR carries the closing line. `braid handover` or `braid accept` warns when an item with a GitHub `issue` hands over or merges a PR into `main` whose `closingIssuesReferences` [G19] lack it. A skill line tells the coordinator and worker to write `Closes <owner>/<repo>#N` in that PR's body. Skills change only on the user's ask, so the story needs the user's go for this line.
- [ ] The board's card and `braid list` show the issue link. They read no issue state, so there is no extra GitHub call per refresh [S5, S6].
- [ ] Tests use a fake `gh` (as the board's GitHub tests do). No real issue is created in tests.

**Size:** M. That is about one day:

- the key and its check: S
- the import read: S
- the handover warning: S
- docs and one skill line: S

**Dependencies:** none. It uses the `gh` login braid already needs [S5].

## Later braids, in order

1. **Show "the issue changed since import"** (S). braid keeps the ETag or `updated_at` from the import. `braid view` and the board recheck with a conditional GET: a 304 costs nothing [S15, G3]. It traces to Option B's failure mode "edits after import are not seen".
2. **Strands as sub-issues, and a drop closes the issue** (M). For a goal braid with `issue:`, `braid strand new --issue` links a sub-issue. On `braid accept` of a strand, or on `braid drop`, braid closes the sub-issue or the issue (`completed` or `not_planned` [G2]), but only where the project opts in with a `BRAID.md` setting. This is an outward write, so it needs the user's decision on the setting and on whose token writes (0188/B). It traces to Option C (GitHub), the only GitHub way to close strand-level issues [G1].
3. **Import from Jira, read-only** (M, from docs). `braid new --issue https://<site>.atlassian.net/browse/KEY` reads it through `GET /rest/api/3/issue/{key}`, with an API token in the OS keyring the way braid already keeps its T3 token (0188/A, S9 there). The description is converted from ADF to Markdown, with loss marked [J11]. It traces to Option B (Jira).
4. **Jira link on PRs** (S). The issue key goes into the braid branch name or the PR title so that GitHub for Jira shows the development panel with no braid writes [J8]. Optionally, a remote link per PR upserted by `globalId` [J1, J13]. It traces to Option A (Jira).
5. **Jira status write-back by category** (L, only if users ask). braid reads the transitions on offer (`expand=transitions.fields`) and takes one hop to the target category. If a hop needs fields or isn't available, it refuses with a message and never retries silently [J1, J7, J10]. It traces to Option C (Jira).
6. **Not planned: two-way sync** (Option D). It is reconsidered only if 0188/D brings a shared store and 0188/B a team identity, and even then only for status, never the brief text or the questions.

Comments as questions (the user's "comments as questions") stays out of every step above. Mirroring an answered decision into an issue comment would be an outward post on every answer, and the comment can't carry the options or the state [G17, S4]. If wanted, it is a later S item: one closing comment linking the report at Done.

Other trackers, one line each:

- **GitLab issues:** the same shape as GitHub (closing patterns on the default branch are assumed, not read). GitLab's Jira integration doesn't show GitLab issues in Jira's panel [J15].
- **Linear:** it brings its own GitHub sync and magic words [J9], so a link-only key is enough.

## The team setup: do GitHub issues help?

The setup is the user's (2026-12-22): "Each person runs its own T3 and braid board BUT they work on the same project". The question is whether GitHub issues, used as the shared store, fix 0188/B's collisions better than B's git-only first steps:

- F1 claims braid numbers and strand letters on `braid-requests` (M).
- F2 reads holds after a fetch (S).

B's later git steps are F3 (a person on the record, M), F4 (the board and requests per person, L) and F5 (personal settings over `BRAID.md`, S) [S16].

**Plain answer: partly.** GitHub issues help with what humans see: who owns which braid, who is working on what, and GitHub's own notifications, in a list every teammate already has. They don't fix the collisions that break things. Numbering is fixed by issues only if the issue number becomes the braid id. That costs a GitHub write and a network round trip for every new braid, and the ids jump, because issues and PRs share one sequence (measured below). Holds, whose PM, acting boards, threads and model names live in T3 and on braid's record, and an issue has nowhere to hold them. So F1 and F2 come first, and issues come on top as an optional shared view (the first story above, plus an assignee read), not as the store.

Each row says which approach solves the collision:

- **git (F…):** B's git-only steps solve it.
- **issues:** GitHub issues as the store solve it.
- **neither:** neither does; an issue has no place for it.

| B row | Collision | Solved by | GitHub issues as the store: how, and the cost | Evidence |
| --- | --- | --- | --- | --- |
| 1 | New braid numbers: two people get the same `0002` | git (F1). Issues also solve it, at a higher cost | Possible only if the braid id is the issue number (B's option 2). Costs: one issue create per `braid new`, which needs Issues write per person [G12] and counts against 80/min and 500/h content-creating [G7]. No `braid new` offline (F1 claims at the next write). Numbers are shared with PRs, so ids jump (this repository would start at about 650). Every existing id and folder is renumbered or kept as a second scheme. The id moves out of git into GitHub | B row 1, F1 [S16]; measured: cli/cli's latest numbers 15421, 15420, 15419 are all PRs, so one sequence [S17]; [G2] "every pull request" is an issue |
| 2 | New strand letters | git (F1) | Sub-issues have numbers, not letters [G4]. A strand id would become an issue number, with the same costs as row 1 per strand | B row 2 [S16]; [G4, G5] |
| 3, 4 | `braid-requests` and `braid-inbox` writes, and the first-creation gap | git (F1 retries the gap) | No help: these are braid's own records, and issues don't replace a Git branch's fast-forward check | B rows 3–4 [S16] |
| 5 | Whose questions: everyone's Needs You shows everyone's questions | git (F3 + F4) | A question as an issue comment can @mention a person, and GitHub notifies them (assumed, not read). But comments are flat, with no options, state or `doneWhen` [G17, S4]. Every question becomes an outward post, which is a stop case, and it is limited by the content-creating cap [G7]. Answers would be parsed from free text | B row 5 [S16]; [G17]; [S4] |
| 6 | Whose PM: another person's PM question escalates to me | neither (git F4) | No help: routing goes by T3 thread ids that only the owner's T3 knows. An issue's assignee could name the person, but F3 does that in the record | B row 6 [S16] |
| 7 | Two acting boards wake, nudge and mark stalls on each other's threads | neither (git F4 with a thread registry) | No help: wakes are T3 sends. Issue webhooks need a public URL, and `gh webhook forward` is not for production [G10], so boards would still poll | B row 7 [S16]; [G10] |
| 8 | Holds: Bob's Hold all holds Alice's braids, and Alice's stale refs miss it | git (F2, then F4 for scoped holds) | No help: a hold is a control for agents read before `braid start`, and an issue has no place for it. A "held" label could show it, but a label read before every start costs an online call and needs everyone's write | B row 8 [S16] |
| 9 | Usage pacing | not needed (safe today) | Nothing to fix: pacing is per person's own accounts | B row 9 [S16] |
| 10 | Models: `BRAID.md` names my T3's provider instances | git (F5) | No help: this is T3 configuration | B row 10 [S16] |
| 11 | Notifications: my phone gets your questions | git (F4). Issues help partly | GitHub already notifies assignees and @mentions per person (assumed, not read), for free, with no braid push setup. It helps only for what is posted on issues (row 5's costs). braid's own push still needs F4's "mine" | B row 11 [S16] |
| 12 | Programmes: every board shows every `pm/*` and its Hold, Go and Close | git (F3 owner + F4) | No help: a programme is a plan branch. A tracking issue per programme could show its owner, but it is a second copy | B row 12 [S16] |
| 16 | Skill and CLI versions differ per person | git (F6) | No help | B row 16 [S16] |
| 17 | Thread ids mean nothing in another person's T3 | neither (git F4's registry) | No help | B row 17 [S16] |
| — | **Ownership: whose braid is it** | git (F3). Issues solve it too, cheaply | The issue's assignee is GitHub's "whose" [G2, G11], shown in GitHub's UI to anyone, including teammates without braid. Costs: one `gh issue list --json number,assignees` per board refresh, conditional (a 304 is free [S15, G3]) and 1 call against 5,000/h per person [G7]. Reading needs only each person's own `gh` login. Assigning needs Issues write, or the person self-assigns in GitHub. Offline it shows the last read. Ownership then lives in GitHub, not in the git record | `gh issue view --json` has `assignees` [S13]; measured: `gh issue list -R cli/cli --json number,assignees` returns them [S17] |
| — | **Who is working on what** | issues (with the first story), alongside git (F4's "mine") | An open, assigned issue with its linked branch or PR in the Development sidebar [G1, G11] shows the team's work in GitHub with no braid installed. The first story gives each braid its issue link, and a strand's or braid's PR links to it. Costs: as for ownership. It goes stale if a braid isn't linked to an issue | first story above; [G1, G11] |

What moves out of git if issues become the store: ids (row 1), ownership and assignment, and the question thread (row 5). That breaks B's and 0188/D's requirement of an audit trail at least as good as Git's [S16]: issue edits keep no history braid can read, and comments can be edited or deleted.

**inferred: the order for a team.** First F1 and F2 (git, M + S), which fix the hard failures. Then this braid's first story (issue link and import, M), plus an assignee read on the board card (S), for the shared view. Then F3 and F4. GitHub issues as the id or question store is not recommended.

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
- inferred: the team table's verdicts beyond B's measured rows. They rest on B's report [S16] and the sources named per row, with no two-person run here.

For later items: the first story's skill line ("write `Closes <owner>/<repo>#N` in a story or final PR whose braid has `issue:`") changes `.agents/skills/`, which needs the user's ask. It is proposed here, not made.

Needs the user: none for this spike. The follow-ups carry two decisions for when they are planned: whether braid may write to GitHub issues (later braid 2, outward), and the skill line for the first story.

## Impact

no impact outside its own code
