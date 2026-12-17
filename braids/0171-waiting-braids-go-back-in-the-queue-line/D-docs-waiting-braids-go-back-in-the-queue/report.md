# 0171/D: Docs for "Waiting braids go back in the queue line"

## What changed

- **Decisions:** D0162.4 and D0145.2 are marked changed in place, with the why (the user's words of 2026-12-16 and the five braids that sat in Working for 1 to 8 days); D0162.3 and D0162.6 are marked extended. D0171.1, D0171.5 and D0171.6 got the case and the user's choices. A dated line in the decision log. New ids: none; D0171.1 to D0171.6 (0171/A and B) cover the line, the slot rule, `--for pm`, take and continue, the launch refusal, Go and the coordinator's message.
- **Board doc:** the Held row says the card shows who held it, why and what releases it, that Held takes no slot and that Go puts a started braid back in its line. New screenshot `173-line-row-card-and-back-to-the-queue.png` under "Moving cards".
- **Getting started, README, roadmap:** the one line (new, started and unplanned rows), the slot rule, Go back into the line (its old place, else the front), a roadmap entry for 0171.
- **CLI doc and help:** "`braid release` returns it where it was" is not true for a started braid of a running programme, so both `docs/cli.md` and the `hold` help line in `src/cli.ts` say so. The take's line says "starts or continues".

## Why

The brief: after 0171 the docs tell what Working, Queued and Held mean, how a braid goes back in the line and comes out, and why.

## Validation

See Verified. The screenshot is the built board on made-up data (a copy of 0171/B's `run/screenshots.mjs` with one scene).

## Docs

Each doc in BRAID.md `docs`:

- `README.md`: updated (the board bullet).
- `docs/getting-started.md`: updated (the `braid-pm` paragraph, Hold).
- `docs/cli.md`: updated (two lines; the rest was brought up by A and B).
- `docs/board.md`: updated (Held row, screenshot).
- `docs/autonomy.md`: unchanged; it names no hold or wait for a slot.
- The CLI help: updated (`hold`); `queue`, `unqueue`, `wait`, `release` checked, true.
- `docs/development.md`: unchanged.
- `docs/decisions.md` (and its history's log): updated.
- `docs/braids-format.md`: unchanged (A wrote the row items).
- `docs/roadmap.md`: updated.
- `docs/npm-distribution.md`: unchanged.

## Open

None.

For later items: none.

Needs the user: none

## Impact

- docs: the files above and the new screenshot.
- components: one sentence of `braid`'s `hold` help text.
- client communication: the README for users.

## Verified

- The gate: `npm run verify -- -Tests test/cli.test.ts,test/hold-record.test.ts,test/quiet-warnings.test.ts` exit 0: docs-gate passed (text=2684), tests 19, pass 19, fail 0, skipped 0. The picker suggested every test because `src/cli.ts` is shared; the change there is one help sentence, so I ran the help and hold tests and left the rest to CI.
- The screenshot shows both cards: opened and looked at after `npm run build`.

## Assumed or not checked

- inferred: the five-braids case is as the brief and the user's request give it; I did not look at the other project.
