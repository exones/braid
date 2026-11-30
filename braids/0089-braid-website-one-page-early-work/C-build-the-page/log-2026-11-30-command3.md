## 2026-11-30 01:41Z

Decided: Cascadia Code ships as the unmodified upstream file (Cascadia Code 2407.24, woff2/static/CascadiaCode-Regular.woff2, SHA-256 55e460d6c9345a4769ed28fc9f01ecc2160a10e95080523f3d340a0d208288c8), not the subset. Its licence says "with Reserved Font Name Cascadia Code"; OFL 1.1 defines a Modified Version as any derivative made by deleting components or changing formats, and condition 3 bars a Modified Version from using the name. It is 152 KB against the fonts line of 100 KB in the skeleton budget; the 80 KB line for GSAP is unused, and the whole site is 567 KB of 850 KB. Poppins declares no reserved name, so its latin subsets stay. The mockups use the same upstream file now; their subset is removed.

## 2026-11-30 01:41Z

Decided: the site check also runs in the quick gate (npm run verify), not only in verify:full, because the brief asks for the suite to be run by the gate and BRAID.md names npm run verify. So the quick gate now needs Pester, which docs/development.md already lists as a requirement.

## 2026-11-30 01:41Z

Decided: .github/FUNDING.yml has github: and ko_fi: with empty values and a comment saying what goes there. A made-up username could belong to somebody, and GitHub would link a Sponsor button to it once the file is on main.

## 2026-11-30 01:41Z

Decided: all crops are retaken as WebP by design/source/build/site-crops.mjs (267 KB of the 300 KB for pictures), with the mockup README edits; the stalled card reads "for 24m". "You choose who merges." is kept. The site turns off code ligatures, so commands read as typed.
