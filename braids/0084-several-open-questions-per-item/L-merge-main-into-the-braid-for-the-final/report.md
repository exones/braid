`origin/main` (with PR #409, the wider Questions panel) is merged into the strand with a merge commit, so the braid can open its final PR.

**Conflicts, both resolved as the braid's side with main's width:**
- `web/src/Questions.tsx`, the panel's doc comment: 624 px (main), the Requests tab on a phone and "FYIs" (braid).
- `web/src/Questions.tsx`, the panel's markup: `w-[39rem]` (main); the `phone` prop, no header on a phone and no top border there (braid). Main's "stacks under the board" look (`max-md:border-t-2`) is dropped with the stacking.
- `docs/board.md`, "The Questions panel": 624 px (main); the Requests tab on a phone and "FYIs" (braid).

**Validation:** on `braid board --demo` (a free local port, temporary home, stopped afterwards): at 1920 px the panel measures 624 px; at 390 px the Requests tab is 390 px wide, has no panel header and the page does not scroll sideways. Screenshots, under the home directory: `.braid/artifacts/agento/0084/L-desktop.png`, `.braid/artifacts/agento/0084/L-phone-requests.png`. Gate: `npm run verify` exit 0 (993 tests, 992 passed, 1 skipped).

**Docs:** `docs/board.md` as above; no other doc changed by this strand.

**Open:** nothing.

Decisions: none beyond the brief.
For later items: none
Needs the user: none
