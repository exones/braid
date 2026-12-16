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
