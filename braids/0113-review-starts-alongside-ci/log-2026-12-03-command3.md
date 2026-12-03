## 2026-12-03 13:30Z

Found: braid accept needs no change for the new order: its head and CI checks (done.ts, acceptance check) are independent of when the review ran.

## 2026-12-03 13:52Z

Found: D117 still said green goes to review; fixed. Check, rg -n -i "goes to review|green goes|after (ci|green|the checks)|checks are green" over skills, docs, README (history excluded): remaining hits are D43 and D105-style acceptance text, braid-worker bots "after green", and review-bots lines about green CI and the bots, all unchanged by the new order.
