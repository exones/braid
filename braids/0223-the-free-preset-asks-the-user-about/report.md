The shipped preset `free` now sends every `security` change to the user before its merge into `main`: the row reads "never" / "always, before the merge into main", the heading says "everything but security", and a line under the table says what security covers (secrets and tokens, user rights, what a bot may merge, credentials in logs or on command lines). The other seven rows, `merge: all` and `continue: yes` are unchanged. `braid check` now warns about `data` and `outward` only for `free`.

Why: the user decided on 2026-12-31 that every security change goes to them before its merge; the shipped `free` still said to decide it alone.

The board's one-line summary of `free` on a programme card said "Decides and merges everything, into main too, and logs it"; it now reads "Merges into main too and logs its decisions; security comes to you" (same text in the demo data).

Docs updated: `docs/autonomy.md` (the section on `free`), `docs/getting-started.md`, `docs/decisions.md` (D0223.1) and its line in `docs/decisions-history.md`. No skill, `AGENTS.md`, `CLAUDE.md` or `BRAID.md` changes.

A programme on the shipped `free` gets the new row with the next install; a project's own preset file keeps its text.

Decisions: also changed the board's summary of `free` and the demo data, because they would otherwise be untrue.
For later items: none
Needs the user: none

## Impact

- components: the shipped preset `free` (`src/braids/presets.ts`) and its summary on the board's programme card (`src/board/autonomy.ts`, `src/board/demo.ts`). `rg "SHIPPED_PRESETS|SHIPPED_SUMMARY|delegatedGuarded" src test web`: the readers are `braids/autonomy.ts`, `braids/check.ts`, `commands/autonomy.ts`, `commands/programme.ts`, `board/autonomy.ts` and `test/autonomy.test.ts`; they use names and parsed rows, whose shape is unchanged.
- docs: what `free` decides.
- client communication: agents on the shipped `free` bring security changes to the user from the next install.

## Verified

- On today's preset the two tests fail for `security` only (4 pass, 3 fail): log, Measured, 2026-12-31.
- `free` differs only in the `security` row among its rows, and `braid check` lists `data, outward` for it: `npm run build`, then `node --test test/autonomy.test.ts`: tests 7, pass 7, fail 0.
- The built CLI prints the new text: `node dist/cli.js autonomy free`; `node dist/cli.js check` warns `preset free lets the agents decide data, outward`.
- Gate: `braid gate` (`npm run typecheck`) exit 0.

## Assumed or not checked

- inferred: the board's card shows the new summary; it is a string constant and the board wasn't started.
