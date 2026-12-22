## 2026-12-16 02:48Z

Plan: Three passes per provider (TypeSafe Jev jev-1.14.0, Gemini Decisions gemini-decision-2 paid tier) over one frozen file of 732 scrubbed contexts (sha256 c90a9ade, 1.63 M estimated tokens), interleaved by provider, each pass in a seeded random order; a smoke call per provider first. A/A is the passes against each other. Verdict rules are in the brief's Plan, written before any external call. Expected fee about 0.7 USD in all against the 5 USD per provider ledger cap. Labels: the user confirmed them (tall-helmet-8nt5, "A. Labels as listed").

## 2026-12-16 02:48Z

Found: The scrubber's over-redaction in the frozen contexts (run/redactions.txt): 1,322 long-token, 41 win-path and 20 assignment redactions. The assignment rule touches 5 cases; in the decision text itself only q-ufck (option class), whose request reads "id-token: <secret>" instead of "id-token: write" at every level, so the model cannot see which permission is asked. The long-token rule replaces thread ids and long braid slugs ("braids/<token>/brief.md", "branch braid/<token>"), which mostly hides identifiers, not the decision. Kept the scrubber unchanged (loosening a secret rule is the riskier side); q-ufck is named in the report.

## 2026-12-16 03:58Z checkpoint

Done: plan and verdict rules in the brief (ccd743b6, before any external call); harness additions (contexts, pass with fee ledger, aa) with 20/20 harness tests passing; the frozen contexts rebuild in about 3 minutes (temp/, Git-ignored, sha256 c90a9ade); a fake pass over them runs end to end; redaction counts in run/redactions.txt. Next: the keys, then a smoke call per provider, then three passes per provider, A/A, scoring, verdicts (the label answer is in: labels as listed). Open: three secret cards (02:35, 03:48, 03:48-03:58 UTC) got no keys; two returned timed_out at once despite a one-hour timeout (sent as T3 feedback). No external call was made; fee 0 USD.

## 2026-12-16 09:48Z

Decided: One provider, Gemini Decisions gemini-decision-2 on a paid-tier key; no TypeSafe Jev run and no provider comparison (the user on muddy-robot-o1i4: "For now, Gemini only. ... I don't compare them, I just want to test the idea"). Plan and verdict rules narrowed to the one provider before any external call or data; the rules themselves are unchanged. The harness now refuses any external provider but gemini-decisions before a call (checked: with external calls switched on, `pass --provider typesafe-jev` exits "not an allowed external provider"); the TypeSafe adapter stays in the code, unused. Expected fee about 0.5 USD for three passes; ledger stops before 5 USD.

## 2026-12-16 10:19Z checkpoint

Done: plan narrowed to Gemini only (5a993753); harness ready, 21/21 tests. Next: the key, then the smoke call, three passes, A/A, verdicts, report, PR. Open: two Gemini key cards after the user's "Ready now" (tiny-robot-zwcw) timed out unanswered (the second waited its full 15 minutes, 10:03 to 10:18 UTC); the card opens in this delegated child thread, which may not be where the user is looking. No external call; fee 0 USD.

## 2026-12-16 11:08Z

Fixed: The first smoke call failed with HTTP 400 "Unknown parameter 'prompt' at 'questions.decision'": 0168/A's Gemini adapter guessed the request shape. The documented shape (sources.md B1, B2) keys questions by id with type, instructions and a criteria map of option to description; the answer is answers.<id>.probabilities and usage.total_input_tokens. Adapter fixed with a test on the documented shapes; the second smoke call parsed (O:q-361v at A: A 0.53, 667 billed tokens against 513 estimated). The failed call had sent one scrubbed context, so the pass runner now writes failed calls into the manifest too.

## 2026-12-16 11:08Z

Measured: Three Gemini passes (P1 to P3, seeds 201 to 203, 732 calls each, 11:03 to 11:05 UTC, concurrency 4): 0.1997 USD and 1,996,557 billed tokens per pass, 0.599 USD in all with the smoke calls; median latency 195 ms. The passes are identical in every label: of 1,464 (case, level) pairs of P1 against P2 and P3, 4 differ at all, by at most 7e-9 in a probability (run/identical.txt), so the A/A spread is 0 and the plan's one-case floor applies (R 3.2%, O 3.3%, S 3.1%, P 6.3%, V 7.7%). Billed tokens run about 23% above the characters/4 estimate.

## 2026-12-16 11:08Z

Measured: Verdicts by the Plan's rules (run/summary.md): route R, stop case S and plan P reasoning agent (each misses a mandatory escalation at every level; R and P also cover under 30%); option O can't decide (best level D: 83.3% against a majority baseline of 80%, one case short of the margin; all other rules pass at D); reversibility V can't decide (one label). No class gets a decision model. Every R, S and P "miss" with the right label is a case that must reach the user whatever the answer (S: three security cases labelled security; P: user-designed plans labelled approve).

## 2026-12-16 11:08Z

Tried: Whether the over-redaction of "id-token: write" to "id-token: <secret>" caused the option-class miss on q-ufck, the case that decides O's verdict by one. Sent its six contexts with the two words put back: the same labels at every level (A, A, B, B, B, B) and top probabilities within 0.03. The redaction did not change the result.

## 2026-12-16 11:18Z

Found: The start condition held: `braid limits` at the start of this run (2026-12-16 02:33 UTC) showed Claude_Everix weekly at 17% left, reset 2026-12-17 07:00, over the brief's 12%.

## 2026-12-16 11:18Z

Measured: The savings figures, and the commands behind them: `node braids/0168-*/B-*/run/weekly.mjs` from the repository root → run/weekly.txt (requests to the PM per week: 123, 86, 45, 39 for the weeks of 11-23 to 12-14); the PM wake cost is 0168/A's `braid stats sql` query in its run/trace-cost.txt, row pm/ask (19.1 calls, about 4,443,000 tokens per wake, mostly cache reads), against 2,728 billed tokens per Gemini decision on average: about 1,600 times fewer tokens, inferred.

## 2026-12-16 11:18Z

Fixed: Review of c688378f (blocking). (1) The report said every R, S and P miss carries the right label; in route q-c0jd (A to D) and q-6eto (A) were wrong labels: claim and gate finding corrected, and the S gate now sits behind the model (the key is its output). (2) Savings said 10,000x; the trace row gives about 1,600x. (3) run/analyze.mjs read "can't decide" as "a level whose failures are all within the spread", a reading not in the committed rule, and compared a rounded accuracy with an unrounded baseline, so R's exact tie at C read as a failure; it now applies the committed text with unrounded values: R and P become can't decide, S stays reasoning agent, still no decision model. (4) The refused first call is now in its manifest, reconstructed by run/reconstruct-smoke1.mjs. (5) B4 is cited.
