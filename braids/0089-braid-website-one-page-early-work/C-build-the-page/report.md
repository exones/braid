# 0089/C: the page

Context: the braid website, built from the mockups the user approved (polite-forest-v8ip) with the answers after them. Open `site/index.html` from a checkout to see it; nothing is published.

## What changed

- `site/`: `index.html` (the approved `page.html`: same layout and copy, the horizontal logo inline once and reused in the footer), `style.css`, `site.js` (the only script: the theme switch, and starting a moving crop when it scrolls into view), `.nojekyll`, `img/` (the crops as WebP and two favicons) and `fonts/` with their licence texts.
- Two moving crops in CSS keyframes (the push: 2 s and 4 s; the question: 2, 3 and 3 s). Pause is a checkbox drawn as a button, so it works without script. With reduced motion and in print each is a still (its second frame), with no dots or button.
- `design/source/build/site-crops.mjs` retakes the pictures from `braid board --demo` in a temporary home (`npm run build`, then `node design/source/build/site-crops.mjs`). `browser.mjs`, the Chrome or Edge lookup, moved out of `render.mjs` so both use it.
- `test/pester/Site.Tests.ps1`: references resolve with case, nothing loads from another host, only `site.js`, a `prefers-reduced-motion` rule, licence texts, the unmodified Cascadia file, 850 KB; and one broken copy per rule that must be found. `scripts/Verify.ps1` runs it in the quick gate too.
- `.github/FUNDING.yml` with empty `github:` and `ko_fi:`; on the page the two donation buttons are dashed, read "(coming soon)", are not links, and have a comment.
- Mockups: the Cascadia subset is removed and `ledger.css` uses the site's upstream file.

## Differences from the approved mockups

No copy or layout change. What a visitor could notice:

- The pictures are new takes of the same demo cards (times and dates differ). The stalled card reads "for 24m", not "for 14m": a real board shows a stall no sooner than 20 minutes.
- Commands are set without code ligatures, so `--demo` reads as typed.
- Without script the loops run (the mockup stacked all frames), as the mockup README's "For the build" says.
- The push drops in, as `frames.html` describes, rather than appearing at once.

## Fonts and their licences

- Cascadia Code: `cascadia-code-OFL.txt` (upstream, v2407.24) says "Copyright (c) 2019 - Present, Microsoft Corporation, with Reserved Font Name Cascadia Code." OFL 1.1 defines a "Modified Version" as "any derivative made by adding to, deleting, or substituting -- in part or in whole -- any of the components of the Original Version, by changing formats or by porting the Font Software to a new environment", and condition 3 says "No Modified Version of the Font Software may use the Reserved Font Name(s) unless explicit written permission is granted". A latin subset deletes components, so the subset is gone: the site ships `woff2/static/CascadiaCode-Regular.woff2` from the upstream release `CascadiaCode-2407.24.zip` byte for byte (SHA-256 `55e460d6…88c8`, checked by the test).
- Poppins: `poppins-OFL.txt` ("Copyright 2020 The Poppins Project Authors") declares no Reserved Font Name, so the latin subsets stay.
- The Cascadia text differs from upstream's only in one trailing space, which the docs gate refuses.

## Weight

567 KB for the whole folder, of the 850 KB budget: HTML, CSS and script 106 KB (the logo's 78 KB included), favicons 9 KB, pictures 267 KB of 300, fonts 176 KB, licence texts 9 KB. The fonts are over their own 100 KB line, because of the unmodified Cascadia file; the 80 KB line for GSAP is unused.

## Validation

- Gate (`braid gate`, Windows): passed; docs gate, the site suite 15/15, typecheck, build, 993 tests: 992 passed, 1 skipped, none failed (the tests took 14 minutes). `verify:full` is left to CI.
- Headless Chrome from `file://`, 1280 and 375 px, light and dark, with and without reduced motion: no horizontal scroll, no broken image, all four fonts loaded, only files in `site/` requested.
- Behaviour, same browser: loops wait on their first frame until in view, then run; Pause holds a loop and the space bar toggles it; the theme choice survives a reload and overrides the system setting both ways; with storage blocked the page follows the system and the switch still works for that visit; with script off the switch is hidden, the system setting applies and the loops run; reduced motion and print show the stills.
- `render.mjs` run on a temporary copy of `design/` after the browser lookup moved.
- Not checked: Firefox and Safari. The colours use `light-dark()` and Pause uses `:has()`, as the mockups did for colours; both need browsers from about 2024.

Screenshots, in `~/.braid/artifacts/braid/0089/C/`: `desktop-light.png`, `desktop-dark.png`, `phone-light.png`, `phone-dark.png`, and the same four with `-reduced` (reduced motion). In the four without it, each loop is pinned to its second frame.

## Docs

`docs/development.md` (the quick gate now runs the site check and so needs Pester), `design/README.md` (the new script) and `design/site-mockups/README.md` (fonts, how the pictures are retaken). The public docs are unaffected; pointing the README to the site is 0089/E.

## Open

Nothing for this strand.

Decisions: the user's answers (`braid decisions 0089`): polite-forest-v8ip, sleepy-magnet-i08y A, green-forest-675k A, windy-lion-8zl1 B, ancient-kitten-0coy. Mine, logged: Cascadia Code unmodified; the site check also in the quick gate; empty FUNDING.yml values (a made-up name could be somebody's account); all crops retaken as WebP; "You choose who merges." kept; no code ligatures.

For later items:

- 0089/D: `site/` is the whole Pages root (`.nojekyll` is there; all paths are relative, so `/braid/` works).
- 0089/E: preview is opening `site/index.html`; retake the pictures with `site-crops.mjs`; the decision record should hold the font choice; once the donation accounts exist, fill in `.github/FUNDING.yml` and make the two buttons links.
- After 0086 merges: run `site-crops.mjs` and check `lanes`, `limit-card`, `requests` and `review`; the script fails if a card it looks for is gone, and the picture sizes in `index.html` need updating if they change.
- Gap: the page has not been opened in Firefox or Safari (`site/`, before it goes public). Firefox may refuse fonts from a subfolder when a page is opened from disk, falling back to system fonts; served from Pages that does not apply.

Needs the user: none.
