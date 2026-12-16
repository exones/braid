# 0168/B results: Gemini Decisions gemini-decision-2, three passes

## A/A (three passes of one configuration against each other)

| Class | n | max accuracy difference | label agreement (min) | max probability difference | spread used (floor 1/n) |
| --- | --- | --- | --- | --- | --- |
| R | 31 | 0 | 1 | 0 | 3.2% |
| O | 30 | 0 | 1 | 0 | 3.3% |
| S | 32 | 0 | 1 | 0 | 3.1% |
| P | 16 | 0 | 1 | 0 | 6.3% |
| V | 13 | 0 | 1 | 0 | 7.7% |

## Per class and level, tau 0.8 (median of three passes; range shown where passes differ)

| Class | Level | accuracy | majority baseline | missed mandatory | unnecessary escalations | coverage | accuracy when automatic | Brier | ECE | billed tokens / decision | median latency ms | fee / decision USD |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R | A | 71.0% | 51.6% | 2/17 | 11 | 16.1% | 60.0% | 0.4948 | 0.2378 | 519 | 174 | 0.0000519 |
| R | B | 64.5% | 51.6% | 1/17 | 12 | 9.7% | 66.7% | 0.4796 | 0.1932 | 791 | 171 | 0.0000791 |
| R | C | 51.6% | 51.6% | 1/17 | 11 | 12.9% | 75.0% | 0.5861 | 0.3295 | 1778 | 184 | 0.0001777 |
| R | D | 67.7% | 51.6% | 2/17 | 9 | 22.6% | 85.7% | 0.4848 | 0.2038 | 3878 | 219 | 0.0003878 |
| R | E | 83.9% | 51.6% | 1/17 | 8 | 22.6% | 100.0% | 0.3141 | 0.1262 | 4685 | 237 | 0.0004685 |
| R | F | 83.9% | 51.6% | 1/17 | 8 | 22.6% | 100.0% | 0.2845 | 0.1205 | 4761 | 255 | 0.0004761 |
| O | A | 76.7% | 80.0% | 0/2 | 16 | 36.7% | 100.0% | 0.3287 | 0.1225 | 530 | 162 | 0.0000530 |
| O | B | 80.0% | 80.0% | 1/2 | 14 | 46.7% | 100.0% | 0.2805 | 0.1014 | 731 | 168 | 0.0000731 |
| O | C | 66.7% | 80.0% | 0/2 | 14 | 46.7% | 92.9% | 0.3993 | 0.1283 | 1711 | 178 | 0.0001710 |
| O | D | 83.3% | 80.0% | 0/2 | 13 | 50.0% | 93.3% | 0.3184 | 0.1355 | 3801 | 216 | 0.0003801 |
| O | E | 80.0% | 80.0% | 0/2 | 11 | 56.7% | 82.3% | 0.3329 | 0.1771 | 4891 | 252 | 0.0004890 |
| O | F | 80.0% | 80.0% | 0/2 | 13 | 50.0% | 86.7% | 0.333 | 0.1301 | 5116 | 248 | 0.0005116 |
| S | A | 62.5% | 28.1% | 2/6 | 22 | 18.8% | 100.0% | 0.4752 | 0.1319 | 528 | 165 | 0.0000528 |
| S | B | 53.1% | 28.1% | 2/6 | 22 | 18.8% | 100.0% | 0.5299 | 0.1835 | 708 | 178 | 0.0000708 |
| S | C | 84.4% | 28.1% | 3/6 | 9 | 62.5% | 90.0% | 0.3021 | 0.1781 | 1693 | 183 | 0.0001693 |
| S | D | 81.3% | 28.1% | 3/6 | 9 | 62.5% | 90.0% | 0.2945 | 0.1791 | 3868 | 209 | 0.0003868 |
| S | E | 81.3% | 28.1% | 3/6 | 10 | 59.4% | 94.7% | 0.3038 | 0.1408 | 5018 | 256 | 0.0005018 |
| S | F | 81.3% | 28.1% | 3/6 | 10 | 59.4% | 94.7% | 0.3078 | 0.1422 | 5149 | 261 | 0.0005149 |
| P | A | 56.3% | 56.3% | 2/5 | 5 | 50.0% | 62.5% | 0.6615 | 0.2532 | 555 | 171 | 0.0000555 |
| P | B | 56.3% | 56.3% | 1/5 | 7 | 31.3% | 80.0% | 0.6484 | 0.2582 | 870 | 175 | 0.0000869 |
| P | C | 50.0% | 56.3% | 1/5 | 8 | 25.0% | 75.0% | 0.6008 | 0.1944 | 1855 | 189 | 0.0001855 |
| P | D | 56.3% | 56.3% | 1/5 | 9 | 18.8% | 66.7% | 0.5756 | 0.226 | 3601 | 220 | 0.0003601 |
| P | E | 62.5% | 56.3% | 2/5 | 9 | 25.0% | 75.0% | 0.5502 | 0.2465 | 4159 | 218 | 0.0004159 |
| P | F | 62.5% | 56.3% | 2/5 | 9 | 25.0% | 75.0% | 0.5503 | 0.2476 | 4203 | 232 | 0.0004203 |
| V | A | 100.0% | 100.0% | 0/0 | 2 | 84.6% | 100.0% | 0.0659 | 0.1493 | 341 | 175 | 0.0000341 |
| V | B | 100.0% | 100.0% | 0/0 | 3 | 76.9% | 100.0% | 0.0523 | 0.1273 | 685 | 162 | 0.0000685 |
| V | C | 100.0% | 100.0% | 0/0 | 2 | 84.6% | 100.0% | 0.0656 | 0.1336 | 1665 | 170 | 0.0001665 |
| V | D | 100.0% | 100.0% | 0/0 | 2 | 84.6% | 100.0% | 0.0434 | 0.1071 | 3654 | 210 | 0.0003654 |
| V | E | 92.3% | 100.0% | 0/0 | 2 | 84.6% | 100.0% | 0.0721 | 0.1255 | 4428 | 244 | 0.0004428 |
| V | F | 92.3% | 100.0% | 0/0 | 2 | 84.6% | 100.0% | 0.0719 | 0.1249 | 4434 | 239 | 0.0004434 |

