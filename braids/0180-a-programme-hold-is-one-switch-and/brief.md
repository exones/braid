---
id: '0180'
title: "A programme hold is one switch, and Queued shows what can start"
status: Working
labels: ["kind:story", "tier:L"]
dependencies: []
related: ['0177']
delivery: epic
---
## Goal

Programme pm/autonomous-dev-machine, plan row P81. The user holds or releases a programme with one switch, its braids are held only because the programme is, and the Queued lane shows what can start. On 2026-12-18 one programme hold (a usage pause in another project) left 38 separately held braids, and that project's Queued lane showed 1 real card and 11 dashed stubs with cut titles, two "1" badges and a false "Going back to the queue".

## Plan

| Strand | What | Kind, tier | Needs |
| --- | --- | --- | --- |
| 0180/A | Mockups of the whole design first, approved by the user; then the switch itself: its record, the one reader of holds, the lanes, the CLI, the upgrade | story, L, ui | none |
| 0180/B | The board to the approved mockups: banner, Queued lane, the "continue how?" question, phone; then the docs of the whole braid and the braid-pm skill's line | story, L (edits a skill), ui | A |

Two work strands, not one: A changes who may start work and needs a tier L review of its own; B is the page on top of it. The mockups are A's first step, not a strand, so they cost no CI round. There is no docs strand: B is last, so it brings the docs up to date as a whole (the PM's change, 2026-12-20: each extra PR costs about 25 minutes of Windows CI).

## Already decided

**The user, binding:** "when I hold the programme the whole programme is held BUT it shouldn't then put me in situation of 20 individually held braids which I don't know anymore if they all should be unheld"; "They should be held for sure, but transitively"; on restarting a braid, it should ask "do you want to unhold the programme / rearrange the queue". Programme rule (2026-11-22): lean, no spaghetti states, reliable calls. On phones, card action buttons are icons only, with accessible labels (D0170.2).

**The design agreed with the user** (2026-12-20):

1. Holding a programme is one hold on the programme; nothing is written on its braids, and braids added later are held too. A braid's own hold is separate, with its own reason, and exists only when that braid was held specifically. Hold all works the same way one level up.
2. Releasing the programme puts everything back as it was, in the same columns and order; only braids with their own hold stay held.
3. Under a held programme: a Working braid finishes its current step ("stopping for the hold"), then goes to the front of the programme's line in Queued as started n/m, so Working empties; Queued braids stay in place under a heading such as "<programme> · held: usage pause", still reorderable; Needs You stays and can be answered, but no work starts from the answer; Not started and Done don't change; the Held lane shows only braids held on their own.
4. One banner for the held programme (since when, why) with one Release button.
5. Continuing one braid of a held programme asks, on the board: "Only <n>" (the programme stays held, the braid is marked "running despite the hold"), "Release <programme>, <n> first" (the hold ends, the braid goes to the front, the rest follow in order), or Cancel. The dialog shows the next few braids in the line. Adding a braid to a held programme's line doesn't ask. The CLI never guesses.
6. In chat, a PM told "continue <n>" under a held programme asks the same unless the words already settle it: one short line in the braid-pm skill.
7. Queued: only braids that can start are cards; braids of that line held on their own collapse into one line, "N held braids keep a place", which opens to full titles that can be dragged; each programme's line has its own heading, so one number 1 per line; a braid told to continue leaves the line, so the false "Going back to the queue" can't occur.
8. Added with the mockups' approval (2026-12-20, the user: "now our working / queued and other are all mixed between projects / programmes (when no filter applied)"). With no filter, Queued, Held and Not started have a foldable heading per project and programme ("<project> · <programme>"), and "<project> · no programme" for the rest; Needs You and Working stay mixed, most urgent first, each card showing its project and programme; Done stays mixed, newest first. One project selected: headings without the project's name. One programme selected: no headings.

**Settled by the approved mockups:** the numbers in a line stay the real places (1, 3, 6), and the line of held braids names the missing ones; under Hold all a stopped braid of no programme waits in Queued under a "No programme" heading, without a number.

