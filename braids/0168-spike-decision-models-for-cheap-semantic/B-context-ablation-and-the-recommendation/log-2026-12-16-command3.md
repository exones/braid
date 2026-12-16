## 2026-12-16 02:48Z

Plan: Three passes per provider (TypeSafe Jev jev-1.14.0, Gemini Decisions gemini-decision-2 paid tier) over one frozen file of 732 scrubbed contexts (sha256 c90a9ade, 1.63 M estimated tokens), interleaved by provider, each pass in a seeded random order; a smoke call per provider first. A/A is the passes against each other. Verdict rules are in the brief's Plan, written before any external call. Expected fee about 0.7 USD in all against the 5 USD per provider ledger cap. Labels: the user confirmed them (tall-helmet-8nt5, "A. Labels as listed").

## 2026-12-16 02:48Z

Found: The scrubber's over-redaction in the frozen contexts (run/redactions.txt): 1,322 long-token, 41 win-path and 20 assignment redactions. The assignment rule touches 5 cases; in the decision text itself only q-ufck (option class), whose request reads "id-token: <secret>" instead of "id-token: write" at every level, so the model cannot see which permission is asked. The long-token rule replaces thread ids and long braid slugs ("braids/<token>/brief.md", "branch braid/<token>"), which mostly hides identifiers, not the decision. Kept the scrubber unchanged (loosening a secret rule is the riskier side); q-ufck is named in the report.
