---
id: '0188/C'
title: "External tasks: GitHub issues and Jira"
status: Planned
labels: ["kind:spike", "tier:M"]
dependencies: []
order: 30
---

# External tasks: GitHub issues and Jira

## Goal

Spike. Question: how should braid items connect to external trackers (GitHub issues first, Jira second): import an issue as a braid, keep status in sync, link PRs, close on merge, comments as questions; what is natural, what fights braid's model, and what is the smallest first step? The answer: a mapping table, two to four options with trade-offs, a recommended first story with its size, and later braids. The user expects it to become its own story. Time box: one working day.

Expected size: report.md and sources.md, about 250 to 400 lines.

Method: braid-researcher. Look at about 20 sources: GitHub's REST/GraphQL docs for issues, labels, sub-issues, linked PRs and closing keywords, `gh issue` and webhooks; Jira Cloud REST v3 (issues, transitions and workflows, comments, issue links), its auth (API tokens, OAuth 2.0 3LO, Forge or Connect apps) and rate limits; and how two or three tools that sync with these trackers do it (for example GitHub Projects, Linear's GitHub and Jira sync, Atlassian's own GitHub integration). Read each one rather than its title, record each in `sources.md` in this folder in the braid-researcher source line format, and cite source ids (`[S1]`) for claims in `report.md`.

## Start here

- `docs/braids-format.md`, `src/braids/brief.ts`, `src/braids/frontmatter.ts`: what a braid is on disk; where an external key could live.
- `src/braids/lifecycle.ts`, `src/braids/close.ts`: status changes; where a sync would hook.
- `src/braids/requests.ts`, `src/board/questions.ts`, `src/board/reply.ts`: questions and answers, the candidate for "comments as questions".
- `src/board/github.ts`, `src/board/ghcache.ts`: how braid already talks to GitHub (gh, tokens, caching).
- `.agents/skills/braid/references/workflow.md` ("Items are braids", "Gaps and the inbox"): braid's model, to name what a tracker's model fights.

## Change

- `braids/0188-release-readiness-what-users-will-hit/C-external-tasks-github-issues-and-jira/report.md`, `sources.md`. Nothing else.

## Already decided

- Research only: nothing is built; docs, skills, AGENTS.md and BRAID.md are not edited.
- No public or outward action: no issues, comments, labels or Jira tickets created or changed, no webhooks, no Jira or Atlassian account or site. Reading this repository's existing GitHub issues and PRs read-only with `gh` is allowed. The session's Atlassian connector is not used.
- GitHub issues first; Jira second, by docs only, with claims marked as from docs.
- Related to 0188/B: a tracker can be a team's shared view; C says where it overlaps B's options and leaves team identity to B.

## Out of scope

- Building any import or sync; Linear, GitLab or other trackers beyond a one-line note each.

## Plan

1. Frame (braid-researcher): the decision is the first tracker story and its order; candidates are link-only with close-on-merge, one-way import, status write-back, two-way sync.
2. Two researcher subagents read the outside sources in parallel: GitHub's docs (G ids) and Jira, GitHub for Jira and Linear's docs (J ids). Meanwhile I read braid's own files from "Start here" (S ids).
3. Read-only `gh` checks: one issue and one PR (closing references, fields, ETag and 304), command and output into report.md.
4. Write the mapping table, the options, the recommended first story and later braids into report.md; the sources into sources.md; gate with `braid check --changed`.

## Completion

- [x] The mapping table: braid concept (braid, strand, status words, labels, questions and answers, PR links, inbox ideas, Done and Dropped) to its GitHub issues counterpart and to its Jira counterpart, each natural, lossy or fighting, with the source
  Proof: each cell cites a source id or file:line.
- [x] Two to four options (for example one-way import, link-only with close-on-merge, two-way sync), each with what it needs (auth, polling or webhooks, where the external key is stored), what fights braid's model, failure modes (conflicting edits, rate limits, offline), and its size
  Proof: question: which first step gives the most with the least coupling. Candidates: the options. Deciding finding: for GitHub, the API facts checked against the docs and, read-only, against one real issue and PR in this repository with `gh` (command and output in report.md); for Jira, the docs, marked `from docs`.
- [x] The recommended first story (title, goal, Completion sketch, size) and later braids in order, GitHub then Jira
  Proof: the list in report.md; each traces to an option.
- [x] The team setup (each person runs their own T3 and board on their own machine, all on one GitHub repository): for each of 0188/B's collisions (numbering, holds, whose questions, ownership, who is working on what, plus B's rows on acting boards, pacing and notifications), report.md says whether GitHub issues as the shared store solve it, compared with B's git-only steps F1 and F2 and their cost, and answers plainly whether GitHub issues help this setup
  Proof: a table, one row per B collision: solved by F1/F2 (git only), by GitHub issues, or not at all, each with the cost (API calls and rate limits, auth per person, offline, what moves out of git) and the evidence (B's report row, a source id, or a read-only gh check).
- [x] Docs from BRAID.md `docs`: none edited (research only)
  Proof: the PR's diff touches only this strand's folder.
- [x] `sources.md` in this folder (per source: id, link, version, access date, how it was read, what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [x] The PR changes only `braids/`, so the gate is `braid check --changed braid/0188-release-readiness-what-users-will-hit` (no npm gate)
  Proof: its output in report.md's Verified section.
- [x] report.md written with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
