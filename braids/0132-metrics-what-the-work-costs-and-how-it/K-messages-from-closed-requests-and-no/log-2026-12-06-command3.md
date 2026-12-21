## 2026-12-06 02:02Z

Plan: Messages read every request through loadRecord (closed ones too); events skip a non-zero exit (except gate and ci-wait) and any command whose output says "nothing changed"; answer, withdraw and forward take their braid from the request their name resolves to; split `other` by shape. Live proof on a copy of the trace database with a temporary HOME and the real T3 database read-only. Expect answer rows in the dozens, other well below half.

## 2026-12-06 02:02Z

Found: The messages table has CHECK (kind IN ask, answer, report, hold-go, nudge, handoff, other) in the live database, so a new kind would fail the insert and roll back the whole collect. Schema change belongs to 0135, so no new kinds: `other` is split into the existing ones. Task briefs to sub-agents ("Act as the review sub-agent", "Use the braid skill") are handoff, lines led by a braid id are report, "From the <x> PM" and "Skill news from the PM" are answer.

## 2026-12-06 02:02Z

Decided: no schema change and no new message kinds (architecture, cheap to reverse: the rules are in classify and rows are rewritten at the next collect). Chosen over asking the coordinator because the brief says no schema change and the existing kinds fit.

## 2026-12-06 02:02Z

Measured: On a copy of the live trace database (messages since 2026-12-04), before: 1066 rows, other 567 (53%), request channel 5 rows, 0 answers. After branch-build collect --since 2026-12-04: 1194 rows, other 96 (8%), request channel answer 30, ask 40, report 20 (withdrawals). Four refused or no-op commands (ask 9999, forward no-such-name, edit 9999, resume 0132 on an unpaused braid) wrote no event.
