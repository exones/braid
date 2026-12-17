# 0170/A triage of the open leftovers

Checked against main at 07ea5339 (2026-12-17). 296 leftovers were open at the start; three the PM added afterwards (2026-12-17-a6up, -cimn, -x4vc) are included: 299 rows. Row titles are shortened; `braid inbox show <id>` has the full text. Hours in `[...]` are estimates for the `fix` and `propose-small` rows. `propose-small`: no owner, about an hour or less, not in B-F. `propose`: too big, needs a format, skill or noticeable UI change or a user decision, a new feature, or nothing to fix yet.

| id | area | title | verdict | evidence or note |
| --- | --- | --- | --- | --- |
| 2026-11-23-14vt | board | The board service log could be owner-only like the address file | fix 0170/C | the service log never gets the owner-only ACL: openSync 0o600 (src/commands/service.ts:470) does nothing on Windows, the address file uses ownerOnlyAcl (src/board/address.ts) [0.5h] |
| 2026-11-23-th6n | board | braid board service status and remove can't tell the task's board from a hand-started... | propose-small | status/remove can't tell the task's board from a hand-started one (src/commands/service.ts only says "started by hand?"); needs a session marker [1h] |
| 2026-11-24-11u3 | board | The opened event reads differently in the CLI and the details panel | route 0098 | event wording differs between `braid requests` history and the panel; CLI and board agreeing |
| 2026-11-24-8wr2 | board | A stale pendingBackgroundTasks entry could keep a thread counted as running forever | closed-fixed | src/board/t3.ts:356: a pending task counts only while it lives (0136, D0136.1) |
| 2026-11-24-lce1 | board | At phone width the copy chip's copied badge overlaps the project tag | fix 0170/D | copy chip's "copied" badge placement at phone width (web/src/App.tsx:412) [0.3h] |
| 2026-11-24-lqkl | docs and comments | mergegate.ts names its decision D-merge-gate instead of D102 | fix 0170/F | src/commands/mergegate.ts:1 still says D-merge-gate, not D102 [0.1h] |
| 2026-11-24-mtht | clean | A stale comment in braid clean says Done is read only on the local branch | fix 0170/F | src/commands/clean.ts comment on the Done read is stale [0.2h] |
| 2026-11-24-ob08 | docs and comments | braid answer on a timed self wait says "waiting on braid self", and board.md's braid... | fix 0170/F | the answer wording is fixed (src/commands/requests.ts:546); the docs half holds: docs/board.md:167 (braid with strands) still doesn't list a timed wait, only implies it by "no open request" (the code holds the stall off, src/board/model.ts:1144,1240) [0.1h] |
| 2026-11-24-sojn | CLI and records | A stored To Do does not override a started event | closed-fixed | src/braids/lifecycle.ts:196: an edit to Planned records a `planned` move that overrides a started event (src/commands/edit.ts:84) |
| 2026-11-24-vw65 | CLI and records | braid wait with ci: all and no check yet ends its exit-3 line in an empty "; " | propose-small | cosmetic: src/commands/wait.ts:213 can end in an empty "; " before any check appears [0.3h] |
| 2026-11-25-01yh | tests | The requests multi-process lock test fails under machine load | closed-fixed | 7ca517f7 (0078/J, PR #332): lock tests hold under load |
| 2026-11-25-1onw | CLI and records | Spoken handles: small gaps left after 0072/G | propose-small | two missing tests and q-codes in `braid decisions`; same as 03t9 item 1 [1h] |
| 2026-11-25-3l8r | skills | The braid skill says "S: read the diff yourself" while merge condition 3 needs an... | route 0092 | skill wording: tier S "read the diff" vs merge condition 3 |
| 2026-11-25-52wx | docs and comments | Docs after 0075: roadmap, D77 and D106 lag the code | fix 0170/F | docs/roadmap.md 0075 line, D77, D106 lag the code [0.3h] |
| 2026-11-25-7s0b | tests | Older request-list tests accept a missing blocks line | fix 0170/E | test/requests.test.ts:217 still accepts a missing "blocks" group [0.7h] |
| 2026-11-25-7uiu | clean | braid clean leaves a subagent worker's item branch until the strand is named | fix 0170/B | clean skips a subagent worker's item branch until the strand is named (src/commands/clean.ts:778) [1h] |
| 2026-11-25-8rjy | skills | Two wording gaps in the 0060/C skills | route 0092 | merged-first bullet and researcher skill description: skill text |
| 2026-11-25-afbv | CLI and records | braid resume --limit: two small gaps after 0074/D | propose-small | resume --limit clear-only path and second half of its test [1h] |
| 2026-11-25-as5q | docs and comments | Stale docs: docs/board.md (around line 192) still says requests live in .braid/. Since... | fix 0170/F | docs/board.md:371 still says requests are under .braid/ of the main checkout; they are on braid-requests (D96) [0.1h] |
| 2026-11-25-b4ie | board | Need pushes still go out from every board on a repository | route 0094 | need pushes from every board on a repository: push delivery by code |
| 2026-11-25-ewz4 | skills | Top-level workers started before 0060 can re-read the new worker skill | closed-obsolete | top-level workers from before 0060 are long gone |
| 2026-11-25-fvs5 | CLI and records | Repo cache key is case-sensitive on Windows | propose-small | repo cache key case on Windows (src/braids/repo.ts:179); harmless, one extra git call [0.3h] |
| 2026-11-25-g9as | docs and comments | braid requests reads GitHub twice and its comment is stale | route 0098 | braid requests reads GitHub twice (src/commands/requests.ts:625); speed |
| 2026-11-25-ggsk | tests | Small test and comment follow-ups to the lock wait from 0078/J | fix 0170/E | lock regression tests: elapsed bound, mtimeNs note, stale comment (src/braids/gitbranch.ts) [0.7h] |
| 2026-11-25-jni7 | board | Run the board's git calls off the main thread | route 0097 | board git spawns off the main thread |
| 2026-11-25-khtk | CLI and records | Null resetsAt: three small gaps after 0074/A | propose-small | null resetsAt: demo and steerer keep-path, an untested print (partly covered by "no reset" text) [1h] |
| 2026-11-25-kzbl | tests | The multi-process stale-lock test fails under load | closed-fixed | 7ca517f7 (0078/J, PR #332): lock tests hold under load; same as 01yh |
| 2026-11-25-ny2x | clean | Tests missing for braid start --no-worktree and launch --child research | fix 0170/E | start --no-worktree is now tested (test/requests-awaited.test.ts:97); launch --child with research role still untested [0.5h] |
| 2026-11-25-pehc | CLI and records | Three small gaps from the 0060 final review | propose-small | (2) time box and decision still baked into the research task (src/commands/launch.ts:165); (1) obsolete, (3) done (src/board/t3.ts:571) [0.5h] |
| 2026-11-25-v4r2 | other | Pause text asks a subagent worker for a CI result it no longer has | route 0094 | pause text still asks a subagent worker for a CI result (src/board/steer.ts workerPause) |
| 2026-11-25-wwkn | board | Acting-board leases: three small gaps after 0074/B | propose-small | lease gaps: dead-pid test, notified.json lock, "port ?" line [1h] |
| 2026-11-26-03t9 | board | Questions after 0072: six gaps from the PM's live check, for P25 | route 0098 | handles in decisions, escalated marker, wait act words, replaced-by line, Done request hidden, --no-pause help: CLI and board agreeing |
| 2026-11-26-1b0r | clean | Review of 0060/E (#355), non-blocking: a card with a researcher and a reviewer running... | closed-fixed | src/board/t3.ts:571 records a research child as researcher; the card label half was declined (src/board/model.ts:592: it reads as a running agent) |
| 2026-11-26-1m84 | CLI and records | A story or final PR can still set the preset it is judged by in its own brief | propose | a story PR still supplies its own autonomy (src/commands/autonomy.ts); needs the approved preset recorded outside the PR (design) |
| 2026-11-26-5y6e | clean | PM re-check of #324 at 3caa2b88: braid clean's line for a research record says only... | fix 0170/B | clean's research-record line doesn't say why when there is no kept folder (src/commands/clean.ts:484) [0.5h] |
| 2026-11-26-7wrg | tests | T3 MCP client: test the refused redirect and the bare 5xx, and read the token once | closed-fixed | test/t3mcp.test.ts:234,248 test the refused redirect and bare 5xx; the second token() read (src/t3mcp/client.ts:48) is trivial |
| 2026-11-26-9ufl | clean | Adds to leftover 2026-11-26-wap4 (broader than 0081's report.md says), from the PM's... | closed-fixed | c2b1852c (0159/A): src/commands/clean.ts:415 keeps a recorded folder that T3 gives to another thread; same as wap4, kw5d |
| 2026-11-26-ao0y | install | scripts/Publish-Npm.ps1, the local publish path, has no guard | fix 0170/E | no Pester suite over scripts/Publish-Npm.ps1 [1h] |
| 2026-11-26-dt4j | skills | AGENTS.md still says the old PowerShell harnesses under test/fixtures stay until converted | route 0092 | AGENTS.md sentence about old harnesses: agent instructions change only on request |
| 2026-11-26-dxqo | tests | A request handle's 4-character suffix can be all digits (q-0731), and then braid... | closed-fixed | 4a77ff28: new codes always hold a letter (src/braids/requests.ts:68) |
| 2026-11-26-k3fv | clean | PM live check of #324 at d8e4d784, small leftovers: braid launch --help is rejected;... | fix 0170/C | launch --help rejected (reproduced); unknown --child accepted, "?." and demo comments: fix --help, leave the rest [0.5h]; same as iyeu |
| 2026-11-26-kncv | CLI and records | braid wait answers 3 on every short call when a cancelled run has no newer run yet | propose-small | short `braid wait` calls never give up on a cancelled run (src/commands/wait.ts:120) [1h] |
| 2026-11-26-kw5d | clean | PM re-check of #324 at 3caa2b88: 'braid review' run for a shared researcher (the wrong... | closed-fixed | c2b1852c (0159/A): braid review refuses another thread's checkout (test/reviews.test.ts:673) |
| 2026-11-26-lixr | skills | The reviewer skill could pass a strand id to braid autonomy | route 0092 | reviewer skill could call braid autonomy &lt;strand id> |
| 2026-11-26-qt6g | CLI and records | braid launch (and braid start) print only 'error: unexpected failure' (exit 5) when... | fix 0170/C | braid launch prints only "unexpected failure" for an unreadable brief (reproduced); same as w3no [1h] |
| 2026-11-26-s63d | board | Waits after 0072/H: a duplicated isWait, an untested silent wake, and no wake for a... | propose | isWait duplicated in web/src/App.tsx, silent-wake test, no wake for a wait closed by hand |
| 2026-11-26-tbdi | CLI and records | Refresh a live request-record lock so it is not taken over as stale | propose-small | a long record write can lose its lock: heartbeat in src/braids/gitbranch.ts [1h] |
| 2026-11-26-u562 | skills | Skill wording after 0072: the user-answer wake and code vs handle | route 0092 | skill wording: "answered by the user" wake, handle vs code |
| 2026-11-26-vm70 | CLI and records | Pause records: two small gaps after 0074/H | propose-small | no Resume now on a paused To Review card; resume --limit --all can list a just-Done braid [1h] |
| 2026-11-26-wap4 | clean | Review of 0081 (#357), residual: a review record made before 0081 that stored the... | closed-fixed | c2b1852c (0159/A): src/commands/clean.ts:415 keeps a recorded folder other threads use, also when T3 forgot the child; same as 9ufl |
| 2026-11-26-wkyq | CLI and records | Count the probe's time in the service start wait | propose-small | service start wait counts sleeps, not probes (src/commands/service.ts:268) [0.5h] |
| 2026-11-26-x4s2 | tests | Two small gaps after 0082/B: a loose test match and no push for a Done item's escalation | fix 0170/E | test pins the handle, not the q-code (test/requests-wait-answer.test.ts:74); the push for a Done item's escalation stays open [0.3h] |
| 2026-11-26-yknv | performance | Push a record write onto the known tip without fetching first | route 0098 | push record writes onto the known tip: speed |
| 2026-11-26-ynd1 | board | A braid held longer than a day never gets its answer wake | route 0094 | answer wake dropped after a day of hold (ANSWER_WAKE_MS, src/board/wake.ts:82): wakes by code |
| 2026-11-26-zqfe | tests | Board failure read: bound its thread show calls, and test the gaps the 0080/C review named | route 0097 | board failure reads are unbounded t3 calls (src/board/failure.ts) |
| 2026-11-27-cdec | skills | A resumed worker opened its PR but its report never reached the coordinator | route 0036 | a resumed pre-0060 worker's report never reached the coordinator: coordinator behaviour (cause mostly gone) |
| 2026-11-27-d0x4 | docs and comments | Small doc gaps after 0077/J | fix 0170/F | docs/board.md and docs/braids-format.md lack two lines on re-recording [0.3h] |
| 2026-11-27-d1zk | board | The board still asks T3 about every recorded thread on its first read and about... | route 0097 | board asks T3 about every recorded thread on first read |
| 2026-11-27-gxg6 | tests | Questions panel after 0082/E: an escalated look stays folded, and two test gaps | propose | escalated look stays folded (design choice in src/board/questions.ts) and two test gaps |
| 2026-11-27-hqaw | docs and comments | From the PM's live check of 0082 at f1b454d (2026-11-27): (1) braid answer &lt;handle> D... | fix 0170/C | (1) a lone letter with no matching option is recorded (src/braids/requests.ts:985) and (2) pm/&lt;slug> requests without --thread are never woken [1.5h]; (3) title-from-path, (4) gate time: left |
| 2026-11-27-k0pn | skills | The workflow reference still says only braid commands write braid-requests | route 0092 | workflow reference says only braid commands write braid-requests |
| 2026-11-27-nre6 | tests | The board's answer action: a wait check before the fetch, and a wake test without --to pm | propose-small | board answer checks isWait before the fetch (src/commands/requests.ts); test and doc gaps [1h] |
| 2026-11-28-0v4q | board | The "Waiting on &lt;strand>" line shows only on the board card | route 0098 | "Waiting on" shows on the card only, not the details panel or braid coordinate: CLI and board agreeing |
| 2026-11-28-8nsy | CLI and records | Remove braid import-backlog once chinese-trainer is off Backlog.md | propose | remove import-backlog once chinese-trainer is moved (needs the user; skill wording too) |
| 2026-11-28-cnhf | docs and comments | Shorten the current rows of docs/decisions.md | propose | shorten docs/decisions.md rows: needs the user's go |
| 2026-11-28-eobh | tests | Two tests fail on timing when the machine is loaded | closed-fixed | 20f1e85c (0157): test/inbox.test.ts age regex; test/requests.test.ts:360 lock-queue test shares one clock with its holders |
| 2026-11-28-fj25 | skills | A subagent waiting on background commands reads as not running to its coordinator | route 0036 | a subagent waiting on background work reads as not running on a hold |
| 2026-11-28-fvfr | clean | The Windows test "clean says a worktree is still in use" can fail under load | closed-fixed | 20f1e85c (0157): test/start-clean.test.ts holds the folder until the test ends |
| 2026-11-28-gvak | board | Board page live updates: small follow-ups after 0078/O | propose-small | board live-update follow-ups (backoff reset, phone check) [1h] |
| 2026-11-28-j9au | tests | The item-id half of the bare-digits request lookup is untested | fix 0170/E | no test for the item-id half of the bare-digit lookup [0.3h] |
| 2026-11-28-jbsh | skills | BRAID.md docs.internal could list docs/decisions-history.md | route 0092 | BRAID.md docs.internal could list decisions-history.md |
| 2026-11-28-l89v | install | Install-Skills.ps1: two small gaps after 0078/R | propose-small | Install-Skills can say "still running" wrongly; the state path is untested [1h] |
| 2026-11-28-q6wz | CLI and records | Two small gaps after 0078/H | propose-small | braid decisions may miss a strand's Decided lines; one table pipe in decisions-history [1h] |
| 2026-11-28-qywi | CLI and records | braid handover's no-thread warning drops --to pm on main | closed-fixed | src/commands/requests.ts:285 keeps --to pm in the handover warning (toFlag) |
| 2026-11-28-tarv | board | Two boards can send the same answer wake twice | route 0094 | two boards can send the same answer wake: delivery by code |
| 2026-11-29-b28n | install | Install needs do not name gh | fix 0170/F | docs don't list gh as a need (docs/getting-started.md, README.md) [0.3h] |
| 2026-11-29-der5 | tests | test/reviews.test.ts can fail on Windows with EPERM renaming reviews.json | closed-fixed | 20f1e85c (0157): src/braids/reviews.ts:57 renames with renameRetry |
| 2026-11-29-jffc | board | Two lanes where an accepted PR can sit wrong after 0086/D | propose | accepted PR can be hidden when its coordinator dies (src/board/model.ts); not reproduced |
| 2026-11-29-khxu | tests | Two tests fail now and then in npm run verify on Windows under load | closed-fixed | 20f1e85c (0157): renameRetry and load-independent lock tests |
| 2026-11-29-m56c | board | The board's action log can quote a closed request's answer | propose-small | a refused board action logs the request's answer text (src/commands/board.ts) [0.5h] |
| 2026-11-29-tzh5 | board | Limits chips: the shown percent is untested, and the old-form note rounds | propose-small | limits chip percent untested; old-form note rounds [0.7h] |
| 2026-11-29-ydpj | board | Held lane: four small gaps left after 0086/D | propose | four Held-lane gaps after 0086/D |
| 2026-11-29-ykjg | CLI and records | braid log keeps only the first paragraph of a multi-line entry | closed-fixed | reproduced on main: `braid log --file -` keeps every paragraph (src/commands/logs.ts:16) |
| 2026-11-30-2sdt | install | Pages workflow suite: three gaps after 0089/D | propose-small | Pages workflow suite gaps (checkout path, comment dependence) [1h] |
| 2026-11-30-9a2r | install | Website comparison: Conductor row needs a look before publishing | propose | recheck the website's Conductor lines before the site goes public (user's call) |
| 2026-11-30-b3yt | skills | A user's converge-loop verdict is logged as Decided:, which stop-cases.md keeps for... | route 0092 | verdicts logged as Decided: clash with stop-cases; skill wording |
| 2026-11-30-hb6t | CLI and records | braid log names every delegated task's log file log-&lt;date>-command3.md | fix 0170/C | delegated-task log files are all named command3 (reproduced; src/braids/logs.ts:15) [0.5h] |
| 2026-11-30-heas | install | The braid website overflows by 6 px at 320 px wide | propose-small | braid website overflows 6 px at 320 px (site/index.html) [0.5h] |
| 2026-11-30-toyv | CLI and records | braid recap leaves Done: as "&lt;edit: ...>" for reports written from the brief template | propose-small | recap's Done line stays a placeholder for template reports (src/commands/recap.ts and the brief template) [1h] |
| 2026-11-30-wemj | CLI and records | 0080/E: build Hold and Resume interrupts on the delivery seam from 0086/E | propose | 0080/E should replace the deliver seam: a note for braid 0080, not one of the six routing owners |
| 2026-11-30-wtxa | CLI and records | Hold and Go: five gaps left after 0086/E | propose | Hold and Go edge cases after 0086/E (hold state read; design work) |
| 2026-11-30-xk1m | CLI and records | Hold all with plan-held braids: five gaps left after 0086/F | propose | Hold all with plan holds, five gaps (design work) |
| 2026-12-01-tl8o | docs and comments | Error hint for the proof-line check doesn't give the two-space indent or the... | propose-small | proof-line error hint and evidence-from comment handling [1h] |
| 2026-12-03-18ji | skills | The braid skill's plan-only sentence (Plan step 6) names braids/ only, while the CI... | route 0092 | plan-only sentence names braids/ only |
| 2026-12-03-1gpf | performance | braid next and braid status take ~30 s on main for a branch-only braid | route 0098 | braid next/status about 30 s for a branch-only braid: speed |
| 2026-12-03-300z | other | done-fixtures template cache key has a NUL byte, so git treats the file as binary | closed-fixed | 20f1e85c (0157): done-fixtures kept as text |
| 2026-12-03-47bh | tests | scripts/Test-PlanDocs.ps1 has no Pester suite (its sibling Test-DocsGate.ps1 has one);... | fix 0170/E | no Pester suite for scripts/Test-PlanDocs.ps1 [1h] |
| 2026-12-03-6qg2 | tests | braid wait &lt;number> (on a braid branch with an open PR) reported "green at &lt;sha>"... | propose | `braid ci` on a braid branch can answer from the second parent (src/commands/wait.ts:125, D71); braid pr wait --head is the safe form; same as khda |
| 2026-12-03-7lav | tests | The picker Pester suite has never been run against a broken picker | propose-small | picker Pester suite never run against a broken picker (a one-off mutation run) [0.5h] |
| 2026-12-03-822w | tests | Test-Node.ps1 leak check: narrow name filter and noisy report on import failures | fix 0170/E | scripts/Test-Node.ps1:45 counts only braid-* temp items, and also prints the leak report when a test file fails at import [0.5h] |
| 2026-12-03-93ar | board | 0087/C report.md overstates two details: done-fixtures pushes and the file count | closed-obsolete | overstatements in a finished strand's report; the record stays as written |
| 2026-12-03-9zvj | tests | Test-Node.ps1 takes an option value that is an existing path for a test path | propose-small | Test-Node.ps1 can take an option value for a test path (scripts/Test-Node.ps1:32) [0.5h] |
| 2026-12-03-cmec | tests | git-pin tests are weaker than the pin they guard | fix 0170/E | git-pin tracked-folder test only checks the folder exists (test/git-pin.test.ts:27); same as f8aj [0.5h] |
| 2026-12-03-d6ak | metrics and trace | braid usage --source t3 (#448, braid usage reads T3 for all providers): the provider... | propose-small | braid usage provider column "unknown" for T3 rows (src/usage/t3db.ts); metrics, no owner [1h] |
| 2026-12-03-f8aj | clean | test/git-pin.test.ts "a temp folder ... is tracked for removal" asserts only that the... | fix 0170/E | same test as cmec [0.5h, counted there] |
| 2026-12-03-fzoz | tests | braid pr wait: zero startedAt on finished runs, grace test, live rollup shapes | propose-small | braid pr wait: zero startedAt, grace test, live rollup shapes [1h] |
| 2026-12-03-gspj | tests | A change under test/pester/ runs every node test in the quick gate | propose-small | a test/pester change runs every node test (scripts/Verify.ps1 picker) [1h] |
| 2026-12-03-jc5g | tests | Quick gate stays slow for hub modules and spawn-only tests | closed-obsolete | the user chose to keep the picker as is (bumpy-mango-39z3) |
| 2026-12-03-khda | docs and comments | Second case for leftover 2026-12-03-6qg2: just after a push, braid wait answered... | propose | same as 6qg2: a just-pushed head can answer from older commits |
| 2026-12-03-m34y | tests | The plan-only docs check (scripts/Test-PlanDocs.ps1) checks links only in changed... | propose-small | plan-only docs check misses a deleted link target (scripts/Test-PlanDocs.ps1); unverified [0.7h] |
| 2026-12-03-oug6 | performance | braid new gave two parallel fast lanes the same number (0116) on 2026-12-03: both... | propose | braid new can give two lanes the same number; needs a reservation step |
| 2026-12-03-tl0c | tests | braid gate's new section-form tests were never shown to fail on the old code. What:... | propose-small | gate section tests never seen red (a one-off revert run) [0.5h] |
| 2026-12-03-yntw | tests | Fast lane (0104/B): cap tests hit real gh, silent unread-GitHub cap, live T3 model check | propose-small | fast-lane cap tests hit real gh, silent cap, live model check [1h] |
| 2026-12-03-yv5n | tests | test/support/done-fixtures.ts holds a literal NUL character in a template Map key... | closed-fixed | 20f1e85c (0157): done-fixtures kept as text, no raw NUL |
| 2026-12-04-319k | board | Size valve may re-ask a fresh session that starts over handoff-context | propose | size valve may re-ask a session that starts big (needs a stored first-turn size) |
| 2026-12-04-b4fs | CLI and records | braid times: PR opened before launch shows "opened +-" | propose-small | braid times prints "opened +-" when the PR predates the launch (src/commands/times.ts) [0.3h] |
| 2026-12-04-hdpx | CLI and records | A braid helper that runs a measurement matrix | propose | a helper to run a measurement matrix (new tool) |
| 2026-12-04-iyeu | skills | PM live check of #487 at 947c50f6: a strand of an experiment-labelled braid does not... | fix 0170/C | braid launch --help rejected (reproduced); experiment label not inherited by strands: skill line or inherit [with k3fv] |
| 2026-12-04-m3xa | CLI and records | braid launch --role fix names the fast-lane reference by its repository path | propose-small | fix-role task names a repo path for the fast-lane reference (src/commands/launch.ts:41) [0.3h] |
| 2026-12-04-oowx | CLI and records | Experimenter line also reaches a sprinter launch | propose-small | a sprinter launch also gets the experimenter line (src/commands/launch.ts:170) [0.3h] |
| 2026-12-04-p1z6 | CLI and records | braid times shows a handover span with no launch record | propose-small | braid times handover span with no launch record; same area as b4fs [0.5h] |
| 2026-12-04-q2sm | CLI and records | Usage index may attribute a child's turns to its parent thread | propose-small | usage index may credit a child's turns to the parent; unverified [1h] |
| 2026-12-04-rkre | metrics and trace | Trace collector misses a transcript rewritten to the same size | propose-small | trace collector misses a same-size rewrite [0.7h] |
| 2026-12-04-t0dh | CLI and records | An older braid fails hard on a newer BRAID.md limits key | propose-small | older CLI fails hard on a newer BRAID.md limits key (src/braids/limits.ts:146) [0.7h] |
| 2026-12-04-va3r | board | Size valve: does the signed-out thread list carry itemCount? | propose-small | signed-out thread list itemCount unchecked (docs/board.md "Long threads") [0.5h] |
| 2026-12-04-x7st | CLI and records | Add braid usage --thread &lt;id> to read one thread's context | propose | adds a new CLI option (braid usage --thread), and the hand-off reference would have to use it: a new feature |
| 2026-12-05-c562 | clean | braid clean could sweep finished plan-* and pm-* worktrees | route 0099 | sweep finished plan-*/pm-* worktrees: cleanup |
| 2026-12-05-tk5q | metrics and trace | Unique key on trace limits snapshots | propose | no unique key on limits snapshots (needs a migration) |
| 2026-12-05-yohh | metrics and trace | Tests for the board hooks that write trace events | propose-small | board trace-event hooks have no row tests; same as c5wd [1h] |
| 2026-12-05-yt2c | metrics and trace | Price GPT and Grok models in the trace price table | propose-small | price GPT and Grok models in the trace price table (src/trace/db.ts:85 has Claude only) [1h] |
| 2026-12-06-0kn5 | metrics and trace | Metrics page: no phone-width proof for light Overview and Thread trace | propose-small | metrics page narrow-width proof missing [0.5h] |
| 2026-12-06-4ztj | metrics and trace | Metrics page: overlapping trace markers and two cold-share denominators | propose-small | metrics markers overlap (web/src/MetricsTrace.tsx:89) and two cold denominators [1h] |
| 2026-12-06-5phl | board | The board's feed refresh stalls the event loop for every answer | route 0097 | board feed refresh stalls the event loop |
| 2026-12-06-6fgv | metrics and trace | Communication metrics: pairs() matching of messages to threads with a null strand is... | propose-small | communication-metrics matching unverified [1h] |
| 2026-12-06-77go | metrics and trace | Board demo mode reads the trace database: braid board --demo says nothing is read, but... | propose-small | demo board's Metrics page reads the real trace database [1h] |
| 2026-12-06-8clq | CLI and records | braid edit no-op changes its message and skips the rewrite with tracing off too | propose | no-op edit message applies with tracing off too (src/commands/edit.ts:363): a user rule to confirm |
| 2026-12-06-afyb | metrics and trace | Control API reads GitHub with tracing off | propose-small | Control API reads GitHub with tracing off (src/board/metrics.ts:152) [0.3h] |
| 2026-12-06-c5wd | metrics and trace | Board event kinds untested: valve-ask, board pause and fresh-session events go through... | propose-small | board event kinds untested; same as yohh [counted with its twin] |
| 2026-12-06-dfpt | skills | Presets still say a Completion box change is scope | route 0092 | shipped presets still call a Completion box change scope (src/braids/presets.ts): rules in code |
| 2026-12-06-dj9e | metrics and trace | Metrics page: Refresh doesn't re-read item facts | propose-small | metrics Refresh doesn't re-read item facts [0.5h] |
| 2026-12-06-drbj | docs and comments | Stale threshold wording left after 0086 (limits as the share left). What: code... | fix 0170/F | threshold wording, braid limits help line, getting-started Held lane [0.5h] |
| 2026-12-06-heoj | metrics and trace | Baselines file: a corrupt baselines.json is silently replaced | propose-small | corrupt baselines.json silently replaced (src/trace/baselines.ts) [0.7h] |
| 2026-12-06-lt3n | tests | Test: notice-gate `queued` is not a failed delivery | propose-small | no test that a queued notice isn't a failed delivery [0.7h] |
| 2026-12-06-qgtk | CLI and records | PM thread map takes every UUID on a change-log line | propose-small | PM thread map takes every UUID on a change-log line [0.7h] |
| 2026-12-06-uavk | tests | 0086/M's test doesn't pin the programme card's Go before a plan-only hold is released.... | propose-small | a test gap on the programme card's Go before a plan hold is released [0.5h] |
| 2026-12-06-upuo | metrics and trace | Control view: unpinned verdict branch, missing note and route test | propose-small | Control view: unpinned branch, note and route test [1h] |
| 2026-12-07-22hu | CLI and records | braid facts misreads an expected size written with a thousands comma | propose-small | braid facts reads "1,200" as 200 (src/commands/facts.ts) [0.3h] |
| 2026-12-07-54tn | board | README screenshots predate the Queued lane | propose-small | regenerate README board screenshots (Queued lane) [0.7h] |
| 2026-12-07-ctkm | metrics and trace | Metrics reads off the board's event loop, and the warm timer's cost measured | propose | metrics reads off the board's event loop; measure the timer |
| 2026-12-07-lqat | metrics and trace | Metrics chart days and braid stats --by day disagree on days without calls | propose | metrics chart vs stats --by day disagree on empty days: needs a decision |
| 2026-12-07-o603 | skills | Antigravity global skills folder not yet proven | propose-small | which global skills folder Antigravity reads: live check [0.5h] |
| 2026-12-07-svn7 | board | An older plan's own hold: line still lists a merged sprinter as held outside the... | propose-small | plan readers other than the board's don't mark merged sprinters Done [1h] |
| 2026-12-09-4x01 | clean | Cleanup request path scrub edges: scrub in src/braids/cleanup-request.ts (0085/C)... | fix 0170/B | cleanup path scrub: prefix boundary and quoted paths with spaces (src/braids/cleanup-request.ts) [1h] |
| 2026-12-09-py2b | clean | Cleanup request notes from the PM's live check of 0085 (PR #535): (1) docs/cli.md says... | propose-small | docs/cli.md:159 now says what counts as the same list; an old-build request on a running braid stays until replaced [1h] |
| 2026-12-09-q0iv | other | One shared maxBuffer constant for git readers | closed-fixed | src/commands/clean.ts:120 and src/braids/numbers.ts:24 use the shared GIT_MAX_BUFFER |
| 2026-12-09-qaam | clean | Unpushed submodule tags lost on clean: braid clean's safe removal... | closed-fixed | src/braids/remove-worktree.ts:127: submodule local tags are checked (0159/B) |
| 2026-12-09-u4a8 | clean | Cleanup request edge cases after 0085/E: (1) when ask() in src/commands/clean.ts... | fix 0170/B | cleanup request not refreshed on the early return; quoted submodule paths [1h] |
| 2026-12-09-zdvr | tests | Test failureReason through a real forced failure | propose-small | failureReason not tested through a real forced failure [0.5h] |
| 2026-12-10-c44q | clean | braid list, braid status and the board still stop on an unreadable braid or strand... | propose | list, status and board could load unreadable items leniently; same as c3qh |
| 2026-12-10-cfru | tests | The 0148 worker's quick gate (npm run verify, suggested 115 of 130 test files) stalled... | propose-small | the local gate can hang silently: per-file timeout or progress [1h] |
| 2026-12-10-dyyf | CLI and records | loadBraid repeats the strand loadItem call in a strict and a lenient branch... | propose-small | loadBraid repeats the strand load (src/braids/store.ts) [0.3h] |
| 2026-12-10-hnu4 | clean | braid clean &lt;id> prints no skip line: with an explicit number or id, cleanCommand... | fix 0170/B | braid clean &lt;id> prints no skip line for an unreadable folder [0.5h] |
| 2026-12-10-l1pi | CLI and records | Acknowledge records "answer sent to the asking thread" though nothing is sent | propose-small | an acknowledged FYI records "answer sent" (src/braids/requests.ts:535) [0.5h] |
| 2026-12-11-36v3 | tests | Process-budget test: no count of braid status with t3 reachable | propose-small | no process budget test with t3 reachable [1h] |
| 2026-12-11-3bs1 | board | Unreadable own braid: board notify paths and non-worker launch roles untested | propose-small | unreadable braid: notify paths and other launch roles untested [1h] |
| 2026-12-11-akzu | board | Done-card tie-break compares ids as plain strings | propose-small | done-card tie-break compares ids as plain strings (src/board/model.ts:1403) [0.3h] |
| 2026-12-11-b0ck | board | FYI push bodies keep the old wording though their titles now say FYI: the PM's own FYI... | propose-small | FYI push bodies keep the old wording (src/notify/message.ts:145) [0.5h] |
| 2026-12-11-c3qh | CLI and records | braid list and status could show unreadable stand-ins too | propose | list and status could show unreadable stand-ins; same as c44q |
| 2026-12-11-cn7a | CLI and records | 0150 gap: a braid its record marks Done sits in Done, so its unreadable strands don't... | propose-small | unreadable strands of a Done braid don't reach Needs You [1h] |
| 2026-12-11-fy0w | docs and comments | docs/braids-format.md still says '&lt;letter>-&lt;slug>: a capital letter, then a slug' next... | fix 0170/F | docs/braids-format.md:26 still says "a capital letter" [0.2h] |
| 2026-12-11-im93 | CLI and records | braid list --open shows an unreadable item as To Do | propose-small | list --open shows an unreadable item with an invented status (reproduced: Planned) [0.7h] |
| 2026-12-11-ol1a | board | Board unreadable stand-ins: two untested guards | propose-small | two untested guards on unreadable stand-ins [0.7h] |
| 2026-12-11-pvku | CLI and records | 0153 live check: braid next &lt;n> returns a strand whose brief can't be read (start then... | propose-small | braid next returns a strand whose brief can't be read (reproduced) [0.7h] |
| 2026-12-11-rdkt | CLI and records | Autonomy reader: a path in a subdirectory of autonomy/ reads one at a time | propose-small | autonomy reader reads a preset subfolder one at a time; unreachable [0.3h] |
| 2026-12-11-s4j3 | tests | Tests for the batched tree reader's fallback paths | propose | fallback paths of the batched tree reader are untested; over an hour: each needs a test hook or a fake git, the function being internal |
| 2026-12-11-vui4 | clean | 0154 live check: clean's dry run says 'would remove' a t3-create-locked folder that... | fix 0170/B | clean's dry run previews removal of a t3-create-locked folder --yes keeps [1h] |
| 2026-12-11-vwss | clean | braid clean: cleanup-request race and unlock-path test gaps | fix 0170/B | cleanup request lost if it closes mid-run; unlock paths tested only on the item path [1h] |
| 2026-12-11-w3no | CLI and records | 0153 live check: braid launch on an unreadable strand exits 5 with only 'unexpected... | fix 0170/C | same as qt6g: unreadable strand gives "unexpected failure" (reproduced) [counted with qt6g] |
| 2026-12-11-xs6w | tests | Startup-modules test hook: first /dist/ match shortens module names | propose-small | the gap holds but is narrow: the module hook cuts at the first /dist/ in a path [0.3h] |
| 2026-12-11-ygn4 | board | Board: at 1280 px with three lanes open a strand's need box spills about 45 px past... | propose-small | strand need box spills at 1280 px; unconfirmed on main [0.7h] |
| 2026-12-11-ynti | tests | withoutT3 drops whole PATH folders, not only t3 | propose-small | withoutT3 drops whole PATH folders (scripts/measure-braid.mjs:110) [0.5h] |
| 2026-12-12-1atj | CLI and records | accept --merge --preset with the free preset refuses every strand merge when BRAID.md... | propose | preset merge refuses with ci: [] (by design, D-autonomy); needs a user decision; same as kdaw |
| 2026-12-12-1o4t | skills | Addendum to idea 2026-12-12-zp4z (the user, 2026-12-12): with many braids in parallel,... | route 0036 | PM waits block its thread: coordinator and PM behaviour (idea addendum) |
| 2026-12-12-1pd1 | CLI and records | everix (2026-12-12): every braid command warns that 0077's 9 strands can't be read... | propose-small | warning and braid check disagree about where bad briefs are [1h] |
| 2026-12-12-4gyb | tests | Done-date fallback: cost when a brief is added in a commit that also deletes or renames | propose-small | Done-date fallback cost not covered by a budget test [0.7h] |
| 2026-12-12-4utp | clean | Exact source for clean's 125 s in D0152.4 and docs/development.md | fix 0170/F | docs/decisions.md D0152.4 and development.md: say build A's three runs [0.2h] |
| 2026-12-12-6a0a | board | braid hold's sends still use the old steerer deliver path: an archived worker thread... | route 0094 | braid hold sends don't use resume's delivery path: holds by code |
| 2026-12-12-75r8 | CLI and records | GitHub read cache still creates .braid in a project without one | propose-small | GitHub read cache creates .braid in a project without one (src/board/ghcache.ts) [0.3h] |
| 2026-12-12-7bfl | CLI and records | A go that reaches no worker still exits 0 when only the coordinator got the fallback note | route 0094 | go that reaches no worker exits 0: holds by code |
| 2026-12-12-8pdb | board | everix (2026-12-12 ~15:55Z): braid resume 0026 couldn't send the go text to the 0026/A... | route 0094 | resume's failed send not surfaced; partly fixed by 0156, the rest is holds by code |
| 2026-12-12-a8xp | CLI and records | Git config reader: section header with a trailing comment | propose-small | git config reader ignores a section header with a comment; unverified [0.3h] |
| 2026-12-12-bcrj | clean | braid clean on a shallow clone or without a GitHub remote: two slow spots | route 0098 | clean on shallow clones and without a GitHub remote: speed |
| 2026-12-12-cgrq | CLI and records | braid resume after 0156: 'sent the go text to N threads' counts the coordinator twice... | route 0094 | resume counts the coordinator twice; exit 1 after the hold is cleared |
| 2026-12-12-ehbk | board | braid accept --merge refuses while GitHub reports mergeable UNKNOWN (computed lazily... | closed-fixed | 5151d69d: accept retries mergeable UNKNOWN (src/commands/done.ts:85) |
| 2026-12-12-g1ha | tests | GitHub cache: pin the gh call counts and tighten its guards | propose | GitHub cache: pinned call counts and guards need a fake gh shim |
| 2026-12-12-gc4m | CLI and records | braid log without --thread writes a new log-&lt;date>-user.md instead of the caller's own... | fix 0170/C | braid log without --thread writes log-&lt;date>-user.md (src/braids/logs.ts:13) [0.5h] |
| 2026-12-12-ivmg | clean | braid clean after 0155: the read before the worktree checks prints nothing (about 33 s... | route 0098 | clean prints "still reading" now (src/commands/clean.ts:601); accept --merge still silent during its wait: speed and progress |
| 2026-12-12-ncxm | board | accept --merge has no way to record a red check the PM or user accepted as an... | propose | accept can't record an accepted red check: needs a user decision |
| 2026-12-12-nyqd | install | Install-Skills.ps1 failed when another braid process ran at the same time (a... | propose-small | Install-Skills fails while another braid process runs (retry or wait); same as w82o [0.7h] |
| 2026-12-12-o342 | clean | scrub rewrites slash commands and routes in board question text | closed-fixed | f57766d5 (0159/C): only private roots count as POSIX paths, so /clear and /api/... stay (src/braids/cleanup-request.ts:31) |
| 2026-12-12-pbtf | board | Board banner 'everix4: not ready for braid · 1 problem' reads as if nothing works,... | route 0098 | "not ready" banner should word by severity (web/src/App.tsx:2098) |
| 2026-12-12-pygq | board | Resume's unreached-thread FYI: address the PM that ran it, and show "told instead" on... | route 0094 | resume's unreached FYI goes to the user, not the PM |
| 2026-12-12-tpwa | performance | braid accept loads every braid before it decides | route 0098 | accept loads every braid: speed |
| 2026-12-12-ugbb | CLI and records | Ancestry cache keeps "no" for a commit absent from the --merged listing | propose-small | ancestry cache can keep a wrong "no" (src/braids/branches.ts:338) [0.7h] |
| 2026-12-12-ushq | clean | braid clean: parallel worktree checks and an item-only read for clean &lt;id> | route 0098 | parallel clean checks and an item-only read for clean &lt;id>; 0159 did part, the rest is speed |
| 2026-12-12-vpjy | CLI and records | Agent-typed requests on braid-requests that look like local paths | propose | public requests that look like local paths: the user's call |
| 2026-12-12-wogw | board | The board judged everix4 'not ready' from a stale local main checkout (427 commits... | route 0098 | board judges a stale local main; readiness should name the checkout being behind |
| 2026-12-12-wuts | performance | Done dates at a shallow clone cut-off are recomputed on every run | route 0098 | shallow-clone Done dates recomputed: speed |
| 2026-12-12-xv4b | clean | clean's compare-and-delete: checked-out guard and test gaps | fix 0170/B | clean's compare-and-delete should check a checked-out branch (src/commands/clean.ts) [0.5h] |
| 2026-12-12-y65t | CLI and records | Every braid command prints Node's 'ExperimentalWarning: SQLite is an experimental... | closed-fixed | 5151d69d: src/cli.ts:11 drops the SQLite ExperimentalWarning |
| 2026-12-13-6y2d | clean | braid clean's dry run is still slow in a big project: the first-pass ref reads and the... | route 0098 | clean dry run still slow in a big project: speed |
| 2026-12-13-cy2d | clean | Workers on a linked T3 environment can't be recorded (reported by another project's... | propose | recording a worker on a linked T3 environment: a new feature |
| 2026-12-13-i666 | clean | Path scrub after 0158 over-scrubs: API routes (/api/board) and slash commands, plus... | route 0098 | path scrub drops trailing words after an unquoted path; routes and slash commands fixed by f57766d5 |
| 2026-12-13-mpu0 | tests | test/board-async.test.ts '/api/session answers within a second while a read's git... | fix 0170/E | test/board-async.test.ts:97 still asserts under 1 s under load [0.7h] |
| 2026-12-13-pzou | CLI and records | Other state writes keep the Windows rename race fixed for reviews.json | propose-small | about 15 other state renames lack renameRetry (src/braids/pauses.ts:383, longruns.ts) [1h] |
| 2026-12-13-rh1b | clean | T3 snapshot checkouts may hold archived threads' folders, so clean keeps them forever | route 0099 | clean may keep archived threads' folders; unverified |
| 2026-12-13-uja7 | clean | braid clean's worker pool for dry-run worktree checks (0159/E) lacks tests for three... | fix 0170/E | clean's check pool error, dead-worker and re-ask paths are untested [1h] |
| 2026-12-13-v0sg | clean | braid clean's dry run says "would drop the record: T3 doesn't know the thread" when T3... | fix 0170/B | clean's dry run says T3 doesn't know a thread it only failed to ask [0.5h] |
| 2026-12-13-w7fx | clean | clean's keep-by-other-record rule: one-run delays and records that never drop | propose-small | two records holding one folder never drop; safe side [1h] |
| 2026-12-13-whvd | clean | Split the clean-submodules story into separate tests and drop its one-hour timeout | propose-small | split the clean-submodules test and drop its one-hour timeout [1h] |
| 2026-12-13-wxjr | clean | braid clean's two-pass dry run (0159/E) spends about 12-20 s in pass 2 on per-worktree... | route 0098 | clean's second pass costs 12-20 s: speed |
| 2026-12-13-zq6u | tests | T3 snapshot checkouts: pin the list with a test; subagents and other projects' threads... | propose-small | T3 checkout list: a test and whether live subagents hold folders [1h] |
| 2026-12-14-53p7 | clean | braid clean &lt;id> takes about 25 s in a big project; the target was 10-15 s | route 0098 | braid clean &lt;id> 25 s in a big project: speed |
| 2026-12-14-7xj3 | CLI and records | 0160 report: two small inaccuracies in the record | closed-obsolete | two inaccuracies in a finished report; nothing to change in code |
| 2026-12-14-cm9d | clean | On Windows a delegated worktree child's folder can still be held after its result is... | route 0099 | a worktree child's folder can stay held after its result; braid's retry stays |
| 2026-12-14-u51n | skills | T3 loses a Claude child's final report when its background subagents finish close together | route 0036 | T3 loses a child's report when background subagents finish together: a T3 bug, coordinators should re-check |
| 2026-12-15-0lc5 | skills | Pass --item to braid facts and braid pr wait in the skills and docs | route 0092 | pass --item to facts and pr wait: skill text |
| 2026-12-15-0v6n | board | Questions panel: "asked by" filter reads the PM from free text | propose-small | Questions "asked by" filter reads the PM from free text [1h] |
| 2026-12-15-10mr | board | Record-branch warning with no remote: "can't reach origin (no remote origin)" still... | fix 0170/C | record-branch warning with no origin suggests pushing to origin [0.3h] |
| 2026-12-15-1uno | docs and comments | Questions panel docs: a chip click and a shared link, said exactly | fix 0170/F | docs/board.md:461: say a chip click replaces filters and what a shared link opens [0.5h] |
| 2026-12-15-3go3 | CLI and records | braid accept records the PR link in its accepted event's review by default | fix 0170/C | braid accept records "reviewed by the coordinator" instead of the PR URL (src/commands/done.ts:452) [0.5h] |
| 2026-12-15-4ivq | CLI and records | 0167 accepted-PR lookup: closed-unmerged PRs re-read on every refresh; newer closed PR... | propose-small | closed-unmerged accepted PRs are re-read every refresh (src/board/accepted-prs.ts) [0.7h] |
| 2026-12-15-56x9 | tests | test/braids.test.ts "usage errors exit 1" fails locally on main too (view 0009: actual... | fix 0170/E | test/braids.test.ts "usage errors exit 1" reads the enclosing checkout's branches [0.5h] |
| 2026-12-15-5cyq | CLI and records | braid drop's guard when GitHub or T3 can't be read | propose-small | braid drop's guard when GitHub or T3 can't be read is untested [1h] |
| 2026-12-15-a3no | clean | 0159 live check (PR #570) gaps: the safety fixtures drove cleanCommand in-process with... | closed-obsolete | limits of a past live check; nothing to change |
| 2026-12-15-arqm | clean | braid clean &lt;id>: a worker's research child keeps the worker's worktree until a second run | propose-small | a research child keeps the worker's worktree until a second run (same as w7fx) [counted with its twin] |
| 2026-12-15-berb | clean | braid clean can remove a worktree a thread still has checked out | route 0099 | clean can remove a worktree a thread still has checked out: cleanup vs T3; needs a decision for idle threads; same as qb7u |
| 2026-12-15-bzvy | CLI and records | braid launch/facts/pr wait with a PR URL skip the item check even when the URL is in... | propose-small | a PR URL of this repository skips the item check (src/commands/pr-ref.ts) [0.5h] |
| 2026-12-15-c7vj | CLI and records | braid log: a lone - together with --text logs a literal - | fix 0170/C | braid log --text x - logs a literal "-" (src/commands/logs.ts:14) [0.3h] |
| 2026-12-15-d1u8 | board | Questions panel: the next request can open inside a collapsed group | propose-small | the next request can open inside a collapsed group (web/src/Questions.tsx:340) [0.5h] |
| 2026-12-15-fqgp | board | braid log --commit: push target beyond origin and detached HEAD | propose-small | log --commit pushes only to origin HEAD [0.5h] |
| 2026-12-15-ghpz | tests | Stale header comment in test/log-stdin-commit.test.ts | fix 0170/F | stale header comment in test/log-stdin-commit.test.ts:10 [0.1h] |
| 2026-12-15-i5xx | CLI and records | braid log appends to the alphabetically first log file of the thread... | fix 0170/C | braid log appends to the alphabetically first log file of the thread (src/braids/logs.ts:36) [0.5h] |
| 2026-12-15-igyz | skills | Coordinator skill: log with braid log --commit on the braid branch | route 0092 | coordinator skill should use braid log --commit |
| 2026-12-15-irv3 | clean | braid clean &lt;id> and the whole-project run can disagree on a folder another braid's... | fix 0170/B | clean &lt;id> and the whole run can disagree on another braid's child folder; check and test [1h] |
| 2026-12-15-ivi8 | install | Install check could use braid ci once every installed CLI has it | propose-small | install check should use braid ci once every CLI has it [0.3h] |
| 2026-12-15-j6kk | skills | braid-pm skill: "put the braid back first" should read "after taking it" | route 0092 | braid-pm wording "put the braid back first" |
| 2026-12-15-lim4 | board | Show a second repository's PR on the board | propose | show a second repository's PR on the board (new feature) |
| 2026-12-15-npyn | clean | docs/roadmap.md: the clean keep-line can be read too broadly | fix 0170/F | docs/roadmap.md clean keep-line can be read too broadly [0.2h] |
| 2026-12-15-p67w | tests | 0162/B claims left unproved: async plan read, the no-change test's red run, a real PM pull | propose-small | three unproved claims of 0162/B [1h] |
| 2026-12-15-parj | skills | Skill lines can record the PM's answers with braid answer --from pm | route 0092 | skill lines could use braid answer --from pm |
| 2026-12-15-qb7u | other | Add to leftover 2026-12-15-berb: also when T3 lists threads but can't show a running child | route 0099 | same as berb |
| 2026-12-15-rr3m | board | 0161 live check (PR #571) gaps: an answer recorded as the PM's because --from was left... | propose-small | 0161 live-check gaps (reason-less PM answer, status hides who answered) [1h] |
| 2026-12-15-tw5c | clean | The scrub still publishes some name shapes in public request text | closed-obsolete | the user accepted these name shapes (request polite-kitten-38eg) |
| 2026-12-15-vf91 | CLI and records | Wrong error wording from 0165: braid facts 570 --item 9999 prints "no braid 9999... | fix 0170/C | facts/launch --item error names "braid pr" (src/commands/pr-ref.ts:35) [0.3h] |
| 2026-12-15-w82o | install | Install-Skills.ps1 after merging 0161 (2026-12-15): first run printed 'the installed... | propose-small | Install-Skills first run failed with no cause; same as nyqd [counted with its twin] |
| 2026-12-15-y164 | board | A new hold over a damaged hold file makes the board resend once | propose-small | a new hold over a damaged hold file resends once [0.5h] |
| 2026-12-15-zlyc | board | Board: two project filters can give an empty Questions panel with no word why | propose-small | two project filters can give an empty Questions panel [0.5h] |
| 2026-12-16-05ik | board | The board's Working lane (All projects) shows the same braid twice when two registered... | route 0098 | duplicate cards for two clones of one repository: board and CLI agreeing |
| 2026-12-16-1gdq | clean | Addendum to 2026-12-16-eybz and 2026-12-16-7a8v: in another project the board nudged a... | propose | a braid Done on main reads Working from a stale local branch and gets nudged; lane-state source (same as eybz, o0s0, r2v7) |
| 2026-12-16-270u | CLI and records | hold/release help: say "with a row in a running programme's plan" | fix 0170/C | hold/release help says "a running programme" (src/cli.ts) [0.2h] |
| 2026-12-16-4jje | tests | A braid launch hint suggested --force, and braid launch then rejected --force as an... | fix 0170/C | braid launch hint suggests --force, which launch rejects (src/commands/start.ts:132) [0.5h] |
| 2026-12-16-4nfa | docs and comments | Stale comment on the demo board's to-PM strand request | fix 0170/F | stale demo comment about the to-PM strand request (src/board/demo.ts:326) [0.2h] |
| 2026-12-16-4p10 | CLI and records | braid release on a Done braid sends the go text to its coordinator threads (another... | route 0094 | release on a Done braid sends the go text |
| 2026-12-16-4p9m | CLI and records | Record whether two concurrent braids actually conflicted | route 0094 | record whether concurrent braids really conflicted (spike follow-up) |
| 2026-12-16-5k2a | CLI and records | Back to the queue: messages and Go miss edge cases | route 0094 | back-to-the-queue messages and Go edge cases |
| 2026-12-16-7a8v | board | The board's idle nudge to a PM ("PM looks idle: no braid running, no open request, no... | closed-fixed | e5e1f195 (0172): the idle nudge sees waits and other-folder workers and backs off |
| 2026-12-16-7lqw | board | A local unpushed pm/&lt;slug> commit hides a board queue change | propose-small | an unpushed pm/&lt;slug> commit hides a board queue change (src/board/plans.ts:86) [1h] |
| 2026-12-16-7nq9 | skills | braid accept on a strand whose first phase PR merged while later phases are still open... | route 0036 | accept's refusal on phase PRs should name the next step |
| 2026-12-16-81po | board | Small display issues seen in 0171's live check (none blocking): (1) braid wait lists... | propose-small | 0171 live-check display issues (wait columns, clock mix, token URL) [1h] |
| 2026-12-16-9vdb | board | The queue wake names a held braid as first in line | fix 0170/D | the queue wake names a held braid as first (src/board/queuewake.ts:32) [1h] |
| 2026-12-16-aoub | tests | Board: test that a braid in the queue line with nothing running doesn't hold off the... | propose-small | test a braid in the line with nothing running doesn't hold off the nudge [0.5h] |
| 2026-12-16-ayoi | board | Queue wake reads only the tip commit for "(by the PM)" | propose-small | the queue wake skips on the tip commit's "(by the PM)" alone (src/board/queuewake.ts:65) [1h] |
| 2026-12-16-bq82 | board | "Plan it" on a Backlog card starts a coordinator in one click | propose | "Plan it" starts a coordinator in one click: noticeable UI change |
| 2026-12-16-cpgv | docs and comments | docs/board.md: the stall after the nudge is not unconditional | fix 0170/F | docs/board.md:328 still says stalled "ten minutes after the nudge" without "unless the PM ran since" [0.2h] |
| 2026-12-16-cruc | board | The Done lane filter overflows on a wide screen | fix 0170/D | Done lane filter overflows on a wide screen (web/src/Lanes.tsx) [0.5h] |
| 2026-12-16-cwnf | board | Diagnosis for 2026-12-16-7a8v/ogig (false 'PM looks idle' nudges, ~9 in 4 h in another... | closed-fixed | e5e1f195 (0172): waits, other-folder workers and back-off |
| 2026-12-16-eia1 | CLI and records | braid answer resolves its target before checking flags | propose-small | answer argument-error order unpinned [0.3h] |
| 2026-12-16-eybz | board | braid check --plan says 'row says done but braid X is not Done' for braids that braid... | propose | check --plan and status read Done from different sources; same cluster as 1gdq |
| 2026-12-16-gre4 | tests | The programme card's Next clamp test failed once with a null useState | propose | a once-flaky card test (null useState); not seen again |
| 2026-12-16-i3pr | CLI and records | Request records: per-option descriptions and a "was it cheap to reverse" field | route 0094 | record option descriptions and reversibility (spike follow-up) |
| 2026-12-16-jv72 | docs and comments | Stale "To Do" / "In Review" in a web/src/App.tsx comment | fix 0170/F | stale "To Do"/"In Review" comment in web/src/App.tsx [0.1h] |
| 2026-12-16-k4ho | board | A board hold is stored as by coordinator with an empty thread | fix 0170/D | a board Hold is stored as by coordinator with an empty thread (src/braids/holds.ts:181) [0.5h] |
| 2026-12-16-kdaw | clean | braid accept --merge --preset refuses every preset merge when BRAID.md has 'ci: []'... | propose | ci: [] refuses preset merges; decide its meaning (same as 1atj) |
| 2026-12-16-lb9o | board | Unqueue refused on a "not in the line" card | fix 0170/C | Unqueue refused on a "not in the line" card (src/commands/queue.ts) [1h] |
| 2026-12-16-lutd | other | The mandatory "must reach the user" gate as code (for 0094) | route 0094 | the must-reach-the-user gate as code |
| 2026-12-16-nozl | board | Board: a PM that answers the idle nudge without change never reads stalled | closed-obsolete | deliberate since 9f63a6eb (0172) and documented (docs/board.md:172): a PM turn alone brings back neither the stall nor its push |
| 2026-12-16-o0s0 | CLI and records | braid edit &lt;n> --status Done run in the main checkout edits the brief in that working... | propose | edit --status Done in the main checkout leaves an uncommitted brief; lane-state design (with 1gdq) |
| 2026-12-16-o43n | other | Pre-registered follow-up spike: stop case "model, then a key-based gate" and option... | propose | pre-registered follow-up spike for model-then-gate |
| 2026-12-16-odtj | clean | Addendum to 2026-12-16-xmuk (braid clean --yes silent in a big project): it did not... | route 0098 | braid clean --yes ran 30+ min silent: possible hang; same as xmuk |
| 2026-12-16-ogig | board | Addendum to 2026-12-16-7a8v (board idle nudge misses running braids): the same false... | closed-fixed | e5e1f195 (0172): an open timed wait holds off the nudge and it backs off; same as 7a8v |
| 2026-12-16-r2v7 | board | Braids stay Working after they finish or are dropped, so the board shows too many... | propose | braids stay Working after finishing or being dropped: lane-state design |
| 2026-12-16-tzfe | other | A braids-only PR into main (0168's final PR #596, only braids/ paths) merged with a... | propose-small | braids-only CI path skips the docs gate (.github/workflows/ci.yml) [0.7h] |
| 2026-12-16-wlut | CLI and records | braid queue --take checks startability on the local plan copy | closed-fixed | 79de2b77 (0171/A): src/commands/queue.ts:529 checks each entry of the plan inside the write, not a local copy read earlier |
| 2026-12-16-xmuk | clean | braid clean --yes in a large project (74 worktrees to remove, 12 folders for a cleanup... | route 0098 | braid clean --yes over 30 minutes with no progress in a big project: speed and progress |
| 2026-12-16-zbia | board | Board: failed PM turns keep re-arming the nudge, and a resumed plan stays quiet | propose-small | failed PM turns re-arm the nudge; resumed plan stays quiet [1h] |
| 2026-12-17-a6up | board | Board Queued lane: explain the gap when line place 1 is in another lane | fix 0170/D | PM-assigned (added after the start): stub in the Queued lane for a line member shown elsewhere [1.5h] |
| 2026-12-17-cimn | board | Board: a Held card can be queued (release and put in the line) | fix 0170/D | PM-assigned (added after the start): a Held card can be queued [2h] |
| 2026-12-17-x4vc | board | Board: a Held card can go back to Not started (To backlog) | fix 0170/D | PM-assigned (added after the start): a Held card can go back to Not started (To backlog) [2h] |

## Counts per verdict

| verdict | rows |
| --- | --- |
| closed-fixed | 27 |
| closed-obsolete | 7 |
| fix 0170/B | 10 |
| fix 0170/C | 16 |
| fix 0170/D | 7 |
| fix 0170/E | 13 |
| fix 0170/F | 16 |
| propose | 38 |
| propose-small | 103 |
| route 0036 | 5 |
| route 0092 | 14 |
| route 0094 | 14 |
| route 0097 | 4 |
| route 0098 | 20 |
| route 0099 | 5 |
| total | 299 |

By group: fix 62, propose-small 103, route 62, closed-fixed 27, closed-obsolete 7, propose 38.

## Fix strands: rows and estimate

| strand | rows | hours |
| --- | --- | --- |
| B | 10 | 8.0 |
| C | 16 | 8.1 |
| D | 4 | 2.3 |
| D PM-assigned | 3 | 5.5 |
| E | 13 | 7.7 |
| F | 16 | 3.6 |

D in all: 7 rows, 7.8 h (2.3 h of its own rows, 5.5 h for the three PM-assigned board items). No strand goes past about a day (8 h); B, C and D are close to it, so smaller real gaps with no owner that did not fit are marked `propose-small`. Nothing needs a split.

## propose-small by area

| area | rows | hours |
| --- | --- | --- |
| CLI and records | 35 | 23.0 |
| board | 23 | 17.6 |
| tests | 19 | 13.9 |
| metrics and trace | 13 | 9.7 |
| install | 6 | 3.5 |
| clean | 4 | 3.0 |
| docs and comments | 1 | 1.0 |
| other | 1 | 0.7 |
| skills | 1 | 0.5 |
| total | 103 | 72.9 |
