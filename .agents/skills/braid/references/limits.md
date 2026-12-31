# Provider limits

How a braid's agents stop cleanly before a provider's usage limit and start again after the reset. The running board pauses and resumes by code: it sends each working agent on a provider over its threshold its own pause text, reads the `Paused:` replies in their threads, and resumes them after the reset, early when usage drops, or on the user's Resume now. Its texts are self-contained; do what they say. A busy agent gets the text at its next turn. Coordinators and PMs keep no limits check task, schedule no resume and run no `braid pause` for a limit. `braid help` lists `braid limits` and `braid resume --limit`. The `session` and `weekly` thresholds are this machine's, for every project on it; the user changes them with `braid limits set session|weekly "<n>% left"`, not in `BRAID.md`.

## Check before launch

`braid launch` checks the limits for the agent's model; a coordinator's launch is checked with `braid limits --role coordinator`. `unknown` (stale cache, no numbers, an `unsupported` provider such as `cursor`; also with a `blind since` line) never pauses: launch, and say so in one line.

- Exit 3, `pause`: launch nothing on that provider, say so once with the provider, window and resume time it prints, and end the turn. A PM-run coordinator also sends its PM `<number>: <provider> <window> over its threshold, resumes <time>; launching nothing` once per window. Don't poll or schedule anything.

## No free place

With `braid pace on` the board works out how many stories and strands (places) fit, so that the week's usage lasts until the reset. The mode is the machine's and the user's to change; `braid pace` shows it. In `shadow` (the default) and `off` nothing waits.

- **Not a pause, not a hold.** The places hold back only new work, and what runs goes on; a pause stops every agent on a provider at its limit; a hold is the user's or the PM's word.
- **What waits:** the worker of a new story or strand, or of an item with no work for 24 hours; also the next strand of a braid marked to go back to the queue, because more is at work than there are places. **What never waits:** reviewers, researchers, checkers, coordinators, PMs and sprinters themselves, messages and fixes to an item's worker, CI, merges, and the relaunch of an item worked on in the last 24 hours.
- **Exit 4** of `braid launch --role worker` (`no free place on <provider>: 2 allowed, 3 taken (…). Nothing launched.`, or for a marked braid `<number> goes back to the queue: more braids are at work on <provider> than it has places (2), and it is among the lowest. Nothing launched.`; do the same for both): no branch was made, no status changed, and the braid `waits in its programme's line`. Don't launch again, and add no `braid wait` or `braid ask`. Finish what runs (reviews, fixes, CI, merges), say once that the braid waits for a free place, and end the turn. The board tells the PM when a place is free; the PM's `Go: …` wakes you, and you launch then.
- **`<number> is in no line, so nobody is told …`:** under a PM, send it that line and end the turn (a sprinter: [fast lane](fast-lane.md)). Without one, `braid wait <number> "a free place" --until 2h --thread <your thread id>`, tell the user, end the turn, and launch once at the board's `Wake:`; refused again, the same again.
- **`--over-places`** launches without a free place: only for a braid the user asked for by name, or when the PM's go says so. Never on your own.
- **`note: the places on <provider> aren't known (…)`:** the launch went ahead; go on.

## On the board's texts

- **Pause** (`Pause for <provider> …`): do what it says, ending with the `Paused:` line it names. The board paused every agent itself: message no other thread. Until a resume, note each wake and end the turn again, as a hold text says too.
- **The PM's summary** (`Direct pause: …`): launch nothing on that provider, note the pause in the plan file, end the turn. No reply.
- **Resume** (`Resume: …`): check the state first (your checkpoint and log; a coordinator its branches, worktrees, threads and `braid next`), then go on. Run no `braid resume`.
- **The PM's resume ask** (`… Paused braids: …`): resume each braid in your order with `braid resume <number> --limit`; it clears the board's record and sends each agent its resume text by code. `braid resume --limit --all` does every board pause of the repository.
- **A pause that didn't reach everyone** (the board's message lists the silent agents): read their threads and pause them by hand if they still run.
- **A weekly window** pauses the same way, and the user sees it in the Questions panel until the reset. Never switch providers yourself: the user edits the role in `BRAID.md` `models` and says go, then `braid resume <number> --limit`.

## Without a running board

Nothing pauses and nothing resumes (no board, or `--no-pause`); the check before a launch still holds. When the user says go on or the reset has passed, `braid limits` exits 0: launch and go on; `braid resume <number> --limit` clears a leftover limit record (a hold stays). A user's "pause, limit close" means: send each agent on that provider a pause text like the board's, wait for the `Paused:` lines, end the turn until the user's go. A plain "hold" is a hold ([autonomy](autonomy.md), "Hold").
