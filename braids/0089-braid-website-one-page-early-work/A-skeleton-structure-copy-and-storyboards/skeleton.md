# braid website: skeleton (draft for review)

A proposal for your review, not part of the site. It sets the page's structure, copy and animations before any mockup. Text in quotes or under **Copy** is what a visitor would read; the rest is notes. All names and numbers in the animations are made up.

The page in order: 1 Top, 2 What it solves, 3 How it works, 4 The board and the phone, 5 What it isn't, 6 Footer.

## Logline: pick one

Your words: "like you own an IT development team which doesn't need your constant attention".

| | Wording | Tone |
| --- | --- | --- |
| **L1 (recommended)** | Like owning a development team that doesn't need your constant attention. | Closest to your words; plain and confident. |
| L2 | Your own dev team. Not your full-time job. | Punchy, a bit playful. |
| L3 | A team of coding agents that comes to you only when it needs you. | Says "agents" at once; leans on the board. |
| L4 | Hand over the goal. Come back for the decisions. | About how you work with it, not what it is. |
| L5 | An IT development team of your own, without managing it all day. | Keeps your "IT"; a little more formal. |

## 1. Top

**Purpose:** say what braid is and who it is for in five seconds, and let them try it.

**Copy**

- Small line above: `braid · early work`
- Headline: *Like owning a development team that doesn't need your constant attention.* (L1)
- Sub-headline: "Tell braid a goal. Coding agents plan it, build it on their own branches, have it reviewed and bring you pull requests. For developers who already run AI coding agents."
- Install, headed "Install from a checkout":

  ```powershell
  git clone https://github.com/exones/braid.git
  cd braid
  pwsh -NoProfile -File ./scripts/Install-Skills.ps1
  ```

- Under the command: "Needs Node.js 26 (26.13.0 or newer), PowerShell 7.6+ and Git. Agents run as threads in T3 Code; pull requests are on GitHub."
- Second note: "Not on npm yet. The `@exones/braid` package there is an older CLI, so don't `npm install` it."
- After the command: "Then add a `BRAID.md` to your repository and start a thread: `braid: add dark mode`. [Getting started]"
- Buttons: **View on GitHub** (primary), **See how it works** (jumps to section 3).

**Beside it:** the horizontal braid logo in the page's header; the strand symbol large and still beside the headline (below it on a phone). No animation here: the first screen stays calm and fast.

## 2. What it solves

**Purpose:** name the pains of running several agents, so the reader recognises their own.

**Headline:** "One agent is easy. Five need a system."

Five short cards:

| Card title | Body copy |
| --- | --- |
| Many agents, one repository | "Each item gets its own branch and one writer, so agents work side by side without writing over each other." |
| Questions, not chat archaeology | "What an agent needs from you lands on one board, with likely answers. Answer there, also from your phone¹." |
| Reviews and merges | "Medium and large changes get an independent review; small ones are checked by the coordinator. By default every merge is yours. You choose if braid may merge more." |
| Usage limits | "Near a provider's usage limit, the board pauses its agents at a clean point and resumes them after the reset²." |
| Stop everything | "Tell your programme manager 'hold' and it holds all the work it runs until you say go³." |

Small print under the cards:

1. "On your phone through Tailscale; push messages through ntfy. Both are yours to set up."
2. "While `braid board` runs, for providers whose usage T3 Code reports."
3. "With the board signed in to T3 Code, running agents are stopped; without that, the hold is recorded and passed to the coordinators."

**Beside it:** a small line icon per card, drawn with the strand shapes. No animation.

## 3. How it works

**Purpose:** show the workflow and make each advantage visible. This is the heart of the page.

**Headline:** "From a goal to a pull request."

**Intro:** "Five short scenes on made-up data."

Each scene has a title, a caption, a row of step dots and a **Replay** button. A scene opens on the "before", greyed and labelled "Without braid", then switches to "With braid". Scenes stack one under another.

### Scene 1: A goal becomes braids

- **Title / caption:** "Say what you want." / "braid splits it into parts, asks about what is risky, and waits for your go."
- **Advantage:** a plan you can read and approve, kept in files, instead of one long prompt that is lost with the chat.
- **Data:** goal "Let customers pay by invoice"; braid `0042 Pay by invoice` with strands `A Store the invoice choice`, `B Checkout option`, `C Email the invoice`.

| # | Frame | What moves |
| --- | --- | --- |
| 1 | Without braid: one chat, a wall of messages, "where were we?" | Grey bubbles pile up; the first ones scroll out of sight. |
| 2 | With braid: you type the goal in one line. | The sentence types itself into a thread box. |
| 3 | The plan: braid 0042 and its three strands, in order. | One thick strand splits into three; three cards slide in. |
| 4 | A question, "Store the payment choice per customer?", and your **Go**. | The question card appears; the Go button presses. |
| 5 | The files: a brief for the braid and each strand in `braids/`. | Small file icons drop under the cards. |

