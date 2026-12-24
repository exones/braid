# Sources: 0188/C External tasks, GitHub issues and Jira

There are three groups:

- S1 to S12 are braid's own files, read in this worktree at `98c700e` (the strand branch, which holds `main` at `01d6d79`).
- S16 is 0188/B's report. S13 to S15 and S17 are read-only `gh` runs on 2026-12-22. Their commands and output are in report.md, "Verified".
- G1 to G20 (GitHub) and J1 to J15 (Jira, GitHub for Jira, Linear, GitLab) are outside sources. Two researcher subagents read them on 2026-12-22. Their lines are the subagents' reports, checked against the findings they support. Every J source is docs, so every Jira claim in report.md is `from docs`.

## braid's own

- S1 docs/braids-format.md — https://github.com/exones/braid/blob/main/docs/braids-format.md · version: 01d6d79 · accessed 2026-12-22 · read: part ("brief.md" with the key table, "The inbox", the heading list) · says: the front matter keys are `id`, `title`, `status`, `labels`, `dependencies`, `related`, `order`, `delivery` and `autonomy`, and "Unknown or repeated keys are errors". The statuses are `Backlog`, `Planned`, `Working`, `Done` and `Dropped`, and Queued, Held and Needs You "are not stored statuses". Labels are free text plus `kind:`, `tier:`, `ui`, `experiment` and `ask:<key>`. An inbox entry has `from`, `ref` (links), `status` and `into` · adopted: braid's side of the mapping table.
- S2 src/braids/brief.ts — https://github.com/exones/braid/blob/main/src/braids/brief.ts · version: 01d6d79 · accessed 2026-12-22 · read: part (lines 60–135) · says: `KEYS` (line 65) is the closed set of front matter keys, and an unknown key throws `unknown key: <key>` (129–130) · adopted: an external key needs a new front matter key, and older CLIs refuse it.
- S3 src/braids/lifecycle.ts — https://github.com/exones/braid/blob/main/src/braids/lifecycle.ts · version: 01d6d79 · accessed 2026-12-22 · read: part (lines 1–40) · says: started, accepted, backlog, planned, dropped (with `why`) and done (with `pr` and `merge`) are events in `lifecycle/<item>.json` on `braid-requests`. Done is recorded "where a merge is seen (`braid accept`, `braid clean --yes`, the board's step after a read …)" · adopted: these are where a status sync would hook.
- S4 src/braids/requests.ts — https://github.com/exones/braid/blob/main/src/braids/requests.ts · version: 01d6d79 · accessed 2026-12-22 · read: part (lines 1–30, 75–110) · says: a request is one JSON file on `braid-requests` whose state comes from appended events. It has a `kind` (review, question, decision, plan, action, look), one to four lettered `options`, a stop-case `key`, `to` (pm, user, another braid), forwarding, and `doneWhen` (answered, `pr:<n>`, `braid:<number>`, time, t3) · adopted: the Q&A side of the table.
- S5 src/board/github.ts — https://github.com/exones/braid/blob/main/src/board/github.ts · version: 01d6d79 · accessed 2026-12-22 · read: part (lines 1–60, 160–205) · says: the board reads GitHub with "one `gh pr list` call per refresh", maps a PR to an item "by its head branch", runs `gh` through `spawnSync`/`execFile`, and turns a `gh` login failure into "gh is not logged in; run gh auth login" · adopted: braid already reaches GitHub through the user's `gh` login, so it has no token of its own.
- S6 src/board/ghcache.ts — https://github.com/exones/braid/blob/main/src/board/ghcache.ts · version: 01d6d79 · accessed 2026-12-22 · read: part (lines 1–25) · says: read commands cache `gh pr list` answers for 30 s in `.braid/github-cache.json`, and "a command that decides anything … always reads GitHub" · adopted: the pattern an issue read would follow.
- S7 the braid workflow reference — https://github.com/exones/braid/blob/main/.agents/skills/braid/references/workflow.md · version: 01d6d79 · accessed 2026-12-22 · read: part ("Items are braids", "One writer per branch", "Gaps and the inbox") · says:
  - A strand merges into the braid branch, and the braid's final PR goes into `main`.
  - "Done is read from the merged PR".
  - "Each branch has one writer, and its copy of a brief is the truth on that branch".
  - Only the coordinator creates and restructures items.
  - Leftovers and ideas go to `braid-inbox`.

  adopted: the model a tracker's model fights.