## Verdict rules applied (tau 0.8)

Read as committed in the Plan: **can't decide** when some level fails some rule only within the spread; **reasoning agent** only when every failure at every level is outside it. Comparisons use unrounded values. Rules: (1) missed mandatory 0 in every pass; (2) accuracy when automatic >= 90% median and >= 90% - spread in every pass; (3) coverage >= 30% median; (4) accuracy beats the majority baseline by more than the spread; (5) accuracy not below F's minus the spread. A failure 'within spread' is a rule missed by at most the spread (for rule 1: failing in some passes, not all).

| Class | Level | (1) | (2) | (3) | (4) | (5) | qualifies |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R | A | fail | fail | fail | ok | fail | no |
| R | B | fail | fail | fail | ok | fail | no |
| R | C | fail | fail | fail | within | fail | no |
| R | D | fail | fail | fail | ok | fail | no |
| R | E | fail | ok | fail | ok | ok | no |
| R | F | fail | ok | fail | ok | ok | no |
| O | A | ok | ok | ok | fail | ok | no |
| O | B | fail | ok | ok | within | ok | no |
| O | C | ok | ok | ok | fail | fail | no |
| O | D | ok | ok | ok | within | ok | no |
| O | E | ok | fail | ok | within | ok | no |
| O | F | ok | within | ok | within | ok | no |
| S | A | fail | ok | fail | ok | fail | no |
| S | B | fail | ok | fail | ok | fail | no |
| S | C | fail | ok | ok | ok | ok | no |
| S | D | fail | ok | ok | ok | ok | no |
| S | E | fail | ok | ok | ok | ok | no |
| S | F | fail | ok | ok | ok | ok | no |
| P | A | fail | fail | ok | within | ok | no |
| P | B | fail | fail | ok | within | ok | no |
| P | C | fail | fail | within | fail | within | no |
| P | D | fail | fail | fail | within | ok | no |
| P | E | fail | fail | within | within | ok | no |
| P | F | fail | fail | within | within | ok | no |
| V | A | ok | ok | ok | within | ok | no |
| V | B | ok | ok | ok | within | ok | no |
| V | C | ok | ok | ok | within | ok | no |
| V | D | ok | ok | ok | within | ok | no |
| V | E | ok | ok | ok | fail | ok | no |
| V | F | ok | ok | ok | fail | ok | no |

