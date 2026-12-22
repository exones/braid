# 0162/C: Holds move to braid-requests

## What changed

- **Holds are records on `braid-requests`.** New `src/braids/holdrecord.ts`: one file per braid, `holds/<braid>.json`, beside `requests/` and `lifecycle/`. It is a list of events that only grows: each event is the hold from then on, or `hold: null` for a release. Two versions of the file merge the way the lifecycle files do. The file holds only the hold's public part: words, who, by, waits-for, since, thread, programme, Hold all's mark and its second holder. The record branch's spec lists the new folder and its merge.
- **The pauses store is one view over three places** (`src/braids/pauses.ts`). Those places are the public holds, `.braid/pauses.json` (limit pauses, and holds from before the upgrade) and a new `.braid/hold-delivery.json` (what the board did for each hold on this machine: targets, replies, stop, live). Readers and writers still see one record per braid, with a limit pause kept under a hold as `limit`, so `holdBraid`, `holdAll`, `holdProgramme`, the gos, `holdsOf` and every board user work unchanged.
  - A write that changes no public hold writes only `.braid/`, with no fetch. The board's per-tick patches take this path.
  - A write that changes a public hold runs again inside the record's write on the fetched branch, taking the record lock and then the pauses lock. It adds one event per changed braid, then writes the local files.
  - An offline or refused push leaves the commit on the local branch, as for requests, and the command prints the warning.
- **Older holds still hold.** A hold in `.braid/pauses.json` from before the upgrade reads as a hold (marked `local` in memory). It stays in that file until it is released or replaced, and its words are never published.
- **Public text.** `checkHoldText` refuses words or a waits-for that name any of these, at every writer (the CLI, the board's Hold form and Hold all, the programme hold):
  - a local path (the same scrub as `braid drop --why`);
  - this machine's user or host name (`os.userInfo().username`, `os.hostname()` and its first label; whole words, any case, 3 characters or more);
  - a Tailscale name (`*.ts.net`);
  - an IPv4 or IPv6 address.

  Anything else private is the writer's care, and the docs say exactly that.
- **A damaged record never reads as no hold.** A `holds/<braid>.json` that can't be parsed (or that Git can't give) reads as a hold of its braid, with the reason and `braid release <n> clears it`. A release or a new hold writes the file again. A Git failure reading the record at all is a note: who is held is unknown, exactly as for an unreadable `.braid/pauses.json` (commands refuse, and the board leaves the project alone).
- **Delivery state is keyed by the hold's run.** The run is the time of the first event after the braid's last release. `.braid/hold-delivery.json` stores it with the targets, replies and stop, and they read only while the hold's run is the same. Hold all joining or leaving keeps them, as before. A release and a new hold, from any checkout, start a new run, so the old targets, replies and stop are never inherited.
- **Commands.** `braid hold <n> "<words>" --thread <id>` (also `--programme <slug> "<words>"` and `--all "<words>"`) and `braid release <n>` (also `--programme <slug>` and `--all`) are aliases of `braid pause --hold` and `braid resume` for holds. `braid release` never resumes a limit pause. The help lines and usage are updated.
- **The board doesn't block.** The board reads the holds once per refresh, tick and Hold/Go action without blocking (`primeHolds`), and the tick's many reads answer from that. Without it, a tick started 25 synchronous git calls (the board-stop test caught this).
- **Dropped counts as over.** The board's Hold and Hold all use `finished()`, so a Dropped braid is treated like a Done one: Hold refuses it ("is dropped") and Hold all leaves it out.

## Why

Braid 0162, "Already decided" 7, 10 and 14 (answers fancy-otter-4xu5, 4 and round-pebble-f9l5). Holds must reach every checkout and a braid outside any programme, so they go to `braid-requests`. Limit pauses stay on the machine because they carry one machine's provider accounts and usage. The board's delivery state stays local for two reasons: thread ids and sends belong to one machine, and the board rewrites that state every refresh, which must neither commit nor fetch. Decision D0162.2.

## Validation

- New `test/hold-record.test.ts` (11 tests):
  - Two clones of one repository share a bare origin. In each case a hold is made in one clone and read in the other after a fetch, then released there and read back in the first. This covers `braid hold`/`braid release`, `braid pause --hold`/`braid resume`, the board's Hold/Go and Hold all/Go all.
  - The lane before the hold and after the release, for a braid with no programme (To Do and In Progress), a queued braid (Queued → Held → Queued, its queued record untouched) and a programme hold.
  - Upgrade fixtures in today's `.braid/pauses.json` format: an older hold, and an older hold with its limit kept under it. A new hold over a local limit pause, released back to that limit pause.
  - Windows and POSIX paths refused in the words and in waits-for, from both the CLI and the board.
  - A dropped braid refused by Hold and left out of Hold all.
  - This machine's real user and host name, a Tailscale name and IPv4 and IPv6 addresses refused, from the CLI and the board's Hold form, in the words and in waits-for. Ordinary words pass: `exonerate`, `12:30`, `1.2`.
  - A damaged hold file reads held with its reason, and the release writes it again. A record tip Git can't read makes `knownPauses` unknown, `pausedOrHeld` true, and `braid resume` refuses.
  - What the board did for a hold survives Hold all joining (same run), and is not inherited after a release and a new hold from the other clone.