- S8 src/commands/inbox.ts — https://github.com/exones/braid/blob/main/src/commands/inbox.ts · version: 01d6d79 · accessed 2026-12-22 · read: part (lines 20–50) · says: `braid note` takes repeated `--ref` values, each one line · adopted: an inbox entry can already carry an issue URL.
- S9 src/braids/close.ts — https://github.com/exones/braid/blob/main/src/braids/close.ts · version: 01d6d79 · accessed 2026-12-22 · read: whole · says: closing a programme is a request answered "Close", with no new store · adopted only as an example: braid records decisions as requests with options, which a flat issue comment can't hold.
- S10 src/board/questions.ts and src/board/reply.ts — https://github.com/exones/braid/blob/main/src/board/questions.ts · version: 01d6d79 · accessed 2026-12-22 · read: part (headers, the `Question` type) · says: the Questions panel lists open requests routed to the user, with owner and rank. reply.ts only parses fetch replies · adopted: answers come through the board or `braid answer`, not through comments. reply.ts is not adopted, because it is unrelated to Q&A.
- S11 the braid-worker skill — https://github.com/exones/braid/blob/main/.agents/skills/braid-worker/SKILL.md · version: 01d6d79 · accessed 2026-12-22 · read: part (Deliver, line 66) · says: the worker opens its PR with `gh pr create … --body-file <file>`, and the body is the agent's own text · adopted: a "Closes #N" line has to come from the skill or from a braid command, because braid's code doesn't write PR bodies.
- S12 the braid skill — https://github.com/exones/braid/blob/main/.agents/skills/braid/SKILL.md · version: 01d6d79 · accessed 2026-12-22 · read: part (lines 105, 135, 166, 180) · says: a story PR or final PR goes into `main` only on the user's or the PM's go, through `braid accept … --merge` · adopted: closing on merge into `main` happens on the user's merge.

## Runs

- S13 `gh` on exones/braid, 2026-12-22, gh 2.103.3 · read: whole output · says: the repository is public, has issues enabled and `main` as its default branch, and has 0 issues and 649 PRs. PR #639 (into `main`) and PR #649 (into the braid branch) both have empty `closingIssuesReferences`. `gh issue view --json` lists 26 fields, including `blockedBy`, `blocking`, `closedByPullRequestsReferences`, `issueType`, `parent`, `projectItems`, `stateReason` and `subIssues` · adopted.
- S14 `gh` on cli/cli, read-only, 2026-12-22 · read: whole output · says: issue #15387 is `CLOSED`/`COMPLETED`, and its `closedByPullRequestsReferences` is PR #15389. That PR merged into `trunk`, the repository's default branch, with `closingIssuesReferences` [15387]. The two closed 2 s apart (16:53:40Z and 16:53:42Z) · adopted: one real issue closed by a PR into the default branch, standing in for exones/braid, which has none.
- S15 a conditional GET of cli/cli#15387 with its ETag, 2026-12-22 · read: whole output · says: `HTTP/2.0 304 Not Modified`, and `X-Ratelimit-Remaining` stayed 4909 before and after · adopted: a poll costs nothing while the issue is unchanged.
- S16 0188/B's report — braids/0188-release-readiness-what-users-will-hit/B-teams-on-one-project/report.md on `origin/braid/0188-release-readiness-what-users-will-hit` · version: fetched 2026-12-22 · accessed 2026-12-22 · read: whole · says: a collision table (rows 1–17) for two people on one repository, options 1–4, the first step F1 (claim numbers and letters on the record, M) and F2 (read holds after a fetch, S), follow-ups F3–F7, and what a shared store would need (an atomic claim, identity, queries by person, a thread registry, change notification, an audit trail at least as good as Git's, offline writes) · adopted: the rows of the team table.
- S17 `gh` on cli/cli, read-only, 2026-12-22 · read: whole output · says: the three newest numbers (15421, 15420, 15419) of `repos/cli/cli/issues?state=all` are PRs, so issues and PRs share one sequence. `gh issue list --json number,assignees` returns assignees · adopted: the cost of issue numbers as braid ids, and the assignee read.

## GitHub