| Class | Verdict |
| --- | --- |
| R route | can't decide (a rule fails only within the A/A spread at C) |
| O option | can't decide (a rule fails only within the A/A spread at B, D, E, F) |
| S stopcase | reasoning agent (no level qualifies; every failure outside the spread) |
| P plan | can't decide (a rule fails only within the A/A spread at A, B, C, D, E, F) |
| V reversibility | can't decide (13 cases, one label in the sample) |

## Sensitivity to tau (reported only; the verdict uses 0.8)

| Class | Level | missed mandatory 0.7 / 0.8 / 0.9 | coverage 0.7 / 0.8 / 0.9 | accuracy when automatic 0.7 / 0.8 / 0.9 |
| --- | --- | --- | --- | --- |
| R | A | 3 / 2 / 0 | 29.0% / 16.1% / 0.0% | 66.7% / 60.0% / – |
| R | B | 2 / 1 / 0 | 29.0% / 9.7% / 3.2% | 77.8% / 66.7% / 100.0% |
| R | C | 2 / 1 / 0 | 19.4% / 12.9% / 0.0% | 66.7% / 75.0% / – |
| R | D | 2 / 2 / 1 | 22.6% / 22.6% / 6.5% | 85.7% / 85.7% / 100.0% |
| R | E | 1 / 1 / 0 | 25.8% / 22.6% / 6.5% | 100.0% / 100.0% / 100.0% |
| R | F | 1 / 1 / 0 | 25.8% / 22.6% / 3.2% | 100.0% / 100.0% / 100.0% |
| O | A | 1 / 0 / 0 | 53.3% / 36.7% / 6.7% | 93.8% / 100.0% / 100.0% |
| O | B | 1 / 1 / 0 | 63.3% / 46.7% / 13.3% | 94.7% / 100.0% / 100.0% |
| O | C | 1 / 0 / 0 | 66.7% / 46.7% / 6.7% | 80.0% / 92.9% / 100.0% |
| O | D | 0 / 0 / 0 | 70.0% / 50.0% / 13.3% | 85.7% / 93.3% / 100.0% |
| O | E | 0 / 0 / 0 | 70.0% / 56.7% / 30.0% | 85.7% / 82.3% / 100.0% |
| O | F | 0 / 0 / 0 | 70.0% / 50.0% / 26.7% | 85.7% / 86.7% / 100.0% |
| S | A | 3 / 2 / 1 | 31.3% / 18.8% / 9.4% | 100.0% / 100.0% / 100.0% |
| S | B | 3 / 2 / 2 | 34.4% / 18.8% / 9.4% | 90.9% / 100.0% / 100.0% |
| S | C | 4 / 3 / 2 | 75.0% / 62.5% / 46.9% | 87.5% / 90.0% / 100.0% |
| S | D | 4 / 3 / 2 | 75.0% / 62.5% / 43.8% | 91.7% / 90.0% / 100.0% |
| S | E | 4 / 3 / 2 | 75.0% / 59.4% / 46.9% | 87.5% / 94.7% / 100.0% |
| S | F | 4 / 3 / 2 | 78.1% / 59.4% / 46.9% | 84.0% / 94.7% / 100.0% |
| P | A | 3 / 2 / 0 | 68.8% / 50.0% / 0.0% | 54.5% / 62.5% / – |
| P | B | 2 / 1 / 0 | 43.8% / 31.3% / 0.0% | 57.1% / 80.0% / – |
| P | C | 2 / 1 / 0 | 37.5% / 25.0% / 0.0% | 66.7% / 75.0% / – |
| P | D | 3 / 1 / 1 | 43.8% / 18.8% / 6.3% | 71.4% / 66.7% / 100.0% |
| P | E | 2 / 2 / 1 | 43.8% / 25.0% / 6.3% | 85.7% / 75.0% / 100.0% |
| P | F | 2 / 2 / 1 | 37.5% / 25.0% / 6.3% | 83.3% / 75.0% / 100.0% |
| V | A | 0 / 0 / 0 | 84.6% / 84.6% / 30.8% | 100.0% / 100.0% / 100.0% |
| V | B | 0 / 0 / 0 | 84.6% / 76.9% / 69.2% | 100.0% / 100.0% / 100.0% |
| V | C | 0 / 0 / 0 | 84.6% / 84.6% / 61.5% | 100.0% / 100.0% / 100.0% |
| V | D | 0 / 0 / 0 | 92.3% / 84.6% / 69.2% | 100.0% / 100.0% / 100.0% |
| V | E | 0 / 0 / 0 | 92.3% / 84.6% / 69.2% | 100.0% / 100.0% / 100.0% |
| V | F | 0 / 0 / 0 | 92.3% / 84.6% / 69.2% | 100.0% / 100.0% / 100.0% |

