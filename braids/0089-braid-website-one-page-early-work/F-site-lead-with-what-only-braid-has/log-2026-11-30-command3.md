## 2026-11-30 11:17Z

User's addition to 0089/F (through the PM, passed on by the coordinator, 2026-11-30): the user created a Discord server, "Braid Agentic Development", and wants it on the site, inviting people to comment and give feedback. Invite https://discord.gg/mdW8j33jv (expires 2026-12-30; the user will replace it with a permanent one), so every link goes through one place: site/discord/index.html redirects to it and everything else links to discord/ (relative). On the page: "Join the Discord: tell us what works, what doesn't, what you'd want" in the footer and near the early-preview note, plus a line in Try the early preview. Site.Tests.ps1 accepts the redirect and checks the invite is only in that file. The README link is 0089/E's.

## 2026-11-30 12:23Z

gate passed at 250232b0 (npm run verify: 992 of 993 node tests, 1 skipped); draft PR next, then stop with the page as a proposal.

## 2026-11-30 14:54Z

User, silly-candle-dbpu: "A. Drop it": remove the "Already use Claude Code or T3 Code?" section; keep its point, that braid runs on top of them, not instead, and needs T3 Code, in the intro of "What braid adds to your agents".

## 2026-11-30 14:54Z

User, bright-pickle-re44: "C. 418 merged, as drafted": keep "418 pull requests merged", never "into main"; the small print says it counts every merged pull request in the repository, including each step's PR into its braid branch; date and command stay in report.md.

## 2026-11-30 14:58Z

User, rainy-dolphin-hycs: "A. Approve, go to the final PR." The rework as it stands after silly-candle-dbpu and bright-pickle-re44 (787185ff) is approved.

## 2026-11-30 15:31Z

Decided: design/source/build/site-recording.mjs needs ffmpeg with libx264 and libwebp on PATH (dependency case): a tool for a script run by hand to retake the recording; neither the gate, CI nor the page needs it.

## 2026-11-30 15:31Z

Decided: after the blocking review of PR 428 (f295fc4a), the comparison quotes https://www.conductor.build/docs as a browser gets it today (the old tagline survives only in a Markdown copy served to non-browser clients), says "a Mac app, with cloud workspaces", marks "Pick it when" as braid's view, and the nudge card says "while braid board runs". Old and new lines are in report.md under Decisions, for the user to be told.
