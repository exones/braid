`skeleton.md` is a proposal for the user's review (round 1 of the converge loop): five logline wordings (L1 recommended), the six sections with draft copy, the install command as it is today, five storyboards and the note on building the animations. Nothing of the site is made.

Why: the braid's order is skeleton, then mockups, then the page, each approved before the next.

Where the copy is narrower than the approved outline, so that it stays true:

- "Stopping everything at once": a hold covers one braid or everything one programme manager runs; `main` has no button that holds every project. Running agents are stopped only when the board is signed in to T3 Code.
- Usage limits pause only while `braid board` runs, and only for providers whose usage T3 Code reports.
- "The user decides what reaches `main`": by default every merge is the user's, and a preset the user chooses can let braid merge more.
- The phone needs Tailscale, and pushes need ntfy.

Validation: claims checked against `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md` and `docs/cli.md`; `npm run verify` passed on Windows (993 tests: 992 pass, 0 fail, 1 skipped; the tests alone took about 33 min).

Docs: none affected (the skeleton changes no behaviour; the site's docs are 0089/E).

Open: the user's verdicts; the Completion box for them stays unticked. The questions are at the end of `skeleton.md`.

Decisions: narrowed the "stop everything" card as above (put to the user too); five wordings rather than three, so there is a short and a punchy one.
For later items: C needs the user's answer on the inline script before building; the traced logo SVGs in `design/` are 50 to 80 KB each, which matters for the weight budget.
Needs the user: scope: this is the website skeleton to review before any mockup: the logline wording, whether the page may hold a small inline script beside HTML, CSS and SVG, whether the narrower "stop everything" wording is right, and whether the structure, copy and storyboards stand.