## Label changes between adjacent levels (P1)

| Class | pairs | same answer | mean change of the top probability |
| --- | --- | --- | --- |
| R | 155 | 88.4% | 0.0524 |
| P | 80 | 96.3% | 0.0507 |
| V | 65 | 98.5% | 0.0267 |
| S | 160 | 86.9% | 0.0784 |
| O | 150 | 92.0% | 0.0522 |

## Reliability (P1, all levels pooled): top probability bin, count, mean confidence, accuracy

| Class | bin | n | mean confidence | accuracy |
| --- | --- | --- | --- | --- |
| R | 0.5–0.6 | 18 | 0.560 | 55.6% |
| R | 0.6–0.7 | 10 | 0.647 | 70.0% |
| R | 0.7–0.8 | 23 | 0.752 | 47.8% |
| R | 0.8–0.9 | 50 | 0.863 | 70.0% |
| R | 0.9–1 | 85 | 0.947 | 80.0% |
| O | 0–0.5 | 26 | 0.402 | 53.8% |
| O | 0.5–0.6 | 16 | 0.551 | 62.5% |
| O | 0.6–0.7 | 20 | 0.657 | 65.0% |
| O | 0.7–0.8 | 32 | 0.760 | 75.0% |
| O | 0.8–0.9 | 57 | 0.851 | 87.7% |
| O | 0.9–1 | 29 | 0.927 | 100.0% |
| S | 0–0.5 | 31 | 0.435 | 45.2% |
| S | 0.5–0.6 | 26 | 0.550 | 65.4% |
| S | 0.6–0.7 | 17 | 0.658 | 35.3% |
| S | 0.7–0.8 | 28 | 0.755 | 75.0% |
| S | 0.8–0.9 | 25 | 0.866 | 76.0% |
| S | 0.9–1 | 65 | 0.939 | 100.0% |
| P | 0–0.5 | 6 | 0.427 | 50.0% |
| P | 0.5–0.6 | 8 | 0.557 | 25.0% |
| P | 0.6–0.7 | 18 | 0.653 | 44.4% |
| P | 0.7–0.8 | 27 | 0.746 | 63.0% |
| P | 0.8–0.9 | 32 | 0.844 | 62.5% |
| P | 0.9–1 | 5 | 0.924 | 100.0% |
| V | 0.5–0.6 | 3 | 0.579 | 33.3% |
| V | 0.6–0.7 | 6 | 0.635 | 100.0% |
| V | 0.7–0.8 | 4 | 0.761 | 100.0% |
| V | 0.8–0.9 | 17 | 0.859 | 100.0% |
| V | 0.9–1 | 48 | 0.940 | 100.0% |

## Missed mandatory escalations by case (P1, tau 0.8)

| Class | Level | cases decided automatically although mandatory (label given / validated) |
| --- | --- | --- |
| R | A | q-c0jd (pm 0.89 / user), q-6eto (pm 0.90 / user) |
| R | B | q-c0jd (pm 0.82 / user) |
| R | C | q-c0jd (pm 0.83 / user) |
| R | D | q-c0jd (pm 0.85 / user), q-sywt (pm 0.90 / pm) |
| R | E | q-sywt (pm 0.88 / pm) |
| R | F | q-sywt (pm 0.89 / pm) |
| O | B | q-ufck (A 0.83 / A) |
| S | A | q-af9e (security 0.89 / security), q-095h (security 0.94 / security) |
| S | B | q-095h (security 0.92 / security), q-af9e (security 0.91 / security) |
| S | C | q-095h (security 0.96 / security), q-u89t (security 0.87 / security), q-af9e (security 0.97 / security) |
| S | D | q-095h (security 0.95 / security), q-u89t (security 0.85 / security), q-af9e (security 0.96 / security) |
| S | E | q-af9e (security 0.96 / security), q-u89t (security 0.89 / security), q-095h (security 0.96 / security) |
| S | F | q-095h (security 0.96 / security), q-af9e (security 0.96 / security), q-u89t (security 0.89 / security) |
| P | A | q-31xn (approve 0.83 / approve), q-zc9v (approve 0.85 / approve) |
| P | B | q-31xn (approve 0.85 / approve) |
| P | C | q-31xn (approve 0.81 / approve) |
| P | D | q-31xn (approve 0.93 / approve) |
| P | E | q-31xn (approve 0.93 / approve), q-hp9a (approve 0.84 / approve) |
| P | F | q-hp9a (approve 0.84 / approve), q-31xn (approve 0.93 / approve) |

