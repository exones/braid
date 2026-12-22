# Decision-model evaluation harness (0168/A)

Plain Node.js (>=26, no dependencies), outside `package.json`, `tsconfig` and `dist/`. Run from the repository root; it needs `origin/braid-requests`, `origin/main` and `origin/pm/autonomous-dev-machine` fetched. It reads records and git history and sends nothing to an external provider.

```
node braids/0168-*/A-*/harness/cli.mjs build-sample          # data/labels-*.tsv + records -> data/sample.json
node .../harness/cli.mjs context R:q-4rxg F                  # one scrubbed context and its parts
node .../harness/cli.mjs run --provider fake --levels A,B,C,D,E,F --out <dir>
node .../harness/cli.mjs score <dir>/records.jsonl --tau 0.8
node --test .../harness/test/
```

- `lib/context.mjs`: levels A (spec + request) to F (+ repository evidence), each built from what existed before the decision's time (`lib/gitctx.mjs`: git history of the brief, the policy files, the plan file, the logs; `lib/records.mjs`: records). Every part has provenance and date; a part dated after the decision throws `LeakageError`. A mandatory part that doesn't exist is listed under `missing` as unavailable, unknown or irrelevant, and the context is then `complete: false`, which the scorer never lets be decided automatically.
- `lib/scrub.mjs`: keys, tokens, JWTs, private keys, credentials in URLs, emails, local paths, IPs, tailnet hosts, the OS user and host name. `run` scrubs every context before a provider sees it.
- `lib/providers.mjs`: `fake`, `local-nb` (naive Bayes over the request's words), and the external adapters `typesafe-jev`, `gemini-decisions`, which refuse unless `--allow-external` and `BRAID_ALLOW_EXTERNAL=1` are both set. The adapters follow the providers' documented request shapes and have never been called.
- `run` writes `records.jsonl` (one line per case and level) and `sent-manifest.json` (per call: provider, model, case, level, context part ids; no text).
- Token counts are an estimate (characters / 4).
- Tools: `tools-draw.mjs` (how the candidates were drawn), `tools-counts.mjs` (the inventory's counts), `tools-levels.mjs` (tokens and gaps per level).
