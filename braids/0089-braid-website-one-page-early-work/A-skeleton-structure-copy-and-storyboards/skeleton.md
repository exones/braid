# braid website: skeleton (approved)

Approved by you on 2026-11-29 (bright-camel-xckx), not part of the site. It sets the page's structure, copy and animations before any mockup. Text in quotes or under **Copy** is what a visitor would read; the rest is notes. All names and numbers in the animations are made up. After the approval, the PR review added build detail, made-up data and two facts (`gh`, the pause footnote). The merge wording (sections 2, 3 and 5, and the main animation's ending) then followed your answer spicy-pencil-27wz.

The page in order: 1 Top, 2 What it solves, 3 How it works (the main animation, then three scenes), 4 Where braid sits, and the board, 5 What it isn't, 6 Footer.

## Logline

| Wording | Tone |
| --- | --- |
| **Your pick** (your own words, salty-turtle-hzyk): "Your own dev team that comes to you only when it really needs you." | Plain and direct; the team comes to you. |
| Considered: "Your own dev team that needs you only when it really needs you." | Warm; closest to your second-round request. |
| Considered: "Your own dev team. It asks for your attention only when it really needs it." | Calmer; names attention outright. |
| Considered: "Like having your own dev team that comes to you only when it really matters." | Softest; keeps the "like" of your first words. |

## 1. Top

**Purpose:** say what braid is and who it is for in five seconds, and let them try it.

**Copy**

- Small line above: `braid · early work`
- Headline: *Your own dev team that comes to you only when it really needs you.*
- Sub-headline: "Tell braid a goal. Agents plan it, build it and review it, and their requests reach you on one attention board only when they really need you."
- Under it, for whom: "For developers who already run AI coding agents."
- Next, a short line with a Git mark: "**Everything lives in Git. No database.** Plans, logs, reports and questions are plain files in your repository." Small print: "The board also keeps a little state, such as pauses, in local files."
- Install, headed "Install from a checkout":

  ```powershell
  git clone https://github.com/exones/braid.git
  cd braid
  pwsh -NoProfile -File ./scripts/Install-Skills.ps1
  ```

- Under the command: "Needs Node.js 26 (26.13.0 or newer), PowerShell 7.6+, Git and the GitHub CLI (`gh`, logged in). Agents run as threads in T3 Code; pull requests are on GitHub."
- Second note: "Not on npm yet. The `@exones/braid` package there is an older CLI, so don't `npm install` it."
- After the command: "Then add a `BRAID.md` to your repository and start a thread: `braid: add dark mode`. [Getting started]"
- Buttons: **View on GitHub** (primary), **See how it works** (jumps to section 3).

**Beside it:** the horizontal braid logo in the page's header; the strand symbol large and still beside the headline (below it on a phone). No animation here: the first screen stays calm and fast.

## 2. What it solves

**Purpose:** name the pains of running several agents, so the reader recognises their own, and show at once who runs the many work streams: the programme manager.

**Headline:** "One agent is easy. Five need a system."

A wide lead card first:

| Card title | Body copy |
| --- | --- |
| A programme manager for several work streams | "Give the programme manager a business goal. It slices it into braids, runs several work streams at once (two by default, more if you say), answers what it can and brings you what is expensive to reverse." |

Then four short cards:

| Card title | Body copy |
| --- | --- |
| Many agents, one repository | "Each item gets its own branch and one writer, so agents work side by side without writing over each other." |
| An attention board, not chat archaeology | "What needs you pops up on one board, with likely answers. Answer there, also from your phone¹." |
| Reviews and merges | "Medium and large changes get an independent review; small ones are checked by the coordinator. You choose: merge every pull request into `main` yourself (one line in `AGENTS.md` keeps `main` yours), or let the programme manager run free: it merges after review, green CI and its own live check." |
| Usage limits | "Near a provider's usage limit, the board pauses its agents at a clean point and resumes them after the reset²." |

Small print under the cards:

1. "On your phone through Tailscale; push messages through ntfy. Both are yours to set up."
2. "While `braid board` runs, for providers whose usage T3 Code reports."

**Beside it:** a small line icon per card, drawn with the strand shapes. No animation.

## 3. How it works

**Purpose:** show the workflow and make each advantage visible. This is the heart of the page.

**Headline:** "From a goal to a pull request."

**Intro:** "The whole picture first, then three short scenes. All on made-up data."

**Order:** the main animation, full width, right under the headline; below it scenes 1 to 3, stacked. The main animation replaces the earlier "a question reaches your phone" and "a programme manager runs several braids" scenes; the other three stay.

