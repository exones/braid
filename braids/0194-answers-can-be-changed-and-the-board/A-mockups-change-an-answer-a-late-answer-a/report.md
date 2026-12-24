# 0194/A: Mockups: change an answer, a late answer, a restart that fails

## What changed

[`mockups.html`](mockups.html) in this folder, self-contained, light and dark (the button at the top, or `#dark` in the address; `#f3` shows one frame), and [`screenshots/`](screenshots/) with every frame in both (`f1` to `f7`). Each case is drawn at the panel's first desktop width (480 px) and at 390 px. Invented test data only. Nothing in `web/`, `src/`, tests, docs or skills changed.

The design is approved by the PM, not yet seen by the user; no product code is built from it yet.

## Design choices

- **Change (✎) sits where the answer is:** on the card's “sent” line, on the line at the bottom of the window, and on every answered, dismissed or acknowledged row under Decided. The bottom line stays 2 minutes instead of today's 30 s.
- **One card for every change:** the facts (closed by whom, with what, when; agent told or not; worked since; PR and item), for an agent that had the old answer, the fixed sentence “braid can't tell what else the agent did, and undoes nothing”; one line on what the tap does (told: stop and undo only its own unmerged work; merged or Done: nothing merged is touched, the agent reports what putting it right would take and waits for you); then the options with the current one marked and not tappable, then a text field that is always there. It opens at the top of the panel from the sent line, and in place from Decided.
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
| 7 the facts, then the fixed sentence | 2a to 2d, 3, 5, 6. The sentence shows where the agent had the old answer (2b, 2c, 2d, 3d, 6d); where it never had one (2a, 3b, 3c, 5, 6b) it is left out, as decision 7 now says. |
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

## Decided choices

The PM approved the design on 2026-12-23 in the user's absence (warm-piano-ctng): “A. Approve, with A on all five choices.” The user has not seen it yet and may still change it.

1. The line with Change stays at the bottom of the window for 2 minutes, then Change is under Decided.
2. The change card always shows the text field under the options.
3. Unsent text of a closed question stays in its card until sent or discarded, also after a reload.
4. The fresh-session request offers only Dismiss.
5. Withdrawn and met questions are not listed under Decided; the late card and `braid answer --change` cover them.

## Docs

None affected: only files under `braids/` change.

For later items: none

Needs the user: the user still looks at the design, with the five choices above, before the braid's final PR into `main`.

## Impact

no impact outside its own code

## Verified

- Frames 1 to 7 render, light and dark: `screenshots/f1-light.png` to `screenshots/f7-dark.png`, taken with headless Chrome and a throwaway profile.
- The page's script runs to the end: every frame's screenshot run read its height from the title the script sets last (f1 1055, f2 2689, f3 2391, f4 1414, f5 721, f6 2068, f7 1347 px).
- `braid check`: exit 0, `braids OK: 179 braids, 334 strands` (one warning, about the shipped `free` preset, not this change).

## Assumed or not checked

- assumed: the facts on the change card can all be read by the board (when the agent was told, whether its thread ran since, the merge time). 0194/B and C build and test this.
- assumed: the light / dark button and the page on a real phone; only headless desktop Chrome was used.
- not checked: no gate, tests or build (brief: the PC is at full load, only files under `braids/` change).