- G1 Linking a pull request to an issue — https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue · version: none shown · accessed 2026-12-22 · read: whole · says:
  - The closing keywords are close, closes, closed, fix, fixes, fixed, resolve, resolves and resolved. The cross-repository form is `KEYWORD OWNER/REPOSITORY#ISSUE-NUMBER`.
  - The keywords "are interpreted only when the pull request targets the repository's default branch"; otherwise they "are ignored, no links are created, and merging the PR has no effect on the issues".
  - A keyword in a commit message closes the issue "when you merge the commit into the default branch".
  - Manual links: up to ten per PR, made by someone with write permission.

  adopted: the central fact.
- G2 REST API endpoints for issues — https://docs.github.com/en/rest/issues/issues · version: API 2026-03-10 · accessed 2026-12-22 · read: part (list and update parameters, the example response) · says:
  - `state` is open or closed, and `state_reason` is completed, not_planned, duplicate, reopened or null.
  - `since` limits a list to issues updated after a time.
  - A list also returns PRs, marked by `pull_request`.
  - Fields include `labels`, `assignees`, `milestone`, `body`, `updated_at`, `type`, `status`, `sub_issues_summary`, `parent_issue_url` and `issue_dependencies_summary`.

  adopted.
- G3 Best practices for using the REST API — https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api · version: none shown · accessed 2026-12-22 · read: part (polling, conditional requests, pacing) · says: subscribe to webhooks rather than poll. A conditional request answered `304` "does not count against your primary rate limit". Wait at least 1 s between mutative requests · adopted.
- G4 Adding sub-issues — https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/adding-sub-issues · version: none shown · accessed 2026-12-22 · read: whole · says: "up to 100 sub-issues per parent issue" and "up to eight levels of nested sub-issues". Sub-issues may come from other repositories · adopted.
- G5 REST API endpoints for sub-issues — https://docs.github.com/en/rest/issues/sub-issues · version: API 2026-03-10 · accessed 2026-12-22 · read: whole · says: the sub-issue "must belong to the same repository owner as the parent". `replace_parent` moves a sub-issue · adopted.
- G6 REST API endpoints for issue dependencies — https://docs.github.com/en/rest/issues/issue-dependencies · version: API 2026-03-10 · accessed 2026-12-22 · read: whole · says: GET, POST and DELETE `/dependencies/blocked_by` and GET `/dependencies/blocking`. No cap is stated · adopted.
- G7 Rate limits for the REST API — https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api · version: none shown · accessed 2026-12-22 · read: part (primary, secondary) · says: 5,000 requests/h per user and 1,000/h per repository for `GITHUB_TOKEN`. Secondary limits: 100 concurrent requests, 900 points/min, and 80/min and 500/h for content-creating requests · adopted.
- G8 Rate limits and query limits for the GraphQL API — https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api · version: none shown · accessed 2026-12-22 · read: part · says: 5,000 points/h per user and a secondary limit of 2,000 points/min. A mutation costs 5 points · adopted.
- G9 Webhook events and payloads — https://docs.github.com/en/webhooks/webhook-events-and-payloads · version: none shown · accessed 2026-12-22 · read: part (issues, issue_comment, sub_issues, issue_dependencies) · says: `issues` has opened, closed, reopened, edited, labeled, typed, status_changed and more. `issue_comment` has created, edited and deleted. `sub_issues` and `issue_dependencies` have add and remove actions · adopted.
- G10 Using the GitHub CLI to forward webhooks for testing — https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/using-the-github-cli-to-forward-webhooks-for-testing · version: none shown · accessed 2026-12-22 · read: whole · says: "only designed for use during testing and development", "not supported for use in production", and one forwarder per repository at a time. Also read: Creating webhooks, which says owner or admin access is needed · adopted: a CLI can't receive webhooks in production.
- G11 gh manual: gh issue view, gh issue list, gh issue develop, gh auth token — https://cli.github.com/manual/gh_issue_view · version: none shown · accessed 2026-12-22 · read: whole (each) · says: the `--json` fields, `--search` with a default `--limit 30`, `gh issue develop` for linked branches with `--base`, and `gh auth token` printing the token and refreshing it · adopted.
- G12 Permissions required for fine-grained personal access tokens — https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens · version: none shown · accessed 2026-12-22 · read: part (Issues, Pull requests, Projects) · says: listing needs Issues read. Updating, commenting and sub-issue or dependency changes need Issues write. Projects is an organization permission · adopted.
- G13 Using the built-in automations — https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/using-the-built-in-automations · version: none shown · accessed 2026-12-22 · read: whole · says: two workflows are on by default and set Status to Done on close and on PR merge. Issue-status sync is off by default · adopted.
- G14 Using the API to manage Projects — https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/using-the-api-to-manage-projects · version: none shown · accessed 2026-12-22 · read: part · says: `updateProjectV2ItemFieldValue` sets text, number, date, single-select and iteration fields, needs the `project` scope, and can't set labels or assignees · adopted.
- G15 About issue statuses — https://docs.github.com/en/issues/tracking-your-work-with-issues/learning-about-issues/about-issue-statuses · version: none shown · accessed 2026-12-22 · read: whole · says:
  - "Issue statuses are in public preview and subject to change."
  - The open statuses are Backlog, Todo, In progress and In review. The closed ones are Done, Not planned and Duplicate.
  - Setting a status closes or reopens the issue.

  adopted with caution: it is a preview, and it conflicts with G16 on how status is written.
