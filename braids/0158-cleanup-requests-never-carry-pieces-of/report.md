# 0158 report

## What changed

`scrub` (src/braids/cleanup-request.ts) removes what identifies the machine or the person, by shape and by known-private roots (no filesystem lookup, since whether a path is local can't be told from its text). The rule is D0158.1 in docs/decisions.md:

- Scrubbed: the known prefixes (home, repository and their parents), only where they end a folder name; drive paths; UNC (`\\host\` and `//host/share`); `~/`; POSIX paths under `/home/`, `/Users/`, `/root/`, `/mnt/`, `/media/`, `/Volumes/`, `/tmp/`, `/private/`, `/cygdrive/`, `/var/folders/`, `/var/home/`, `/var/tmp/`, `/run/user/`, `/c/`…`/z/` (also after `file://`).
- Left alone: every other `/a/b` (routes, slash commands), URLs, 3/4, and/or.
- A quoted path goes whole. An unquoted drive or UNC path, or one under a folder of home folders, drops everything up to the line end, a character no Windows name holds, a colon before a space or a closing bracket it didn't open; commas, brackets and full stops don't end it (they may be in a folder name). An unquoted POSIX or `~` path ends at the first white space, so a spaced one goes whole only when quoted or under a known prefix.
- A known prefix followed by a colon (POSIX: also other punctuation or a bracket) matches too (`<path>`). A prefix that holds home folders (the home's parent, `Users`, `home`) is never cut off; a path under it goes whole.
- A private root counts after `:` and `host:` too. The host of `file://host/` and `user@host:` is removed.
- A deep path without a space shows its last folder name, any other (a home folder itself included) `<path>`.
- T3 question text and `braid queue` text are now scrubbed with the known prefixes (home, repository, its parent).

Writers of free text to request records (braid-made):

- `contextOf` in src/braids/cleanup-request.ts (cleanup reason, the only text that carries git/T3 error text): scrubbed; tests in test/clean-request.test.ts.
- `wantedOf` in src/board/t3-requests.ts (T3 question text, up to 300 characters): now scrubbed; test in test/board-t3-requests.test.ts.
- `braid queue` in src/commands/queue.ts (text a coordinator types, passed to `openRequest`): scrubbed as a cheap guard; it is typed, so otherwise out of scope.
- `reportUnreached` in src/board/holding.ts (0156 FYI): ids, thread ids and fixed words only, T3's reason stays in the command output; no change needed.
- Withdraw/met texts in cleanup-request.ts, done.ts, start.ts: fixed words or handles; can't carry a path.
- `braid ask`, `handover`, `queue` text and context: typed by the user or an agent, out of scope.

Docs: docs/decisions.md (D0158.1). No other doc describes the scrub.

Test expectations changed by the user's rule: `in /home/ann lee: busy` now leaves `lee` (whole when quoted or under a known prefix); the two `/home/ann lee/code/proj…` cases now use a prefix or quotes; `/var/lib/x/y` is left alone.

## Verified

- Both edges fixed: new test "scrub leaves no fragment of a path (0158)" covers prefix inside a longer name, quoted path with spaces (3 quotes), unquoted with spaces (lowercase and multi-word names after the space), a URL left alone, UNC, POSIX, `~`, plain text unchanged; `node --test test/clean-request.test.ts`: all tests passing in the gate run below; the round-2 test "scrub leaves routes and slash commands, and drops paths under machine roots" covers the three reported examples and each scrubbed form.
- Existing records: `braid-requests` fetched read-only, 379 request files scanned for drive, UNC, `~/` and absolute POSIX forms. No cleanup request (key `cleanup`) holds a fragment. 8 agent-typed requests match by form (q-4mnk, q-6kjn, q-6udm, q-9pwn, q-k3q9, q-ktvq, q-tvx0, q-v9ju); most are generic `~/.tool` names, q-6udm quotes a local drive path. Nothing rewritten.
- Gate (fix round 2): `npm run verify`, 676 tests, 675 pass. The one failure, board-projects "pushes name the project…" (the notifier is never called), is in code this change does not touch and failed here in earlier rounds; CI runs it on clean machines. New tests go through `localPrefixes` and `contextOf` with the home's parent among the prefixes, and cover `host:`, `file://host/`, brackets and commas after a drive.

## Assumed or not checked

- inferred: an unquoted drive or UNC path drops the words after it up to the boundary (`C:\a\b failed` gives `<path>`); kept from round 1.
- inferred: a route under a listed root (`/home/…`, `/tmp/…`, `/t/…`) is scrubbed too; accepted with the list. Private roots not on the list (`/srv/`, `/opt/`, `/data/`) are left alone.
- not checked: paths with non-ASCII drive forms or `file://` URLs.

## Impact

- data: cleanup request context text (new requests only; published records untouched).

For later items:
- Scan the agent-typed requests above if the user wants them purged (not done here).
- A bare `host:` before a private path (`buildbox:/home/…`) keeps the host name: it can't be told from a word such as `error:`.
- On POSIX, T3 question and queue text can leave part of a spaced home followed by more words: their prefixes don't include the home's parent.

Needs the user: none
