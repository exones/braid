# 0194/A: Mockups: change an answer, a late answer, a restart that fails

## What changed

[`mockups.html`](mockups.html) in this folder, self-contained, light and dark (the button at the top, or `#dark` in the address; `#f3` shows one frame), and [`screenshots/`](screenshots/) with every frame in both (`f1` to `f7`). Each case is drawn at the panel's first desktop width (480 px) and at 390 px. Invented test data only. Nothing in `web/`, `src/`, tests, docs or skills changed.

The page waits for your approval; no product code is built from it yet.

## Design choices (what the page proposes)

- **Change (✎) sits where the answer is:** on the card's “sent” line, on the line at the bottom of the window, and on every answered, dismissed or acknowledged row under Decided. The bottom line stays 2 minutes instead of today's 30 s.
- **One card for every change:** the facts (closed by whom, with what, when; agent told or not; worked since; PR and item), for an agent that was told, the fixed sentence “braid can't tell what else the agent did, and undoes nothing”; one line on what the tap does (told: stop and undo only its own unmerged work; merged or Done: nothing merged is touched, the agent reports what putting it right would take and waits for you); then the options with the current one marked and not tappable, then a text field that is always there. It opens at the top of the panel from the sent line, and in place from Decided.
- **After a change** the Decided row reads “changed by you”, shows the old answer struck through, and says whether the agent has the new one. While it hasn't, the row says braid won't merge the item.
- **Too late** the card stays where it is, turns red, keeps the text or the tapped option, and offers “Send it anyway” and “Discard”. It also covers the PM answering first: the facts are shown, and sending overrules.
- **Fresh session:** a muted line on the braid's or programme's card while it is on its way; after 20 minutes of being unable to start, a `do` request with the cause, “Sign in to T3” where that is the cause, and only Dismiss.

✎ is also today's “Custom answer” on an open question. The two never stand on the same card.

## Taps from the answer

- Frame 1, an option: **Change** (1), the other option (2). It sends. There is no third tap or dialog.
- Frame 1, typed: **Change** (1), type, **Send** (2).
- Frame 3, an option: **Change** on the row (1), the option (2). Reaching the row needs Decided unfolded first, which is finding the answer and not counted.
- Frame 3, no options: **Change** (1), type, **Send** (2).

## The parent's decisions, and where they are seen

| Decision | Frame |
| --- | --- |
| 5 what can be answered again | 3 (answered, dismissed, acknowledged), 6 (withdrawn, met). Waits and T3 approvals get no Change (note in 3). |
| 6 who may change | 2d (you overrule the PM). The PM changing only its own, and an agent recording your correction from chat, are command-line and can't be seen. |
| 7 the facts, then the fixed sentence | 2a to 2d, 3. Where the agent was not told (2a, 3c, 5) the sentence is left out, which departs from the decision's “then one fixed sentence”: an agent that wasn't told did nothing with the answer. |
| 8 what the agent is told | 4 (the two messages; the content is what is proposed, not the final wording) |
| 9 merge refuses while the answer is on its way | 4b |
| 10 two taps | 1, 2, 3 |
| 11 an unseen newer answer refuses the change | 5 |
| 12 `programme-close` follows the newest answer | 3 (note: the line its card adds) |
| 13 one path, `braid handoff --fresh` | not visible: a command line |
| 14 withdrawing goes on in the old session | 7 (Dismiss) |
| 15 work after the request cancels it | not visible: the board withdraws the request (note in 7) |
| 16 you are asked only after 20 minutes, in plain words | 7 |

Decision 4 (one more `answered` event, no new state) is the record's shape and can't be seen. With no board running nobody can show anything (16); the command says so.

## Open questions

The five questions below are what the page had to choose that the plan did not settle. The page shows option A of each.

1. **How long the line with Change stays at the bottom of the window after you answer.** A (recommended): 2 minutes, then Change is under Decided. B: until you close it with ✕ or reload. C: 30 seconds, as today.
2. **Whether the change card shows the text field at once.** A (recommended): yes, under the options, so a typed correction is also two taps. B: behind a button, as ✎ Custom answer is on an open question today: less on screen, three taps for a typed one.
3. **Where your unsent text lives when the question closed.** A (recommended): in the card, which stays in its place until you send or discard it, also after a reload. B: the card leaves as today and the text moves to the line at the bottom of the window.
4. **What the fresh-session request lets you do.** A (recommended): only Dismiss (the agent goes on in its old session). B: also an answer field.
5. **Whether withdrawn and met questions are listed under Decided, so you can answer them later.** A (recommended): no, Decided stays as it is; the late card of frame 6 and `braid answer --change` cover them. B: list them too.

## Docs

None affected: only files under `braids/` change.

For later items: none

Needs the user: the design, with the five questions above.

## Impact

no impact outside its own code

## Verified

- Frames 1 to 7 render, light and dark: `screenshots/f1-light.png` to `screenshots/f7-dark.png`, taken with headless Chrome and a throwaway profile.
- The page's script runs to the end: every frame's screenshot run read its height from the title the script sets last (f1 1055, f2 2683, f3 2425, f4 1414, f5 721, f6 2114, f7 1347 px).
- `braid check`: exit 0, `braids OK: 179 braids, 334 strands` (one warning, about the shipped `free` preset, not this change).

## Assumed or not checked

- assumed: the facts on the change card can all be read by the board (when the agent was told, whether its thread ran since, the merge time). 0194/B and C build and test this.
- assumed: the light / dark button and the page on a real phone; only headless desktop Chrome was used.
- not checked: no gate, tests or build (brief: the PC is at full load, only files under `braids/` change).