- G16 Issue status webhooks and workflows — https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/issue-status-webhooks-and-workflows · version: none shown · accessed 2026-12-22 · read: whole · says: delivery is "best effort", not exactly once and not in order, and a close gives two deliveries · adopted.
- G17 REST API endpoints for issue comments — https://docs.github.com/en/rest/issues/comments · version: API 2026-03-10 · accessed 2026-12-22 · read: part · says: creating a comment takes only `body`, and a comment has no reply or parent field · adopted: issue comments are flat.
- G18 Using the GraphQL API for Discussions — https://docs.github.com/en/graphql/guides/using-the-graphql-api-for-discussions · version: none shown · accessed 2026-12-22 · read: part · says: discussion comments thread through `replyToId` · adopted as the contrast to G17.
- G19 GraphQL reference: Pulls and Issues — https://docs.github.com/en/graphql/reference/pulls · version: none shown · accessed 2026-12-22 · read: part (first 100k characters of each page) · says: `closingIssuesReferences`, `closedByPullRequestsReferences`, `CrossReferencedEvent.willCloseTarget`, `ConnectedEvent`, `addSubIssue`, `addBlockedBy`, and `Issue.status` (preview) · adopted.
- G20 Github should support closing issues by merging PRs to non-main branches, community discussion #112224 — https://github.com/orgs/community/discussions/112224 · version: posted 2024-03-12, last comment 2026-02-06 · accessed 2026-12-22 · read: whole (summary pass) · says: an open request with no staff reply · adopted as the second source that the G1 limit still holds.

## Jira and other trackers (all from docs)

- J1 Jira Cloud platform REST API v3 OpenAPI spec — https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json · version: 1001.0.0-SNAPSHOT-b645a4b125af27868e93be51f0205cb9f3c1026d · accessed 2026-12-22 · read: part (transitions, edit issue, search and search/jql, remotelink, comment, issueLink, webhook operations; IssueTransition, StatusCategory, RemoteObject and Comment schemas) · says:
  - Edit issue: "issue transition is not supported and is ignored here". Status changes only through `POST /issue/{key}/transitions`, which may have a screen with required fields (400 when a field is not on it) and only offers the transitions open from the current status.
  - `/search` is "currently being removed". Its replacement, `/search/jql`, pages with `nextPageToken`.
  - A remote link is upserted by `globalId`.
  - Get remote issue links, response 413: "Returned if the per-issue limit for remote links has been breached."
  - A comment's body is ADF and has no parent field.
  - REST webhooks "expire after 30 days".

  adopted.
- J2 Rate limiting (Jira Cloud) — https://developer.atlassian.com/cloud/jira/platform/rate-limiting/ · version: none shown · accessed 2026-12-22 · read: whole · says:
  - The limits are points-based hourly quotas from March 2, 2026, plus burst limits and per-issue write limits ("20 write operations per 2 seconds").
  - Going over gives 429 with `Retry-After`.
  - "API token based traffic is not affected by this change".

  adopted.
