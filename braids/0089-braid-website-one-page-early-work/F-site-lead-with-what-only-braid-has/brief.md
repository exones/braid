---
id: '0089/F'
title: "Site: lead with what only braid has"
status: To Do
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0089/C']
order: 45
---

## Goal

Seven changes to the built site in `site/`, from the user's answer lucky-cookie-6t30 (A, through the PM), which came from a competitor research of 13 products' own pages: lead with what only braid has, compare it fairly with parallel runners, put the honest limits in the headlines, show the safeguard before the free-running PM, prove it is used with real numbers, show a short recording of the real demo board near the top, and move where it runs and what it costs higher up. Converge loop: the worker makes the changes, stops with screenshots, and the user reviews the result before the final PR.

Expected size: about 400 lines in 6 to 10 files, plus one short recording and its poster.

## Start here

- `site/` (0089/C) and `design/site-mockups/` with its README (0089/B): the page as it is and why.
- `braid decisions 0089`: every answer so far; the copy rules (early preview, no stability claims, the merge copy, the narrowed board claims).
- `docs/board.md` (requests, pushes over Tailscale and ntfy, limits and pauses, nudges and stalls, `--demo`), `docs/autonomy.md` (presets), the braid-pm skill (`.agents/skills/braid-pm/SKILL.md`: the PM, its live check, merges), `README.md`.
- `design/source/build/site-crops.mjs`: how the crops are retaken from `braid board --demo`.
- The PM's competitor report, `~/.braid/artifacts/braid/0089/competitors.md` (on this machine): read-only context, not to be published or committed; its quotes were verified as of 2026-11-30.

## Change

1. Lead with what only braid has: a PM over several items; a separate reviewer plus the PM's live check; questions as tappable requests; pausing before usage limits; nudges for stalled agents. "Each change on its own branch" is standard elsewhere (Conductor, Claude Squad, Copilot), so it no longer leads.
2. A row or short section "versus a parallel runner like Conductor or Claude Squad": fair and plain, what each does, where braid differs, nothing disparaging, claims about other products only as their own pages state them.
3. Honesty in the headlines, not only in footnotes: the phone needs Tailscale and ntfy, which you set up; braid needs T3 Code; the providers whose usage limits it pauses for are named (as docs/board.md and `braid limits` name them).
4. The safeguard before the free-running PM: the autonomy presets and the `AGENTS.md` line that keeps `main` yours come before "a programme manager runs free: it merges".
5. Proof it is used: link the repository's `braids/` folder, and give real numbers (braids done, PRs merged), counted from the repository and GitHub at build time, with the date and the command used in report.md. No invented or rounded-up figures.
6. A short looping recording of the real demo board (`braid board --demo`, made-up data, never the user's real board) near the top: WebM or MP4 (or an animated WebP), muted, looping, with a still poster that shows with reduced motion and without autoplay. Commit the script that records it, next to `site-crops.mjs`, so it can be retaken after 0086 merges.
7. Where it runs and what it costs (free, MIT, your machine, your accounts) moves higher up.

8. Opinionated, said plainly (the user: "we can be honest that braid is an opinionated agent orchestrator"), near the top or in the "what it is" part: braid has one way of working (brief, own branch, gate, review, PR, decisions in Git), and you adopt it; not a blank canvas.
9. Not for teams yet (the user: "I agree it's not for teams, for the moment"): built for one developer running many agents; said with the "what it isn't" lines and in the comparison.

Wording for 8 and 9, the user: "you can call it a single-person dev machine, for now"; with "opinionated", for example "braid is an opinionated, single-person dev machine: one developer, many agents, one way of working." The worker may polish it, keeping both ideas and the "for now".

10. The site's address is https://exones.io/braid/ (the braid's "Already decided"): add a canonical link and og:url with it, and use it wherever the page names its own address.
11. Discord, the user's addition (through the PM, 2026-11-30): the server "Braid Agentic Development", invite https://discord.gg/mdW8j33jv (expires 2026-12-30; the user will replace it). `site/discord/index.html` is a tiny redirect page (meta refresh plus a plain link) to the invite, so the public address is https://exones.io/braid/discord/ and a new invite changes one file; every link on the site points to `discord/`. On the page: "Join the Discord: tell us what works, what doesn't, what you'd want" in the footer and near the early-preview note, and a line in "Try the early preview". Site.Tests.ps1 accepts the redirect and checks the invite URL appears only in that file.

For tone, the line the user quoted from Backlog.md: "The bottleneck is no longer writing code. It's your attention."

Then: screenshots at desktop and 375 px, light and dark, and with reduced motion; a draft PR; stop with them as a proposal. Each verdict of the user goes into the log; when the user approves, the PR is made ready.

## Already decided

- Everything in the braid's "Already decided", and the copy rules in `braid decisions 0089`: early preview, no stability or production-readiness claim, the merge copy (spicy-pencil-27wz), the narrowed board claims, Ledger, the theme switch, no third-party script, plain CSS.
- The page stays self-contained and `test/pester/Site.Tests.ps1` stays green; the recording is a local file. The page budget is 850 KB; if the recording can't fit, stop and say what it would take, rather than raising the budget yourself.
- Real numbers only, from the repository; the competitors as their own pages state them.
- Related to 0086: the recording and crops show the demo board on main as it is now; retaking them after 0086 merges is a leftover, not a reason to wait.
- The user's rule: never touch the F: drive; temp folders stay on C:.

## Out of scope

- `web/`, `docs/board.md`, the CLI and the skills; the Pages workflow (0089/D); publishing.

## Completion

- [x] The page leads with what only braid has (the five points above); "its own branch" no longer leads
- [x] A fair "versus a parallel runner like Conductor or Claude Squad" row or section
- [x] Tailscale and ntfy for the phone, the need for T3 Code and the named providers for limit pauses are said in headlines or lead lines, not only footnotes
- [x] The presets and the `AGENTS.md` line come before the free-running PM
- [x] The `braids/` folder is linked and the numbers are real, with how and when they were counted in report.md
- [x] A looping recording of the demo board near the top, with a poster for reduced motion, within the 850 KB page budget; its recording script is committed
- [x] Where it runs and what it costs sits higher on the page
- [x] The page says plainly that braid is an opinionated orchestrator with one way of working that you adopt
- [x] The page says it is built for one developer running many agents, not for teams yet, in the "what it isn't" lines and in the comparison
- [x] `site/discord/index.html` redirects to the invite, every Discord link on the site goes through `discord/`, and the invitation shows in the footer, near the early-preview note and in "Try the early preview"
- [ ] The user's verdicts are in the item's log, and the page matches the last one
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open

## Plan

1. Page order: hero (adds the opinionated single-person line and a facts line: free, MIT, your machine, needs T3 Code); the recording; "What braid adds to your agents" (five points) with real numbers; "Where it runs, what it costs"; "Discipline, built in." with the way of working and the presets before any "runs free"; A day with braid (Tailscale, ntfy, Claude and Codex named in lead lines); the Claude Code before/after, then "Next to a parallel runner"; try; what it isn't; footer.
2. Recording: `design/source/build/site-recording.mjs` records `braid board --demo` at phone size to an H.264 MP4 and a WebP poster; the demo-board helpers it shares with `site-crops.mjs` move to `demo-board.mjs`. A `<video>` without autoplay: poster and controls without script or with reduced motion; `site.js` plays it otherwise, with a Pause button.
3. Canonical link and og:url; `Site.Tests.ps1` allows that one address and checks the video has a poster and no autoplay.
4. Screenshots, gate, draft PR, stop as a proposal.