Each has a title, a caption, a row of step dots that follow the loop, and a small **Pause** button. All replay by themselves: they loop, resting on the last frame for a short pause before the next run. Scenes 1 to 3 open on the "before", greyed and labelled "Without braid", then switch to "With braid". The step dots only show where the loop is; they are not clickable.

### Main animation: the living schema

- **Title / caption:** "Your development organisation, at work." / "You give a goal. It becomes work streams. Only what needs you comes back."
- **Advantage:** one goal and one board instead of minding each agent and searching chats for questions.
- **Layout:** a hierarchy drawn top to bottom that stays on screen while it fills: **You** → **Programme manager** → **braids** (the programme's items, each with its coordinator) → **strands** → **workers and reviewers**. The **board** stands beside it, joined to You, with a small phone on it. On a phone it is one column, with the board between You and the PM.
- **Data:** goal "Get paid by invoice, on time"; braids `0042 Pay by invoice` (strands A, B, C), `0043 Overdue reminders` (A, B), `0044 Accounting export` (after 0042; it shows no strands); strands of 0042: `A Store the invoice choice`, `B Checkout option`, `C Email the invoice`; of 0043: `A Find overdue invoices`, `B Send the reminder`; the small question the PM answers: "Date format in the reminder email?" (answer: the customer's locale); the user's question `green-otter-4m2p`: "Charge a late fee on overdue invoices?", `A. Not yet (recommended)`, `B. Yes, 2%`; it blocks `0043/B`.

| Time | Frame | What moves |
| --- | --- | --- |
| 0 to 2 s | You give the goal. | The sentence travels from **You** down to the **PM**. |
| 2 to 4 s | The PM breaks it into three braids; 0044 waits for 0042. | Three strands fan out from the PM; 0044 stays grey. |
| 4 to 6 s | The braids break into strands. | 0042 and 0043 unfold into their strands, in order; 0044 stays one grey card. |
| 6 to 9 s | Workers build, reviewers check: two braids at once, one strand at a time in each. | Pulses run down to a worker and across to a reviewer; `0042/A` and `0043/A` tick done. |
| 9 to 11 s | Questions go up. The PM answers a small one; the late fee is yours. | Two question marks rise through the coordinators; one turns teal at the PM and clears; the other reaches the board, which turns amber: **Needs you**. |
| 11 to 13 s | You tap **A** on the board. | A tap ripple; "sent". |
| 13 to 15 s | The work goes on. The PM checks 0042 live and merges it. | The answer runs down to `0043/B` and its worker starts; the last strands of 0042 tick done; a check mark at the PM, **Live check**, and the 0042 strand loops into `main`; 0044 turns violet. |

- **Shown:** the programme manager running free. A line under the animation and its still: "Or keep `main` yours, and merge it yourself."
- **Length:** about 15 s, then a 3 s pause on the last frame; loops.

### Scene 1: A goal becomes braids

- **Title / caption:** "Say what you want." / "braid splits it into parts, asks about what is risky, and waits for your go."
- **Advantage:** a plan you can read and approve, kept in files, instead of one long prompt that is lost with the chat.
- **Data:** goal "Let customers pay by invoice"; braid `0042 Pay by invoice` with strands `A Store the invoice choice`, `B Checkout option`, `C Email the invoice`.

| # | Time | Frame | What moves |
| --- | --- | --- | --- |
| 1 | 0 to 2 s | Without braid: one chat, a wall of messages, "where were we?" | Grey bubbles pile up; the first ones scroll out of sight. |
| 2 | 2 to 3.5 s | With braid: you type the goal in one line. | The sentence types itself into a thread box. |
| 3 | 3.5 to 6 s | The plan: braid 0042 and its three strands, in order. | One thick strand splits into three; three cards slide in. |
| 4 | 6 to 8.5 s | A question, "Store the payment choice per customer?", and your **Go**. | The question card appears; the Go button presses. |
| 5 | 8.5 to 10 s | The files: a brief for the braid and each strand in `braids/`. | Small file icons drop under the cards. |

- **Length:** about 10 s, then a 2 s pause; loops.

### Scene 2: A worker, a reviewer and a PR

- **Title / caption:** "One writes, another checks." / "A pull request reaches you after the gate, CI and a review. 'Merge' asks the coordinator to merge it."
- **Advantage:** agent code doesn't land unchecked, and you choose who merges it.
- **Data:** strand `0042/B Checkout option`, branch `braid/0042/B-checkout-option`, PR `#128`, finding "No test for a declined invoice".

| # | Time | Frame | What moves |
| --- | --- | --- | --- |
| 1 | 0 to 2 s | Without braid: an agent commits straight to `main`; "did anyone test this?" | A red commit dot lands on the `main` line. |
| 2 | 2 to 4.5 s | A worker takes a branch of its own. | A violet strand leaves the braid branch; commit rings appear along it. |
| 3 | 4.5 to 7 s | The gate passes, PR #128 opens, CI turns green. | Three ticks fill one by one: gate, PR, CI. |
| 4 | 7 to 9.5 s | The reviewer finds one thing; the worker fixes it. | A note pins to the PR, a new ring is added, the note turns into a tick. |
| 5 | 9.5 to 12 s | The card sits in **To Review** with **Merge**. You press it. | The card slides into the lane; the violet strand loops back. |

- **Shown:** you merge, as a `braid:` thread leaves it by default. A line under the scene and its still: "Or let the programme manager run free: it merges after review, green CI and its own live check."
- **Length:** about 12 s, then a 2 s pause; loops.

### Scene 3: A limit pause and its resume

- **Title / caption:** "A usage limit is a pause, not a mess." / "Near the limit, agents save their work and stop. After the reset they go on."² Under the caption, in small print: "² While `braid board` runs, for providers whose usage T3 Code reports."
- **Advantage:** no half-finished edits, and no coming back to find that everything stopped hours ago.
- **Data:** provider `Claude`, session meter at `92%` (threshold 90%), reset 14:00, resume 14:05; agents: workers on `0042/B` and `0043/A`, one reviewer.

| # | Time | Frame | What moves |
| --- | --- | --- | --- |
| 1 | 0 to 2 s | Without braid: the limit hits mid-edit; three agents fail. | The meter fills to 100%; three cards turn red. |
| 2 | 2 to 3.5 s | With braid: the meter passes 90%. | The meter fills past the threshold tick and turns red. |
| 3 | 3.5 to 5.5 s | The workers commit and push; every agent, the reviewer too, answers "Paused". | A ring lands on each worker's strand; "1 of 3 … 3 of 3 answered". |
| 4 | 5.5 to 8 s | "Paused: Claude Session 92%, resumes 14:05". You are away. | The cards get a pause mark; a clock runs from 12:50 to 14:05. |
| 5 | 8 to 10 s | The agents resume without you. | The meter empties; pause marks go; the strands grow again. |

- **Length:** about 10 s, then a 2 s pause; loops.

## 4. Where braid sits, and the board

**Purpose:** show that braid is a layer over T3 Code, then show the real board.

**Headline:** "T3 Code runs the agents. braid runs the organisation."

### The screen: T3 Code and the braid board

One still, drawn picture (not a screenshot), on made-up data, full width.

**Left panel**, titled **T3 Code**, "where the agents run":

- A list of threads, each with its provider: `PM` (Claude), `0042 coordinator` (Claude), `0042/B worker` (Codex), `0042/B reviewer` (Cursor), `0043/A worker` (Claude).
- At the bottom: "Providers: Claude · Codex · Cursor, on your own accounts".

**Middle**, the connection, two labelled arrows:

- To the board: "thread states and provider usage".
- To T3 Code: "start a coordinator, wake, pause and resume, open a thread".

**Right panel**, titled **braid board**, "your software development organisation and orchestration layer":

- The programme card with its goal, "Get paid by invoice, on time", and under it "0044 Accounting export waits for 0042".
- Three lanes: **Needs You** with `0043 Overdue reminders`, **Working** with `0042 Pay by invoice`, **Done** with `0041 Customer billing address`.
- The open question on the 0043 card: `green-otter-4m2p`, "Charge a late fee on overdue invoices?", `A. Not yet (recommended)`, `B. Yes, 2%`.
- A thin line from the 0042 card to the `0042 coordinator` thread on the left.
- Small print: "Simplified: the real board also has To Review and To Do lanes."

Under both, a strip: "**Git**: braids, logs, reports and questions · **GitHub**: pull requests and checks".

**Caption:** "Agents work in T3 Code threads. braid organises them: who does what, what waits for what, and what needs you."

On a phone: T3 Code on top, the two arrows pointing down and up, the board below.

### The board and the phone

**Headline:** "What needs you comes first."

**Copy:** "One board for your projects: what waits on you, what is ready to review, what is being worked on. The rest stays out of your way."

**Pictures** (from the demo board, `braid board --demo`, never your own):

- The desktop board, wide. Caption: "The attention board on sample data."
- The phone, beside it (below it on a narrow screen). Caption: "The same board on a phone."
- One line under both: "Open it with `braid board`. Try it on sample data: `braid board --demo`."
- One more line below it: "Need to stop? Tell your programme manager 'hold', and it starts nothing new until you say go."

## 5. What it isn't

**Purpose:** set expectations and answer the trust question early.

**Headline:** "Your agents, your keys, your machine."

**Copy**

- "**Not a hosted service.** braid is a CLI and a set of agent skills. The board runs on your machine."
- "**Not a model or an agent host.** T3 Code runs the agents (Claude, Codex, Cursor) on your own accounts."
- "**Not another database.** Plans, logs and reports are plain files in your Git repository."
- "**Not a fixed process.** You choose: merge every pull request into `main` yourself (one line in `AGENTS.md` keeps `main` yours), or let the programme manager run free: it merges after review, green CI and its own live check."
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

Your choice (tidy-button-zz4w, B): **GSAP, one local file, no build**. The boxes and words are plain HTML, the lines, rings and icons inline SVG in the brand's colour variables, and GSAP moves them. The page stays plain static files, with no build step and no npm dependency.

| Technique | How | Trade-off |
| --- | --- | --- |
| The scripts | Two files in `site/`: `gsap.min.js` (GSAP core, 3.15.1 today; the only GSAP file, vendored with its licence notice beside it) and `animations.js` (our own scene code). Nothing is loaded from another host. | Updating GSAP is copying a new file by hand. |
| GSAP's licence | Its own "standard no-charge" licence (gsap.com/standard-license), **not MIT**. The licence of braid's own code stays MIT; the docs say the vendored file is not covered by it. | A second licence in the repository. |
| One timeline per animation | Each frame is a labelled step on a `gsap.timeline()`, so the main schema's 15 s reads top to bottom and a frame is retimed in one place. | The motion lives in script, not in the stylesheet. |
| Auto replay | `repeat: -1` with `repeatDelay` (3 s for the main schema, 2 s for a scene). The step dots follow the timeline. | Movement never ends, so each animation needs a Pause button. |
| Visibility | The browser's `IntersectionObserver` starts a loop from its first frame the first time it scrolls into view, pauses it when it leaves and continues it where it stopped on return, so only what is seen runs. No ScrollTrigger. | A few lines of our own. |
| Pause | **Pause** turns into **Play**. A loop the visitor paused stays paused, through scrolling away and back, until they press Play. | The script keeps the two reasons to be paused apart. |
| Words stay text | HTML for anything with words: sharp, selectable and readable at phone width; a scene reflows to one column, with its own timeline positions where the layout differs. | Boxes and connecting lines are two layers to keep aligned. |

**Reduced motion** (`prefers-reduced-motion: reduce`): only stills, with no dots and no Pause button.

- Scenes 1 to 3: a strip of the numbered frames with a line under each, side by side on a desktop and stacked on a phone.
- Main animation: one still of the whole hierarchy and the board, with the question on it, marked 1 to 7 where each row of its table happens, and the seven lines as a numbered list under it. The same on a phone, in one column.

**Markup:** the HTML holds both the stills and each moving stage; a stage is `hidden`. Only under `no-preference` (`gsap.matchMedia()`) does the script show the stage and hide its stills.

**Without script** the page is whole: the stills, all the copy and links. Print styles show the stills and hide the stages, whether or not the script ran.

**Weight budget** for the whole page, uncompressed: at most 850 KB.

| Part | Budget |
| --- | --- |
| GSAP core (73 KB) | 80 KB |
| HTML, CSS and our scene code, with the four animations | 150 KB |
| Logo and favicon (see below) | 150 KB |
| Two board pictures, compressed | 300 KB |
| Fonts: Poppins and Cascadia Code, subset, served from `site/` | 100 KB |

**The logo within its budget:** used as separate files, the traced SVGs (horizontal and symbol, colour and reversed, and `favicon.svg`) come to about 308 KB. Instead: the horizontal logo inline once (78 KB); its symbol reused with `<use>` for the large one beside the headline, and the whole of it for the footer; light and dark by CSS variables set to the colours of the `-color` and `-reversed` files; the favicon as `design/icons/png/favicon-32.png` and `apple-touch-icon.png` (about 9 KB). About 90 KB, with no change to the artwork.

**Left out**

| Left out | Trade-off |
| --- | --- |
| Other GSAP plugins and other libraries | Effects beyond timelines and visibility are written by hand. |
| A framework or a build step | Files are edited as they ship. |
| Video, GIF, Lottie | Frames are drawn, not recorded from the product; text stays sharp and follows light and dark. |
| Any external host (script or font CDN), analytics, cookies | No visitor numbers; files are copied into `site/`. |
