## 2026-12-16 01:27Z

Plan: Four parts on this machine and this branch (base d65194bb), nothing sent out. (1) Counts from origin/braid-requests (b4a223b1) and braids/ at HEAD, scripts in harness/tools-counts.mjs, output in run/counts.txt. (2) Provider facts by one braid-researcher subagent, sources in sources.md. (3) A 120-ish case sample drawn with a fixed seed per class (route R, option O, stop case S, plan P, reversibility V), each read by me and labelled in harness/data/labels-*.tsv. (4) harness/ in plain Node: context builder A to F via git history before the decision time, scrubber, fake and local naive Bayes providers, scorer, tests. Expect: a dry run of 6 levels over the sample in minutes, no external call.

## 2026-12-16 01:27Z

Found: Both named providers exist (researcher, sources S1 to S15): Gemini Decisions (gemini-decision-1/2, v1beta, 0.10 USD per 1M input tokens, paid tier not used for training) and TypeSafe Jev (jev-1.14.0, 0.042 USD per 1M input, no training on input, no stated retention). Both return per-option probabilities for choice questions; calibration claims are the vendors' own. Generic LLM logprobs are reported unreliable on current hosted models (forum reports only, inferred). The researcher read parts of pages, not whole pages, for some sources.

## 2026-12-16 01:27Z

Measured: Records on braid-requests: 426 requests 2026-11-23 to 2026-12-16; 284 coordinator to PM: 105 forwarded then answered by the user, 79 answered by the PM, 66 withdrawn, 23 answered by the user directly, 10 met. 81 PM answers carry a reason, 116 forwards carry a PM recommendation, 66 requests carry a key (of which cleanup 12 and ui 2 are not stop-case keys). 328 Decided: lines in 170 log files. Command: node harness/tools-counts.mjs, output run/counts.txt.

## 2026-12-16 01:27Z

Decided: the sample's recorded label is read by rule from the record (forwarded means user, PM answer text letter, key field, plan answer read by hand) and my validated label is stored beside it, because the ground truth is mine not the record's; instead of using the recorded answer as truth. Where policy of that braid at that time is unclear I mark u (unsure) rather than agree. Class V (reversibility) holds only positives: the PM reasons never state a step is hard to reverse, so it cannot test discrimination.

## 2026-12-16 01:27Z

Decided: the local model is a naive Bayes over the request's words trained only on records decided before each case, because no local LLM runtime (ollama, llama.cpp) is installed here; instead of installing one, which this item must not do. It ignores levels B to F, so its levels are identical by construction: a baseline for 0168/B, not a context test.

## 2026-12-16 01:27Z

Found: Git glob pathspecs (':(glob)braids/0166-*/brief.md') with git log --all --until=<ts> -1 --name-only give the brief as it stood before a decision, including briefs that lived only on a planning branch. Six plan requests (0162, 0077, 0104, 0083) had no brief before the decision on any ref, so level B names the objective as unavailable for them. The full dry run costs about 4 minutes per provider because each level rebuilds its context (no cache across levels).

## 2026-12-16 01:27Z

Measured: Mutation checks on the tests. With the decision-time filter removed from the git read, 2 of the 5 leakage tests fail (the context then holds the later brief and policy); with the key-prefix scrub rule disabled the planted-secrets test fails (left AKIA...); restored, node --test harness/test passes 15 of 15.

## 2026-12-16 01:27Z

Measured: Dry runs over 122 cases times levels A to F (732 contexts each): fake provider and local-nb, both with 0 external calls in sent-manifest.json. Mean context tokens (chars/4) by level: A 348, B 572, C 1578, D 3113, E 3855, F 3954; max F 6450. 6 contexts lack a mandatory part from level B (objective unavailable). Level F finds repository evidence in only about 37 of 122 cases (83 name no commit or file).
