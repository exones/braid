# 0089/F: Site: lead with what only braid has

A proposal for the user to look at; the PR is a draft until they approve.

## The page, top to bottom

1. Header: logo, GitHub, theme switch (unchanged).
2. Hero: Early preview badge, the headline and sub-line (unchanged), a new line saying it is an opinionated, single-person dev machine, the two buttons, a new facts line (free and MIT, your machine and accounts, needs T3 Code).
3. New: the recording of the demo board, with Play/Pause and a caption.
4. New: "What braid adds to your agents", five points: a manager over several pieces of work, a second pair of eyes, questions you tap, pauses before Claude and Codex limits, nudges for stalled agents.
5. New: "Free, and on your machine": free and MIT, your machine, needs T3 Code, the phone's Tailscale and ntfy; then the real numbers and the link to `braids/`.
6. "Discipline, built in." (moved below the points above), now also saying braid is opinionated, and "You choose who merges": the three presets and the `AGENTS.md` line, before "a programme manager runs free".
7. "A day with braid" (same rows and crops; the phone and limit rows name Tailscale, ntfy, Claude and Codex).
8. "Already use Claude Code or T3 Code?" (moved below the day; now says it needs T3 Code).
9. New: "Next to a parallel runner like Conductor or Claude Squad".
10. "Try the early preview", with two Discord links.
11. "Your agents, your keys, your machine.", with "Not for teams, for now" and "Not a blank canvas" first.
12. Footer, with the Discord link.

## Copy added or changed

Meta description: added "For one developer running many agents."

Hero:
- "An opinionated, single-person dev machine, for now: one developer, many agents, one way of working."
- "Free and MIT · Runs on your machine, on your accounts · Needs T3 Code"

Recording:
- "Play" / "Pause"
- "The real board on its demo data, with made-up projects: what needs you, a question answered with one tap, a programme's plan."

What braid adds:
- "What braid adds to your agents" / "T3 Code runs the agents. braid makes them work as a team and comes to you when it needs you."
- "A manager over several pieces of work": "Give a programme manager a goal. It splits it into pieces, runs a few at once and keeps one plan."
- "A second pair of eyes": "A separate reviewer checks medium and large changes. A programme manager also has the result built and run before it goes into `main`."
- "Questions you tap": "An agent's question is a request on the board, with its likely answers. Tap one, and the work goes on."
- "Pauses before Claude and Codex limits": "Agents save their work and pause before the usage limit, then go on after the reset, while `braid board` runs."
- "Nudges for stalled agents": "An agent that stops with the work unfinished doesn't stay unnoticed: the board nudges the agent in charge, then shows you."

Where it runs and what it costs:
- "Free, and on your machine"
- "Free, MIT": "The agents run on your own accounts, so you pay your providers, not braid."
- "Your machine": "A CLI, agent skills and a board that runs locally. No hosted service."
- "Needs T3 Code": "It runs the agents (Claude, Codex, Cursor). You also need Node.js 26, PowerShell 7.6+, Git and the GitHub CLI."
- "Your phone, if you like": "Through Tailscale, with pushes over ntfy. You set up both."
- "braid is planned and built with braid. In its own repository: 69 braids done, 418 pull requests merged. A braid is one story or goal. Counted on 30 November 2026. Read them in `braids/`"

Discipline:
- "braid is opinionated. It has one way of working, and you adopt it: it is not a blank canvas."
- "You choose who merges": "Each braid runs on an autonomy preset. careful, the default, leaves every merge to you. steady lets agents merge the parts of a goal into its own branch, and `main` stays yours. free lets them merge and decide by themselves, and log it. One line in `AGENTS.md` keeps `main` yours, whatever the preset."
- "Without that line, a programme manager runs free: it merges after review, green CI and its own live check."

A day with braid:
- Lanes row: "On your phone, through Tailscale, what needs you is open in front of you, …"
- Push row label: "Your phone shows one question · needs Tailscale and ntfy"
- Push row: "With Tailscale and ntfy, which you set up, a push tells you when something needs you, and what is waiting on it. Open the board on your phone and your requests are there." (replaces the footnote)
- Limit row label: "Meanwhile · Claude and Codex limits"
- Limit row: "Near a Claude or Codex limit, braid asks the agents to save their work and pause. After the reset it sets them going again, without you. It does this while `braid board` runs."
- Nudge row: the footnote lost its number only.
- Pull request row, small line: "Or the agents merge it: that is the preset you choose. One line in `AGENTS.md` keeps `main` yours." (replaces the longer "runs free" line, now said in Discipline and "What it isn't")

Claude Code section:
- "Keep them. braid runs on top of them, not instead, and it needs T3 Code: …"
- "The question comes to you, with answers to tap, and on your phone once you set up Tailscale and ntfy."
- "Agents save their work and pause before a Claude or Codex limit, then go on after the reset."
- "The pause works while `braid board` runs. Other providers, such as Cursor, only when T3 Code reports their usage."

