---
id: '0089'
title: "braid website: one page, early work"
status: In Progress
labels: ["kind:story", "tier:M", "ui"]
dependencies: []
related: ['0086']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). A one-page website for braid, early work, for developers who run AI coding agents: what braid does, which tasks it helps with and how it makes a developer's life easier, how it works in short animated sequences that make the advantages very visible, and a GitHub link, donation buttons, the MIT licence and an "early work" note. A plain static page in `site/` (HTML, CSS and SVG), served from GitHub Pages once the user turns Pages on.

What a user can try at the end: open `site/index.html` from a checkout (or the local preview command the docs give) and see the whole page with its animations, in light and dark, at phone width and with reduced motion on; the Pages workflow is ready for the day the user turns Pages on.

## Strands

- A: a Markdown skeleton: the page section by section with draft copy, a few polished wordings of the logline, a storyboard per animation, and a short note on how to build the animations. The user reviews it before anything else.
- B: mockups of the page and of each animation's key frames, on made-up data; the user reviews them before anything is built.
- C: the page itself in `site/`, with its animations, the board and phone pictures, `.github/FUNDING.yml` and the donation buttons as placeholders, and a check in the gate that keeps the page self-contained.
- D: the GitHub Pages workflow, ready but not switched on (turning Pages on is the user's act).
- F: seven copy and layout changes from a competitor research (lucky-cookie-6t30): lead with what only braid has, a fair comparison with parallel runners, honest limits in the headlines, the safeguard before the free-running PM, real numbers, a looping recording of the demo board, cost and place higher up. The user reviews the result before the final PR.
- E: docs: README and the development docs point to the site and say how to preview and publish it; the decision record.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Already decided

- The outline the user approved (through the PM): 1. Top: the logline, the install command, a GitHub link. 2. What it solves: several AI agents on one repository, each in its own branch; questions no longer buried in chat threads: one board, answered from the phone; reviews and merges, with the user deciding what reaches main; usage limits, with pause and resume by themselves; stopping everything at once (holds). 3. How it works, as short animated sequences on made-up data: a goal becomes braids; a worker, a reviewer and a PR; a question reaches the phone and is answered on the board; a PM runs several braids; a limit pause and its resume. 4. The board and the phone, as pictures. 5. What it isn't: no hosted service; your agents, your keys, your machine. 6. Footer: GitHub, donations, licence, early work.
- The logline, in the user's words: "like you own an IT development team which doesn't need your constant attention". The skeleton (A) drafts a few polished wordings for the user to pick.
- Hosting, the user's answer mighty-monkey-6ozi: "A: GitHub Pages, plain static page". HTML, CSS and SVG, no framework, no build step, no npm dependency; the github.io address (`https://exones.github.io/braid/`). Animation technology, the user's answer tidy-button-zz4w (B): GSAP as one local script file under `site/`, vendored with its licence notice and loaded from nothing outside; timelines for the main 10–15 s schema and the scenes, with ScrollTrigger if useful; reduced motion still shows still frames, and the page stays whole without script. GSAP's licence (its own, not MIT) is noted in the docs. The user had answered brave-basket-kn1s (the script question) just before: "I would see them replay on auto", so the animations loop by themselves. Turning Pages on is a repository setting, so it is the user's act: D prepares the workflow and changes no settings.
- Donations, the user's answer little-wagon-usmy: "B: GitHub Sponsors plus Ko-fi". `.github/FUNDING.yml` and buttons on the page. The accounts are the user's to set up; until then the links are marked as placeholders, on the page and in FUNDING.yml.
- Order, the user's answer quick-donkey-agwy: "I just first need mockups, and your ideas on how to build animations showing in a very visible way the advantages. Maybe even before, just the site structure and draft of copies in md and ... animation[s] ... like md skeleton". So A (skeleton), the user reviews it; B (mockups), the user reviews them; then C builds. Nothing is built before the user approves the step before.
- The skeleton, the user's answers (2026-11-29): the logline is the user's own wording, salty-turtle-hzyk: "Your own dev team that comes to you only when it really needs you."; bright-camel-xckx: "A, approve, four animations": the main living schema (it merges the question and PM scenes) and three scenes, each looping by itself.
- Design direction first, the user (through the PM): "first of all I need the direction for the overall design in terms of colors and typography, and then we can go to mockups." 0089/B starts with that step.
- Design direction: the user picked A, Ledger, in both light and dark (ancient-kitten-0coy), and added a light/dark switch in the header: "Switch would be nice". The page follows the system setting by default; the switch overrides it and is remembered; with no script the system setting applies.
- Early preview, the user's addition (through the PM): "for the site let's be honest that it's an early preview". "Early preview" is said clearly near the top (a badge or line by the headline, not only in the footer), with one short, plain note: it works and the author uses it daily; expect rough edges and changes; install from the repository, with no npm release yet. No claim of stability or production readiness anywhere.
- The mockups, the user's answer polite-forest-v8ip (2026-11-30): "A: approved, go build the first version. Add one row to A day with braid: the board nudges an agent that is stuck, or that ended its turn without finishing the work, so nothing silently stops." It replaces the four animations with the checkerboard of board crops (busy-tiger-llo6) and rewrites the Completion boxes to match. The user's answers after it, taking the PM's recommendations ("I like it ... go first version"): sleepy-magnet-i08y A, no main animation; green-forest-675k A, the heading "Discipline, built in." with "Your agents work like a well-run team."; windy-lion-8zl1 B, plain CSS, no GSAP: the moving crops are CSS animations, the page ships no third-party script, and GSAP (tidy-button-zz4w) is dropped.
- Before the final PR, the user (lucky-cookie-6t30, A, through the PM, 2026-11-30): seven changes from a competitor research of 13 products' pages, as strand 0089/F, shown to the user before the final PR.
- The site's address (the PM, 2026-11-30): the user's account has a user site (exones/exones.github.io) with the custom domain exones.io, so GitHub serves the project site at https://exones.io/braid/, and https://exones.github.io/braid/ answers 301 there. Use https://exones.io/braid/ in the README, docs, the publish steps and any canonical or og:url tag; name the github.io address only as redirecting. The user's publish steps include checking "Enforce HTTPS" in the exones.io site's Pages settings (the redirect goes to http:// today). No setting is changed by braid.
- Nothing is published, deployed or announced; no repository setting changes.
- The user's rule (through the PM, 2026-11-29): never go to the F: drive. No reads, listings, temp or gate folders, writes or deletes there; every temp folder stays on C: (the default temp folder, or the worktree). F:raid-gate-tmp-0089A is the user's to remove.
- The site lives in `site/` only. Brand colours, logo and icons come from `design/` (tokens, SVG logo, favicon), copied into `site/` so the page needs nothing outside its folder.
- Pictures of the board and phone come from the board's demo data (`braid board --demo`) or test data, never the user's real board. The animations use made-up data.
- Related to 0086 (Board lanes collapse, Held lane, Hold all, on `braid/0086-board-lanes-collapse-held-lane-hold-all`): it changes the board UI in `web/` and `docs/board.md`. This braid touches neither. The board pictures are taken from the demo board as it is on `main` when C runs; if 0086 merges later and the board looks different, new pictures are a leftover, not a reason to wait.
- Reviews until 2026-12-03 run on Claude_Everix / claude-sonnet-5-5 / effort high (cursor's usage is used up); BRAID.md stays unchanged.

## Out of scope

- Publishing, deploying, announcing, turning Pages on, creating the Sponsors or Ko-fi accounts, a custom domain: the user's acts.
- `web/`, `docs/board.md`, the CLI and the skills.
- Analytics, cookies, forms, a blog, more than one page, translations.

## Completion

- [ ] `site/index.html` is one self-contained static page (HTML, CSS and SVG, a few lines of the page's own script for the switch; no third-party script, no build step, nothing loaded from another host) with the layout and copy of the approved mockups (polite-forest-v8ip)
- [ ] The page follows the approved mockups (polite-forest-v8ip): a calm hero, the before/after with Claude Code and T3 Code, the discipline block and the "A day with braid" rows, each a problem and a crop of the demo board; the moving crops run on made-up data, and with reduced motion each shows as a still
- [ ] The page reads well at phone width and desktop width, in light and dark
- [ ] The board and phone pictures come from the demo board, not the user's real board
- [ ] An "Early preview" badge shows by the headline and its short note sits further down, as in the approved mockups (busy-tiger-llo6 moved the note out of the hero), and the page claims no stability or production readiness
- [ ] GitHub, the MIT licence, the donation buttons (GitHub Sponsors and Ko-fi, marked placeholders) and the early-work note are on the page; `.github/FUNDING.yml` exists with the placeholders
- [ ] A Pages workflow deploys `site/` once the user turns Pages on; no repository setting was changed
- [ ] The docs from BRAID.md `docs` say where the site lives, how to preview it and how to publish it