- **Length:** about 10 s, plays once.

### Scene 2: A worker, a reviewer and a PR

- **Title / caption:** "One writes, another checks." / "A pull request reaches you after the gate, CI and a review. 'Merge' asks the coordinator to merge it."
- **Advantage:** agent code doesn't land unchecked, or without you seeing it.
- **Data:** strand `0042/B Checkout option`, branch `braid/0042/B-checkout-option`, PR `#128`, finding "No test for a declined invoice".

| # | Frame | What moves |
| --- | --- | --- |
| 1 | Without braid: an agent commits straight to `main`; "did anyone test this?" | A red commit dot lands on the `main` line. |
| 2 | A worker takes a branch of its own. | A violet strand leaves the braid branch; commit rings appear along it. |
| 3 | The gate passes, PR #128 opens, CI turns green. | Three ticks fill one by one: gate, PR, CI. |
| 4 | The reviewer finds one thing; the worker fixes it. | A note pins to the PR, a new ring is added, the note turns into a tick. |
| 5 | The card sits in **To Review** with **Merge**. You press it. | The card slides into the lane; the violet strand loops back. |

- **Length:** about 12 s, plays once.

### Scene 3: A question reaches your phone

- **Title / caption:** "Away from your desk, still in charge." / "A question comes to your phone with the likely answers. One tap, and the work goes on."
- **Advantage:** work doesn't sit for hours on a question buried in a chat thread.
- **Data:** question `green-otter-4m2p`: "Charge a late fee on overdue invoices?", `A. Not yet (recommended)`, `B. Yes, 2%`; it blocks `0042/C`.

| # | Frame | What moves |
| --- | --- | --- |
| 1 | Without braid: three chat threads, one waiting since the morning, unnoticed. | A clock spins on; nothing else changes. |
| 2 | With braid: the card turns amber, **Needs you**. | The card moves into the Needs You lane. |
| 3 | The phone buzzes with the question's name and what it blocks. | A phone slides in; a notification drops. |
| 4 | The Requests tab; you tap **A**. | A tap ripple on A; "Sending…", then "sent". |
| 5 | The coordinator wakes and the worker starts. | The card goes to **Working**; a strand starts growing. |

- **Length:** about 10 s, plays once.

### Scene 4: A programme manager runs several braids

- **Title / caption:** "Give it a business goal." / "A programme manager slices it into braids, runs two at a time, and asks you only what is expensive to reverse."
- **Advantage:** one thread to talk to instead of minding each agent.
- **Data:** goal "Get paid by invoice, on time"; braids `0042 Pay by invoice`, `0043 Overdue reminders`, `0044 Accounting export`.

| # | Frame | What moves |
| --- | --- | --- |
| 1 | Without braid: you in the middle of five agents, all asking. | Question marks pop up around you, one after another. |
| 2 | You tell the PM the goal; three braids appear. | One line to the PM; three braid cards fan out. |
| 3 | 0042 and 0043 run side by side; 0044 waits for 0042. | Two progress bars fill; 0044 stays grey with "after 0042". |
| 4 | Small questions go to the PM ("The PM is handling"). One reaches you. | Teal marks flash and clear; one card turns amber with an arrow to you. |
| 5 | 0042 is checked live by the PM and merged; 0044 starts. | A bar completes and ticks; 0044 turns from grey to violet. |

- **Length:** about 12 s, plays once.

### Scene 5: A limit pause and its resume

- **Title / caption:** "A usage limit is a pause, not a mess." / "Near the limit, agents save their work and stop. After the reset they go on."
- **Advantage:** no half-finished edits, and no coming back to find that everything stopped hours ago.
- **Data:** provider `Claude`, session meter at `92%` (threshold 90%), reset 14:00, resume 14:05; agents: workers on `0042/B` and `0043/A`, one reviewer.

| # | Frame | What moves |
| --- | --- | --- |
| 1 | Without braid: the limit hits mid-edit; three agents fail. | The meter fills to 100%; three cards turn red. |
| 2 | With braid: the meter passes 90%. | The meter fills past the threshold tick and turns red. |
| 3 | Each agent commits, pushes and answers "Paused". | A ring lands on each strand; "1 of 3 … 3 of 3 answered". |
| 4 | "Paused: Claude Session 92%, resumes 14:05". You are away. | The cards get a pause mark; a clock runs from 12:50 to 14:05. |
| 5 | The agents resume without you. | The meter empties; pause marks go; the strands grow again. |