Parallel runners:
- "Next to a parallel runner like Conductor or Claude Squad" / "Both give each task its own workspace, and so does braid. The difference is what happens around the agents."
- Columns "Conductor, Claude Squad" and "braid" (on a phone: "Parallel runners:" and "braid:").
- What it is: "Conductor: “Run parallel coding agents on your Mac.” Claude Squad: “a terminal app” that manages several agents “in separate workspaces”." / "A goal run as a team: a programme manager, workers and reviewers, with one board for what needs you."
- Each task: "An isolated, git-backed workspace." / "A branch of its own too, with a written brief, your checks and a pull request."
- Review and merge: "Conductor: a diff viewer, an agent review, checks, pull requests and merging in the app. Claude Squad: review the changes, then commit and push the branch." / "A separate reviewer for medium and large changes. You merge, or your preset lets the agents."
- To start: "Conductor: a Mac app. Claude Squad: a terminal app that needs tmux and `gh`." / "More to set up: T3 Code and an install from the repository, plus Tailscale and ntfy for the phone."
- Pick it when: "You want agents side by side and to steer them yourself." / "You are one developer who wants to hand over goals. It is not for teams, for now."
- "Conductor and Claude Squad as their own pages describe them on 30 November 2026: conductor.build, its workspaces and workflow docs, and Claude Squad's README."

Try the early preview:
- "Join the Discord: tell us what works, what doesn't, what you'd want." (under the early-preview note, and again in the footer)
- "Stuck, or something looks odd? Ask in the Discord."

What it isn't:
- "Not for teams, for now. braid is built for one developer running many agents."
- "Not a blank canvas. It is opinionated: one way of working, and you adopt it."
- "You choose who merges. The default preset leaves every merge to you, and one line in `AGENTS.md` keeps `main` yours on any preset. Without it, a programme manager runs free: it merges after review, green CI and its own live check."

Redirect page `site/discord/`: title "braid on Discord", "Taking you to “Braid Agentic Development”, the braid Discord.", "Open the invite · Back to braid".

## The numbers

Counted on 2026-11-30 at 11:20 UTC, with `main` at f60dfc89, in PowerShell:

```powershell
git fetch origin main
@(git grep -l '^status: Done' origin/main -- ':(glob)braids/*/brief.md').Count   # 69
gh pr list --repo exones/braid --state merged --limit 1000 --json number --jq length   # 418
```

69 counts braids (top-level folders of `braids/`), not strands, and not the older `epics/`. 418 counts every merged pull request of the repository, into any branch (127 of them into `main`), including those from before braid had that name; the page says only that they are in braid's own repository. The numbers are written into the page, so they age until someone recounts.

## The recording

- `site/img/demo.mp4`: H.264, 468 × 768, about 15 s, 10 frames a second, no sound, 184,472 bytes. Poster `demo-poster.webp`, 21,968 bytes.
- Made by `design/source/build/site-recording.mjs` from `braid board --demo` (temporary home and browser profile) at 390 × 640: it takes frames while it taps and scrolls, and ffmpeg encodes them. It adds a dot at each tap, "(recommended)" on one option and the provider name "Claude".
- It plays when in view, with Play/Pause. With reduced motion, or without script, it doesn't start: the poster shows, with the player's own controls.
- The whole site is 785,483 bytes of the 850 KB (870,400 bytes) budget.

## Why it reads this way

- The page claims nothing about what other products lack: their pages say nothing on limits, phones or teams, and silence is not proof.
- Claude and Codex are named for the limit pause. `docs/board.md` says T3 can't measure Cursor, while `docs/cli.md` and `braid limits` on this machine do show Cursor windows, so the page says Cursor only "when T3 Code reports their usage".
- The `AGENTS.md` line is an instruction agents follow; the CLI does not enforce it. The page keeps the wording the user chose before (spicy-pencil-27wz).
- The five points don't claim "only braid" on the page itself.
- `site-crops.mjs` and the new script share `demo-board.mjs`. Retaking the crops with it gave the same sizes; the committed crops are unchanged.

## Validation

- `test/pester/Site.Tests.ps1`: 25 of 25. New cases: the canonical address and og:url, a video with a poster and no autoplay, the invite only in `discord/index.html`, the one allowed redirect, a folder link without a page.
- In headless Chrome, at 1280 and 375 px, light, dark and reduced motion: no horizontal overflow; the recording plays in view, Pause stays paused after scrolling away and back; with reduced motion it stays on the poster; without script it has controls and doesn't start.
- Not checked: Firefox, Safari, a real phone.
- Gate (`npm run verify`): passed; Node tests 993, 992 passed, 1 skipped, in about 32 minutes. A first run was stopped by a 30-minute limit, after one timing test (`/api/session answers within a second …`) had failed; it passed in the full run.

## Docs

`docs/development.md` (what the site check checks) and `design/site-mockups/README.md` (the recording) are updated. The public docs in `BRAID.md` are not made untrue: the README link to the site and the Discord is 0089/E's.

## Open

- The "Already use Claude Code or T3 Code?" table now repeats much of "What braid adds"; it could be dropped.
- The page is about a third longer.
- "Join the Discord" sits under the early-preview note in "Try the early preview", not by the badge at the top, to keep the hero calm.
- Opened from disk, a `discord/` link shows the folder, not the page; served (Pages or the preview server) it works. The redirect page was not opened in a browser, so the invite itself was not tried.
- The invite expires on 2026-12-30; the new one goes in `site/discord/index.html`.
- Retake the recording and crops after 0086 merges.
- Mockups (`design/site-mockups/page.html`) no longer match the built page.

For later items: 0089/E records in the decisions the user's lucky-cookie-6t30 changes, the opinionated single-person wording and the Discord invite going through `site/discord/index.html`, adds the Discord link to the README, and notes that the recording script needs ffmpeg. `docs/board.md` says Cursor is not measured, which `docs/cli.md` and `braid limits` contradict.

Needs the user: `scope: the website changes are a proposal; look at the page and say what to change or that it can go on.`
