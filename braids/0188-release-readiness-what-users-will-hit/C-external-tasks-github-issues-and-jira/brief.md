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

Spike. Question: how should braid items connect to external trackers (GitHub issues first, Jira second): import an issue as a braid, keep status in sync, link PRs, close on merge, comments as questions; what is natural, what fights braid's model, and what are the options? The answer: a mapping table, and the options laid out for the user's decision, with a first story sketched per option (pros, cons, build size, fragility, running cost, one person and team). It recommends nothing as settled; a leaning is labelled as one. The user expects it to become its own story. Time box: one working day.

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

1. Frame (braid-researcher): the decision is the user's, later, from the full picture; the options are link-only, one-way import, close-on-merge, sub-issues, two-way sync, Jira link, import and write-back, and mixes, each with a first story sketch; plus GitHub-issues team designs per concern next to 0188/B's F1 and F2.
2. Two researcher subagents read the outside sources in parallel: GitHub's docs (G ids) and Jira, GitHub for Jira and Linear's docs (J ids). Meanwhile I read braid's own files from "Start here" (S ids).
3. Read-only `gh` checks: one issue and one PR (closing references, fields, ETag and 304), command and output into report.md.
4. Write the mapping table, the options, the recommended first story and later braids into report.md; the sources into sources.md; gate with `braid check --changed`.

## Completion

- [x] The mapping table: braid concept (braid, strand, status words, labels, questions and answers, PR links, inbox ideas, Done and Dropped) to its GitHub issues counterpart and to its Jira counterpart, each natural, lossy or fighting, with the source
  Proof: each cell cites a source id or file:line.
- [x] The options, GitHub first, then Jira: link-only, one-way import, link plus close-on-merge, sub-issues, two-way sync, Jira import and write-back, and mixes. Each with pros, cons, how complex it is to build (rough size and what it touches), how fragile it is (failure modes, offline, conflicts, rate limits, one person behind), what it costs the user to run, and what changes for one person and for a team
  Proof: the options in report.md, each citing source ids or file:line. For GitHub, the API facts checked against the docs and, read-only, against a real issue and PR with `gh` (command and output in report.md). For Jira, the docs, marked `from docs`.
- [x] The options laid out for the user's decision, with a first story sketched per option (title and Completion sketch) and no option recommended as settled (a leaning labelled as one)
  Proof: the sketches in report.md; each traces to an option.
- [x] The team setup (each person runs their own T3 and board on their own machine, all on one GitHub repository): per team concern (numbering, requests and questions, holds, ownership, boards and T3 per person, notifications, pacing), which GitHub-issues designs address it, next to 0188/B's git-only steps F1 and F2, with the same pros, cons, size, fragility and running cost; and how each design keeps the user's constraint that requests are per person ("if I took the implementation, it's me who answers and not the team": a braid's questions go to the person who owns it, for example through the issue's assignee)
  Proof: a table, one row per concern, one column per design, each cell citing B's row, a source id or a read-only gh check; the per-person-requests constraint is a row of its own.
- [x] Docs from BRAID.md `docs`: none edited (research only)
  Proof: the PR's diff touches only this strand's folder.
- [x] `sources.md` in this folder (per source: id, link, version, access date, how it was read, what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [x] The PR changes only `braids/`, so the gate is `braid check --changed braid/0188-release-readiness-what-users-will-hit` (no npm gate)
  Proof: its output in report.md's Verified section.
- [x] report.md written with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
