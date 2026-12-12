---
id: '0156'
title: "braid resume delivers its go to every thread or says which it couldn't"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0080']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane. The user, 2026-12-12, on leftover 2026-12-12-8pdb: "Investigate and fast lane it."

What happened (reported by another project's PM, braid 0.2.0, Windows): about 15:55Z, `braid resume 0026` couldn't send the go text to the 0026/A worker thread, a delegated child of the 0026 coordinator: the `t3 thread send` failed. The worker resumed anyway (nothing lost), but the failure showed only in the command's output, which the user never saw.

First, investigate (and write it in report.md): how `braid resume` delivers its go (src/commands/resume.ts, src/board/deliver.ts, `t3 thread send` on standard input), why a send to a delegated child thread can fail (a finished child? an id form T3 doesn't accept for `thread send`, such as the `thread:delegated-task:…` prefix? a busy thread answering `queued`, which src/board/notices.ts treats as not delivered? a T3 error), and reproduce it with a fake `t3` or a real child thread if safe. Don't guess: name the cause you proved.

After this story:
1. The real cause is fixed, so a go to a delegated child (and to any thread resume targets) is delivered, or queued in a way that counts as delivered when T3 will run it.
2. A send that still fails is retried once; if it fails again, resume sends the go to the item's coordinator instead (naming the thread it couldn't reach), and the failure becomes visible: on the board (a notice or an FYI request to whoever ran the resume: the PM or the user) as well as in the command output, with a non-zero exit only if no thread got the go.
3. The same delivery path is used wherever braid sends a hold or go (hold, resume, the board's own resume), so they behave alike.

## Already decided

- No new channel: `t3 thread send` (or what deliver.ts already uses) stays the transport; the fallback is the coordinator thread.
- Requests are public: the board notice names braid ids and thread ids only, no local paths or host names.
- Docs: `docs/cli.md` (resume) and a decision row in `docs/decisions.md`.

## Completion

- [x] The cause is found and named, with how it was shown
  Proof: report.md "Cause" section with the reproduction.
- [x] resume delivers to a delegated child thread, or retries and falls back to the coordinator, and shows the failure on the board
  Proof: tests with a fake t3 (success, queued, failure then success, failure twice), failing on the old code.
- [x] Docs and decisions say so
  Proof: the diff in the PR.
- [x] report.md written: what changed, Verified, Assumed or not checked
  Proof: report.md in the PR, with ## Verified and ## Assumed or not checked.

## Plan

Reproduce with a fake t3.cmd and a real throwaway delegated child; fix `sendGo` (the one path of resume, Go and Go all): coordinator fallback naming the unreached thread, an FYI request, exit 1 only when no thread got the go; tests with a fake t3; docs.
