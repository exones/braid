## 2026-11-29 00:00Z

Decided: no new decision number for several open questions, because D121 (0084/A) already is that decision and ends D101's rule; D96 and D45 get notes pointing at it, instead of a duplicate D128. Decided: Sweep step 2's ban on a sweep question beside an open handover is removed, because its only reason was the old replacing rule. Gate: npm run verify exit 0 (981 passed, 1 skipped); Pester 25 passed after npm ci.

## 2026-11-29 00:31Z

Review of eb341181 (blocking) fixed: the accept line says what the code does (refuses while a request waits on the user other than the own handover; withdraws questions still with the PM); braid start row in docs/cli.md; suggestions taken: the PM line drops 'the coordinator has it too', the start/accept wording names the handover as the coordinator's own (also one sent to the user), autonomy.md matches an open sweep question. Gate exit 0 (981 passed, 1 skipped); Pester 25 passed.

## 2026-11-29 00:46Z

Re-check of 989e6607 (not blocking): its three wording suggestions taken: the accept line lists what refuses (a forwarded handover included; your own not forwarded doesn't count) and says the PM's requests are the PM's to withdraw; braids-format 'Any other request stays open'. braid check OK, Pester 25 passed; words only, gate not rerun.