- J3 Webhooks (Jira Cloud) — https://developer.atlassian.com/cloud/jira/platform/webhooks/ · version: none shown · accessed 2026-12-22 · read: whole · says: webhooks are registered by an admin in the UI, by a Connect descriptor, or through REST by Connect and OAuth apps only. They take a JQL subset filter, REST ones expire after 30 days, retries happen up to five times, and duplicates are possible · adopted.
- J4 Basic auth for REST APIs — https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/ · version: none shown · accessed 2026-12-22 · read: whole · says: `useremail:api_token`, "for simple scripts and manual calls", and apps that collect API tokens don't comply with the policies · adopted.
- J5 OAuth 2.0 (3LO) apps — https://developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/ · version: none shown · accessed 2026-12-22 · read: whole · says: calls act on the user's behalf through `api.atlassian.com/ex/jira/{cloudid}`. Refresh tokens rotate, `offline_access` is needed, and apps are private until sharing is turned on · adopted.
- J6 Connect End of Support extended to January 31, 2027 — https://community.developer.atlassian.com/t/connect-end-of-support-extended-to-january-31-2027/102002 · version: posted 2026-08-03 · accessed 2026-12-22 · read: whole thread · says: end of support for Connect moves to January 31, 2027 · adopted: a Connect app is a dead end.
- J7 Process work items with smart commits — https://support.atlassian.com/jira-software-cloud/docs/process-issues-with-smart-commits/ · version: none shown · accessed 2026-12-22 · read: whole · says:
  - The commands are `KEY #comment`, `#time` and `#<transition>`, and only the first word of a transition name counts.
  - "If any other fields have been set as required the transition command will silently fail."
  - Resolution can't be set.

  adopted.
- J8 Integrate Jira with GitHub — https://support.atlassian.com/jira-cloud-administration/docs/integrate-with-github/ · version: none shown · accessed 2026-12-22 · read: whole · says: an issue key in the branch name, commit message or PR title feeds the development panel · adopted.
- J9 Linear Docs: GitHub — https://linear.app/docs/github · version: none shown · accessed 2026-12-22 · read: whole · says:
  - Magic words: closing ones move the issue on merge, "ref/part of" only link.
  - PR status rules are set per team, and the last PR decides.
  - GitHub Issues sync runs one-way or two-way. Project custom statuses don't sync. Conflict handling is not described.

  adopted.
- J10 Linear Docs: Jira — https://linear.app/docs/jira · version: none shown · accessed 2026-12-22 · read: whole · says:
  - An unmapped Jira status means the Linear issue "will not update".
  - When a Jira constraint fails, "the Linear issue will update but the Jira issue will not".
  - Required fields can block creation.

  adopted.
- J11 Atlassian Document Format structure — https://developer.atlassian.com/cloud/jira/platform/apis/document/structure/ · version: none shown · accessed 2026-12-22 · read: whole · says: ADF is JSON, and description and comments are stored as ADF. No Markdown converter is mentioned · adopted.
- J12 Jira issue statuses as lozenges (Server) — https://developer.atlassian.com/server/jira/platform/jira-issue-statuses-as-lozenges/ · version: none shown · accessed 2026-12-22 · read: whole · says: the status category keys are `undefined`, `new`, `indeterminate` and `done` · adopted with a caveat: this is a Server page, and the Cloud keys are inferred to match.
- J13 Using fields in remote issue links (Server) — https://developer.atlassian.com/server/jira/platform/using-fields-in-remote-issue-links/ · version: none shown · accessed 2026-12-22 · read: whole · says: `globalId` is unique per issue, and `url` and `title` are required. `status.resolved` shows the link struck through · adopted (J1 confirms the Cloud endpoint).
- J14 Using personal access tokens (Data Center) — https://confluence.atlassian.com/enterprise/using-personal-access-tokens-1026032365.html · version: none shown · accessed 2026-12-22 · read: whole · says: Jira 8.14+ takes `Authorization: Bearer <token>` · adopted.
- J15 GitLab Jira integrations — https://docs.gitlab.com/integration/jira/ · version: none shown · accessed 2026-12-22 · read: part (overview) · says: GitLab offers an issues integration and a development panel, but "GitLab issues are not shown in the development panel" · adopted for the one-line note.

## Set aside

These are from the subagents' search logs:

- Jira automation "Pull request merged" rules: community posts only, because the official tutorial didn't render.
- The CHANGE-2046 changelog entry: the page loaded but the entry was not found.
- Old GitHub Enterprise copies of G1: duplicates.
- The claim that v2 of the Jira API takes wiki markup: search snippets only.
- Unito, Zenhub and Height: not searched within the time box.
- Linear's `github-integration` page: it returned only an instruction to agents, which was ignored as page data. `linear.app/docs/github` was read instead.
