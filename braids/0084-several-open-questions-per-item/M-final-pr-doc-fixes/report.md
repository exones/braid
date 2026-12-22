The docs findings of the review of PR #412 are fixed, so the braid's docs box holds. Wording only, in docs and comments; no behaviour changed.

**Blocking findings**
- The fixed reasons of a delivery mark now include `recorded in that thread`, kept apart from the failure reasons: `docs/braids-format.md`, `docs/board.md`, the comment on `REASONS` in `src/braids/requests.ts`.
- `docs/board.md`: a request's push sequence ID is `braid-<repo>-<id>-<code>`, as `sequenceOf` builds it.

**Suggestions, all four taken**
- `src/commands/board.ts`: the action log's comment now says a refusal's words are logged as they are, and that one for a closed request quotes its recorded answer or reason. The log itself is unchanged. `docs/board.md` said the same thing about the log's lines and now matches the comment (review of #413).
- `docs/decisions.md` D118: "Look and FYI (named FYI since D128)", keeping the record of its time.
- `src/commands/coordinate.ts`: dropped "The card shows one per asker".
- `web/src/Questions.tsx`: "FYIs left out".

**Stale line:** 0084/K's `report.md` no longer claims a changed row mark (it was removed).

**Validation:** `npm run verify` exit 0: 993 tests, 992 passed, 1 skipped, about 12 minutes, run at the first commit; the later change is to `docs/board.md` and this report only. `braid check` OK.

**Docs:** `docs/board.md`, `docs/braids-format.md`, `docs/decisions.md`.

**Open:** the braid's `report.md` still lists the two stale wording lines under "Anything open"; both are fixed here, and that file is the coordinator's.

Decisions: D118 gets a parenthesis rather than a rename, so the decision reads as it was approved.
For later items: the action log (standard error only) can quote a closed request's answer through a refusal; a behaviour change if that should stop.
Needs the user: none
