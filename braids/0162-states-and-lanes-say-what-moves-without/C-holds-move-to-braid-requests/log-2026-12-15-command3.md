## 2026-12-15 18:38Z

Decided: (worker) the hold record on braid-requests carries only the hold's public part (words, who, by, waits-for, since, thread, programme, Hold all and its second holder). The limit pause a hold covers stays the braid's record in .braid/pauses.json, and the board's delivery state (targets, replies, stop, live) goes to a new .braid/hold-delivery.json: both are one machine's facts (proposal 14: provider names and usage don't belong on a public branch; thread ids and sends are per machine, and the board patches them every refresh, which must not commit or fetch). The brief's 'the limit pause it covers' is therefore not in the public record; the view puts it back under the hold. Cheap to reverse: the storage is behind the pauses store's readers and writers.

## 2026-12-15 18:38Z

Decided: (worker) every hold algorithm (holdBraid, holdAll, holdProgramme, the gos, holdsOf) stays as it was; only the pauses store under them changed, to one view over braid-requests, .braid/pauses.json and .braid/hold-delivery.json that each write splits again. A write that changes no public hold touches only .braid/ (no fetch); one that does is redone inside the record's write on the fetched branch, record lock first, then the pauses lock. Keeps the 18 test files of the hold behaviour meaningful with 5 fixture edits.

## 2026-12-15 18:38Z

Decided: (worker) a hold left in .braid/pauses.json before the upgrade is read as a hold and stays there until released or replaced; its words are never copied to the public branch (they were written when the file was private). One edge: a legacy Hold all second holder joins a new public hold as its heldAll and is published with it. Cheap to reverse.

## 2026-12-15 18:38Z

Found: the board's tick must start no synchronous process (board-stop test 'a signed-in pause starts no synchronous process'); reading holds from braid-requests in loadPauses spawned 25 git calls per tick. Fixed with primeHolds: the board reads the holds once per refresh, tick and Hold/Go action without blocking, and the tick's reads answer from it; this process's own writes update it (noteHolds). The CLI still reads the refs every time.

## 2026-12-15 18:38Z

Found: go texts after a release reach only the releasing machine's threads: each machine's acting board tells its own threads at the hold (delivery state is local), but sendGo runs where the release ran. A hold made on A and released on B leaves A's agents told 'held' until someone tells them. Proposed for a later item, not built.

## 2026-12-15 18:56Z

Decided: (coordinator, review of 0162/C at 8d165c98) hold text also refuses this machine's user and host name (whole words, any case), Tailscale names (*.ts.net) and IP addresses; the docs say exactly what is checked and that anything else is the writer's care. A damaged holds/*.json or a Git read failure must never read as no hold. .braid/hold-delivery.json is keyed by the hold, so a release and a re-hold from another machine don't inherit the old targets, replies or stop.

## 2026-12-15 18:56Z

Decided: (worker) a damaged hold file reads as a hold of its braid with the reason, and braid release (or a new hold) writes the file again, so the user has a way out without editing the branch; only a Git failure reading the whole record makes every hold unknown, as an unreadable .braid/pauses.json does. Delivery is keyed by the hold's run (the time of the first event after the braid's last release), not by the top holder's at: Hold all joining or leaving keeps what the board did, as before; a release ends the run. Names shorter than 3 characters are not checked (too many false refusals).