**Decided at planning** (the coordinator; each may change at the plan's review). Facts marked read are from the code at e3934c34.

1. **The switch is the plan file's `hold:` line** on `pm/<slug>`, written by the command and the board as one commit through the writer of `queue:` (`src/braids/planqueue.ts`). Nothing new is stored. Read: the key exists (`<ISO time> <words>`), and `holdsOf` already reads it as holding every open braid of the plan, later ones and sprinters included, when no record is tagged with the programme.
2. **An older installed braid reads it as held**, for that reason: the line keeps today's format, with who held it and what it waits for written inside the words. A new file on `braid-requests` is rejected: read, `holdsIn` skips any file not named `holds/<4 digits>.json`, so an older braid would read the programme as free. A new plan key is rejected too: the plan parser refuses unknown keys.
3. **"Only <n>"** is one event in that braid's `holds/<n>.json`: a release carrying `despite: <slug>`, which counts only while it is later than the programme's hold, so the next hold covers the braid again with nothing to clean up. An older braid sees a plain release and still holds the braid by the plan: the safe side.
4. **Old tagged records keep holding.** Records tagged with a programme read as that programme's one hold (since the oldest, its words), covering all its open braids; they are not rewritten at the upgrade. A braid whose tagged record was released on its own reads as running despite the hold. Release of the programme clears the tagged records and the line.
5. **Unknown is held.** A plan that can't be read or parsed, or a local and a remote `pm/<slug>` that have diverged where either says held, reads as held. Read: today `chooseRefs` takes the local branch unless the remote is ahead, so a diverged local copy would hide a hold made on the board.
6. **Order without a saved copy.** The commit that holds also puts the programme's started braids at the front of `queue:`, with the hold's time as their `since` (the 0171 line: Working with the line badge while the step ends, then Queued started n/m). The commit that releases clears `hold:`; entries with the hold's time whose agents still run leave the line and stay Working, the others stay first in line for the PM's continue (D0171.6), since starting them all at once would pass the programme's limit.
7. **"Finishes its current step" means today's hold behaviour**: the agents stop at the next clean point, commit, push and answer `Held:`, and a signed-in board interrupts long turns first. It does not mean working on to a finished PR, which a usage pause can't afford.
8. **Hold all** is one file, `holds/all.json`, on `braid-requests`, covering every open braid, later ones included. Older versions can't read it, so the same commit also writes today's per-braid `all` marks for them; new versions take the switch as the truth and show no mark as a braid's own hold. Left open: on a machine with an older braid, a braid added after a Hold all reads free until that machine is updated. The marks go away in a later version.
9. **The CLI asks by refusing.** `braid release <n>` on a braid held by its programme changes nothing, exits non-zero and names the two commands: `braid release <n> --only`, and `braid release --programme <slug> --first <n>`. `braid queue --take` takes nothing from a held programme except braids running despite the hold.
10. **Told to continue means out of the line.** `braid queue --take <n>` takes a named braid and prints the go to send, as `--take` does for the first one; `--only` also takes the braid out. The card says "Going back to the queue" only when the braid was queued after its current run started.

Related to 0177 (Context size on the board, on `braid/0177-context-size-on-the-board`, Planned): both change the cards and `src/board/model.ts`; no shared rule; whichever merges second merges `main` in. 0176 and 0179 share nothing with this braid.

## Out of scope

- Limit pauses (provider usage) and their resume, a braid's own hold, the order of the line and the PM's auto-advance.
- Rewriting or cleaning up the old tagged records in other projects.

## Completion

- [x] Holding a programme writes one commit on `pm/<slug>` and no hold record on any braid; every open braid, one added later too, is held; releasing it returns the lanes and the line order, except that started braids whose step ended wait first in the line
  Proof: 0180/A's tests, and the PM's live check on a scratch project: hold with Working, Queued, own-held and Needs You braids, add one, release, and compare the lanes and the line before and after.
- [x] No held braid starts because of the upgrade, on a new or an older installed braid
  Proof: 0180/A's upgrade table: a build of `main` at e3934c34 (what is installed today) and the new one read the same repositories (38 tagged records; a new hold; an "Only" braid), and neither reads a held braid as free.
- [x] The board matches the mockups the user approved, on desktop and phone
  Proof: 0180/B's screenshots beside the approved mockups.
- [x] The docs and the braid-pm skill say the same as the product
  Proof: 0180/B's report lists each doc checked.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