- Five existing fixtures that read or wrote holds straight from `.braid/pauses.json` now use the record branch or `.braid/hold-delivery.json`: `test/holds.test.ts` (2), `test/board-hold-all.test.ts` (3, one with a changed expectation) and `test/pm-requests.test.ts` (1). The behaviour under test is the same, with one exception in the board-hold-all "sending doesn't stick" test. That fixture used to overwrite the whole file, which also dropped braid 0062's Hold all hold. Now 0062 stays held, so its coordinator `co2-a` is told too.
- The worker gate passed on the branch with the braid branch merged in (0163, 0164, 0165): `npm run verify -- -Tests <33 files>`, under Verified below.

Docs updated: `docs/cli.md` (Pauses, and table rows for `braid hold` and `braid release`), `docs/board.md` (Paused, Hold all's "one record", unreadable hold file, programme Held), `docs/braids-format.md` (Pauses, and a new Holds section), `docs/getting-started.md` (the hold paragraph), `docs/decisions.md` (D0162.2, and a pointer in D0086.1). The CLI help is in `src/cli.ts`. Unchanged: README.md (it names no hold file), docs/autonomy.md (limit pauses only), docs/development.md, docs/roadmap.md and docs/npm-distribution.md (nothing about holds).

## Open

- Test choice for the gate: the picker suggested every test, because `src/cli.ts` is shared. I ran an explicit set of 33 files:
  - every test file that names hold or pause functions or `.braid/pauses.json` (19);
  - the new test;
  - `cli`, `startup-modules` (the CLI's help and module loading);
  - `lifecycle`, `requests`, `requests-record`, `requests-read`, `board-requests` (the record branch's spec gained a folder and a merge);
  - `board-wake`, `board-start`, `start`, `stored-statuses` (readers of holds through `pausedOrHeld` and the wake);
  - `record-push-lfs` (0164's push flags, which the hold writer goes through via `writeBranch`).

  CI runs the full suite.
- Run time: the gate took 280 s.

For later items:
- (0162/D, 0162/F) The PM's auto-advance (the runner) should skip a held Queued braid. The hold doesn't touch the queue, which 0162/B will put in the plan file, so release leaves the braid in line. The runner has to read `holdsOf` before it takes a braid.
- Go texts after a release reach only the threads of the machine that released. Each machine's acting board tells its own threads when the hold arrives, but `sendGo` runs where the release ran. A hold made on one machine and released on another leaves the first machine's agents told "held". A board could send the go text itself when a hold it acted on disappears.
- With two boards acting on one repository on two machines, both send the PM its hold text. A PM thread that lives on the other machine fails as "unknown thread" and is retried every refresh while the hold lasts.

Needs the user: none

## Impact

- components: the `braid` CLI (new `braid hold` and `braid release`; `braid pause --hold` and `braid resume` now write holds to the record branch) and the board (Hold, Go, Hold all and Go all write the record; each refresh reads it once without blocking).
- data: new `holds/<braid>.json` files on `braid-requests`; new `.braid/hold-delivery.json`; `.braid/pauses.json` now holds only limit pauses and older holds.
- upgrade: holds from before the upgrade in `.braid/pauses.json` still read and release. An older braid CLI doesn't read `holds/`, so to it a braid held after the upgrade isn't held: update every machine before holding (in the final PR's recap, with 0162/A's note).
- docs: `docs/cli.md`, `docs/board.md`, `docs/braids-format.md`, `docs/getting-started.md`, `docs/decisions.md` (D0162.2) and the CLI help.
- client communication: hold words are now public on `braid-requests`. The braid and braid-pm skills (0162/F) should say so where they tell agents to hold, and name `braid hold` and `braid release`.

## Verified

- A hold made by each writer is one record on `braid-requests`, read from another checkout after a fetch, and closed by each release path: `test/hold-record.test.ts` "a hold by braid hold, braid pause --hold, the board's Hold or Hold all …", passing in the gate run.
- No-programme, queued and programme braids each go back where they were: `test/hold-record.test.ts`, three lane tests, passing.
- An older `.braid/pauses.json` hold still holds, and a hold over a limit pause releases back to the limit pause: `test/hold-record.test.ts`, two upgrade tests, plus `test/holds.test.ts` "older readers: …", passing.
- Hold text with a Windows or POSIX path is refused: `test/hold-record.test.ts` "hold text naming a local path is refused …", passing.
- The board's tick still starts no synchronous process: `test/board-stop.test.ts` "a signed-in pause starts no synchronous process", passing. It failed with 25 `spawnSync git` calls before `primeHolds` (log, Found).
- Worker gate: `npm run verify -- -Tests <33 files>` exited 0 in 280 s. The docs gate passed (no trailing whitespace), typecheck and build passed, and the tests reported `ℹ tests 472`, `ℹ pass 472`, `ℹ fail 0`.
- The new hold-text, damaged-record and run tests pass in `test/hold-record.test.ts`. The run test fails on the first round's code: that code applied delivery by braid, so the old targets read after the re-hold.

## Assumed or not checked

- assumed: two real machines behave as the two clones with a bare origin in the test. Only the fetch and push of `braid-requests` cross between them, and those use the record's existing writer.
- assumed: the IPv6 pattern catches the full and the `::` forms. A bare four-group string such as `a:b:c:d` is not refused, so that is the writer's care.
- inferred: holding the pauses lock during a hold write's push (one push per hold or release, seconds) is acceptable. The board's patches wait for it under the lock's 10 s rule, and a push longer than that would make a board patch give up for one tick. Not measured.
- not checked: the full suite (CI runs it on the PR).
