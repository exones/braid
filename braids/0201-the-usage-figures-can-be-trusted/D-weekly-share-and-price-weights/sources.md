# Sources

Both read again on 2026-12-26, before the rows were written; the plan read them on 2026-12-25 with the same result.

- **S1: Anthropic, pricing.** https://platform.claude.com/docs/en/about-claude/pricing.md. Dollars per million tokens (input / 5 min write / 1 h write / cache read / output):
  - Opus 5.5 and Opus 5.6: 4 / 5 / 8 / 0.20 / 20
  - Sonnet 5.5 and Sonnet 5.6: 2 / 2.50 / 4 / 0.10 / 10
  - Haiku 5.5, prompts up to 100,000 tokens: 0.10 / 0.125 / 0.20 / 0.01 / 0.50; over 100,000 tokens: 0.50 / 0.625 / 1 / 0.05 / 2.50
  - Fable 5.2: 8 / 10 / 16 / 0.20 / 40
  - The page gives no dates for these prices.
- **S2: Anthropic, release notes.** https://platform.claude.com/docs/en/release-notes/overview.md, entries of 2026-09-10 to 2026-12-22:
  - 2026-09-22: Opus 5.5 launched, $4 / $20.
  - 2026-09-28: Sonnet 5.5 launched (the entry gives no price).
  - 2026-10-07: Sonnet 5.5's cache reads lowered from $0.20 to $0.10; Haiku 5.5 launched.
  - 2026-11-09: Fable 5.2 launched, $8 / $40.
  - 2026-12-21: Opus 5.6 launched, $4 / $20, and Sonnet 5.6, $2 / $10.
  - No other price change of these models is in these entries.

Weights in the table are these prices divided by 2 (Sonnet 5.5's uncached input).
