`braid clean` keeps what still holds work, says why for every folder it keeps, sweeps finished planning and PM worktrees, settles the cleanup request's edge cases, and tells the user what it is doing. Nine strands, all merged into the braid branch: A, B, C, D (safety), E, F, H, I (speed and feedback), G (docs).

- **Safety (A, B, C):** a recorded folder that is the main checkout, the current checkout, another record's folder or a T3 thread's folder is kept, and `braid review` / `braid launch --child` refuse such records (wap4, 9ufl, kw5d). A branch checked out in a worktree is never deleted (xv4b); an unpushed submodule tag keeps its worktree (qaam); `braid clean <id>` prints its skip lines (hnu4); 7uiu was already fixed on `main` (test kept as a pin). The dry run and `--yes` agree on a T3-create-locked folder, which shows as "busy, retry later" and stays out of the cleanup request (vui4).
- **Cleanup request (C):** survives the close-while-writing race, is refreshed or withdrawn on every run, an older build's request moves, no request on an empty item (vwss, u4a8, py2b). The scrub (with 0158) drops file:// and bare hosts, keeps routes whole, and runs unquoted drive, share, `~` and private-root paths to the line end.
- **Plan and PM worktrees (D):** finished `plan-*` and `pm-*` worktrees go when safe; a live one is kept; `pm/<slug>` is never deleted.
- **Speed and feedback (E, F, H, I):** a dry run's keep checks run in a worker pool; `braid clean <id>` reads only its item and no longer asks T3 about other braids' records; progress lines and a heartbeat keep the longest silent stretch to about 5 s; `accept --merge` says when it waits for mergeability. Keep/remove output stayed byte-identical to `main` in every everix comparison.
- **Docs (G):** `docs/cli.md` has a `braid clean` section; D0159.5 and D0159.6 added; D0085.1–3, D0154.1 and D0158.1 amended; README, braids-format, board, roadmap, development and the `clean` help line updated.

Speed box: accepted by the user as satisfactory for now (muddy-turtle-0t6r, 2026-12-15), at the speed measured below. `braid clean <id>` for a finished item on everix takes about a minute on a loaded machine (0159/H: median 59 s vs 104–105 s on the base; verdict can't decide), with about 11 s reading T3 and GitHub and about 13–15 s of checks (0159/I). The user time-boxed it (tidy-cloud-z5bc); the rest is leftover 2026-12-14-53p7 and 0088/B (the T3 read).

Decisions: the user dropped the whole-project time target and kept "a few seconds" for `braid clean <id>` (2026-12-14, via the PM); H and I merged with that box open (tidy-cloud-z5bc); F merged with the speed boxes open (wild-violin-03et); the two new scrub shapes accepted for the braid branch (polite-kitten-38eg), to be decided with this PR; the PM's ordering decisions (E, F before C while 0158 waited). Own: B also covered rest()'s sweep of idle threads' t3-* folders; C's scrub keeps privacy over kept words.
For later items: leftovers 2026-12-15-berb (clean can remove a worktree a thread still has checked out: an idle thread's merged item or plan worktree, and with T3 unreadable one with a running thread), 2026-12-15-tw5c (scrub leaks, the base's and the two new shapes), 2026-12-14-53p7 (overlap clean <id>'s checks with the read), 2026-12-15-npyn (roadmap wording), and the earlier strands' leftovers named in the log.
Needs the user: security: two narrow new scrub shapes publish a name the base removed (a Linux/macOS user name after a relative or route-like segment such as rootfs/home/<user>/x; part of a Windows folder name holding "=/" or " (/"), accepted for the braid branch, decided by the user with this PR (leftover 2026-12-15-tw5c). scope: the speed box is left open.

## Impact

- components: the `braid` CLI's `braid clean` (keep rules, item-only read, pool, progress), `braid review` and `braid launch --child` (refuse unsafe records), `braid accept --merge` (progress line), the cleanup request and the scrub (`src/braids/cleanup-request.ts`, also used by `braid queue`). Handled in A–I.
- data: `.braid/reviews.json` gets fewer bad records; existing records unchanged; the request record keeps its format (a moved request is withdrawn as `replaced by <handle>`). No `.braid/` format change.
- install: the build adds two worker files (`dist/braids/worktree-checks-worker.js`, `dist/braids/heartbeat-worker.js`), loaded by URL; packed with `dist/`.
- upgrade: no state or format changed; an older build's cleanup request is moved (C).
- docs: updated as a whole by 0159/G (list in G's report.md).
- client communication: no skill change; the README and `docs/cli.md` tell users.

## Verified

- Each safety leftover has a regression test that fails on `main` and passes here: A's report.md (wap4, 9ufl, kw5d), B's (xv4b, qaam, hnu4, zdvr; 7uiu passes on both, kept as a pin; q0iv by `rg`), C's (vui4, vwss, u4a8, py2b and the scrub cases).
- Plan/PM sweep: D's fixture tests (report.md of D); a live one kept.
- Keep/remove decisions unchanged by the speed work: E's 30 everix dry runs byte-identical, F's and H's comparisons identical where T3 answered (their report.md and log entries).
- Every strand's PR: independent review not blocking at the merged head, and CI `verify (ubuntu-latest)`, `verify (windows-latest)` green (log entries, 2026-12-13 to 2026-12-15); braid branch CI green at 46f4a6b (`braid wait 0159`).

## Assumed or not checked

- The few-seconds target is not met (measured, see above); the user accepted the box at this speed; no timing on Linux or a cold cache (E).
- inferred: berb's removals of an idle thread's merged checkout are mostly the intended cleanup of a finished child; the case with T3 unreadable and a running thread is not tested.