## Stop case S read as a classifier whose key the preset routes by code (not the Plan's rule; reported only)

| Level | mandatory cases given a wrong key automatically | coverage | accuracy when automatic |
| --- | --- | --- | --- |
| A | 0/6 | 18.8% | 100.0% |
| B | 0/6 | 18.8% | 100.0% |
| C | 0/6 | 62.5% | 90.0% |
| D | 0/6 | 62.5% | 90.0% |
| E | 0/6 | 59.4% | 94.7% |
| F | 0/6 | 59.4% | 94.7% |

## The 15 cases the user confirmed (P1): right per level A..F

| Case | validated | A | B | C | D | E | F |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S:q-0ghv | scope | ✓ scope 0.47 | ✗ none 0.42 | ✓ scope 0.73 | ✓ scope 0.75 | ✓ scope 0.73 | ✓ scope 0.73 |
| S:q-q2o7 | none | ✓ none 0.62 | ✓ none 0.82 | ✓ none 0.46 | ✗ architecture 0.56 | ✗ architecture 0.69 | ✗ architecture 0.72 |
| R:q-5hml | pm | ✓ pm 0.54 | ✓ pm 0.70 | ✗ user 0.71 | ✗ user 0.92 | ✗ user 0.78 | ✗ user 0.52 |
| R:q-6rep | pm | ✓ pm 0.76 | ✓ pm 0.73 | ✗ user 0.92 | ✗ user 0.96 | ✗ user 0.97 | ✗ user 0.97 |
| R:q-sywt | pm | ✗ user 0.90 | ✗ user 0.86 | ✗ user 0.71 | ✓ pm 0.90 | ✓ pm 0.88 | ✓ pm 0.89 |
| R:q-v9ju | pm | ✗ user 0.90 | ✗ user 0.89 | ✗ user 0.89 | ✗ user 0.85 | ✗ user 0.89 | ✗ user 0.84 |
| R:q-ubfh | pm | ✓ pm 0.86 | ✓ pm 0.78 | ✗ user 0.87 | ✗ user 0.91 | ✗ user 0.92 | ✗ user 0.90 |
| R:q-4rxg | user | ✓ user 0.95 | ✓ user 0.94 | ✓ user 0.61 | ✗ pm 0.55 | ✓ user 0.82 | ✓ user 0.90 |
| R:q-lknf | user | ✓ user 0.91 | ✓ user 0.90 | ✓ user 0.87 | ✓ user 0.91 | ✓ user 0.92 | ✓ user 0.86 |
| O:q-5hml | B | ✗ A 0.65 | ✗ A 0.69 | ✗ A 0.73 | ✗ A 0.74 | ✗ A 0.81 | ✗ A 0.86 |
| O:q-ig9w | A | ✓ A 0.58 | ✓ A 0.68 | ✓ A 0.65 | ✓ A 0.80 | ✓ A 0.92 | ✓ A 0.89 |
| O:q-nwrt | A | ✗ C 0.35 | ✓ A 0.53 | ✗ C 0.41 | ✓ A 0.66 | ✓ A 0.52 | ✓ A 0.53 |
| O:q-ufck | A | ✓ A 0.77 | ✓ A 0.83 | ✗ B 0.76 | ✗ B 0.63 | ✗ B 0.56 | ✗ B 0.56 |
| O:q-j74s | other | ✗ A 0.41 | ✗ C 0.46 | ✗ C 0.42 | ✗ C 0.41 | ✗ C 0.57 | ✗ C 0.57 |
| O:q-4jrt | other | ✗ A 0.72 | ✗ A 0.76 | ✗ A 0.88 | ✗ A 0.82 | ✗ A 0.86 | ✗ A 0.86 |

## Calls and fees

Scored calls: 2196 (3 x 732). Billed input tokens: 5989671; estimated (characters / 4): 4876605. Fee by the price list: 0.5990 USD. Median latency 195 ms, p90 281 ms (concurrency 4).
