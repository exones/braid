Everything the user reads now calls a `look` request "FYI". The stored kind stays `look`.

**Changed**
- Board: the eye mark's tooltip, the need box's act word, the Questions panel's folded group ("FYI") and row mark, the Requests tabs, and so the phone's Requests view.
- CLI: `braid ask --kind fyi` opens the stored kind `look`; `--kind look` still works. The act word is `FYI` (`braid requests`, pushes), and `braid requests`, `braid status`, refusals and `braid --help` say FYI.
- `src/board/question-list.ts` is the one place with the word: `FYI`, and `kindWord`, which maps a stored kind; `actOf`, the tooltip and the group label use them.
- `braid accept`, `braid start` and a programme's "The PM is handling" list say FYI too (review of 48d5fc4e).
- An opened FYI row has only its act pill; the second, dark mark is gone.

**Why:** the user's decision (jolly-dolphin-g57o, A): say FYI, not Look. Recorded as D128.

**Validation:** tests for `--kind fyi` and `--kind look` storing the same kind, the tooltip, the group label and the act word. Gate: `npm run verify` exit 0 (993 tests, 992 passed, 1 skipped; about 11 min). Screenshots on `braid board --demo` (stopped afterwards), under `.braid/artifacts/agento/0084/` in the home directory: `K-board-mark.png`, `K-panel-folded.png`, `K-panel-open.png`, `K-acknowledge-card.png`, `K-phone-requests.png`.

**Docs:** `docs/board.md`, `docs/cli.md`, `docs/braids-format.md`, `docs/getting-started.md`, `docs/decisions.md` (D128), `docs/roadmap.md`, `README.md`, the CLI help.

**Open:** older text in `docs/decisions.md` still says `look`, as the record of its time.

Decisions: jolly-dolphin-g57o: say FYI, not Look. Mine: the act word is `FYI` in capitals, also in CLI output and pushes.
For later items: the act word of a `look` request is now `FYI` (`Act` in `src/braids/requests.ts`). Skill text was left unchanged, as decided; where it says `look`, that spelling still works.
Needs the user: none