- **Length:** about 10 s, plays once.

## 4. The board and the phone

**Purpose:** show the real product, after the drawings.

**Headline:** "What needs you comes first."

**Copy:** "One board for your projects: what waits on you, what is ready to review, what is being worked on. The rest stays out of your way."

**Pictures** (from the demo board, `braid board --demo`, never your own):

- The desktop board, wide. Caption: "The attention board on sample data."
- The phone, beside it (below it on a narrow screen). Caption: "The same board on a phone."
- One line under both: "Open it with `braid board`. Try it on sample data: `braid board --demo`."

## 5. What it isn't

**Purpose:** set expectations and answer the trust question early.

**Headline:** "Your agents, your keys, your machine."

**Copy**

- "**Not a hosted service.** braid is a CLI and a set of agent skills. The board runs on your machine."
- "**Not a model.** It works with Claude, Codex and Cursor, run in T3 Code on your own accounts."
- "**Not another database.** Plans, logs and reports are plain files in your Git repository."
- "**Not hands-off by default.** It merges no work into your code unless you say so."
- "**Not finished.** This is early work: expect rough edges and changes."

Small print: "Your agents still talk to their providers, and braid uses GitHub for pull requests."

**Beside it:** nothing; text only.

## 6. Footer

- Logo and tagline: "Orchestrates agents. Keeps the ledger. Braids the work."
- Early-work note: "braid is early work, planned and built with braid."
- **GitHub:** `https://github.com/exones/braid`
- **GitHub Sponsors** (placeholder): "Sponsor on GitHub (coming soon)", not clickable until you set up the account.
- **Ko-fi** (placeholder): "Ko-fi (coming soon)", the same.
- **Licence:** "MIT licence", linked to the repository's `LICENSE`.

## How to build the animations

Each scene is plain HTML boxes (cards, lanes, phone) with inline SVG for the strands, rings and icons, moved by CSS.

| Technique | Why | Trade-off |
| --- | --- | --- |
| HTML and CSS grid for anything with words | Text stays sharp, selectable and readable at phone width; scenes reflow to one column. | Cards and strands are two layers to keep lined up. |
| Inline SVG for strands and icons; lines drawn with `stroke-dashoffset`, marks moved with `transform` and `opacity` | Light, sharp at any size, takes the brand colours from CSS variables in light and dark. | Hand-written paths; changing a scene means editing coordinates. |
| CSS `@keyframes`, all of a scene's on one duration, offset by delays | No library; the whole scene is readable in the stylesheet. | Retiming a frame touches several delays. |
| About 25 lines of inline JavaScript: start a scene when it scrolls into view (`IntersectionObserver`), and **Replay** | A visitor sees each scene from its first frame. | The page holds a little script, not only HTML, CSS and SVG. Without it: scenes loop all the time, mostly seen half-way, with a pause checkbox. |
| Play once, then rest on the last frame | A calm page; nothing moves endlessly beside text. | A late reader presses Replay. |

**Reduced motion** (`prefers-reduced-motion: reduce`): each scene's default markup is a still strip of its numbered frames with a line under each, side by side on a desktop and stacked on a phone. Movement is added only under `prefers-reduced-motion: no-preference` and when the script runs, so reduced motion, a blocked script and printing all show the same readable strip. No Replay button there.

**Weight budget** for the whole page, uncompressed: at most 700 KB.

| Part | Budget |
| --- | --- |
| HTML, CSS and script, with the five scenes' SVG | 150 KB |
| Logo and favicon (the traced SVGs in `design/` are 50 to 80 KB each) | 150 KB |
| Two board pictures, compressed | 300 KB |
| Fonts: Poppins and Cascadia Code, subset, served from `site/` | 100 KB |

**Left out**

| Left out | Trade-off |
| --- | --- |
| A JavaScript framework or animation library | No ready easing or timeline tools; timings are written by hand. |
| Video or GIF | Frames are drawn, not recorded from the product; text stays sharp and follows dark mode. |
| Lottie | No design-tool export; no player to ship. |
| Any external host (font or script CDN) | Fonts are copied into `site/`; the page stands alone and no third party sees visitors. |
| Analytics and cookies | No visitor numbers. |

## Questions for you

1. Which logline: L1 to L5, or your own wording?
2. May the page hold the small inline script above (recommended), or strictly HTML, CSS and SVG with looping scenes?
3. "Stop everything at once": on `main` a hold covers one braid, or everything one programme manager runs; there is no single button for every project. Is the card's narrower wording right?
4. Do the structure, the copy and the five storyboards stand, and what should change?
