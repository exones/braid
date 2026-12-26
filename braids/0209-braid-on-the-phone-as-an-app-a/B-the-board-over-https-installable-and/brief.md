---
id: '0209/B'
title: "The board over https: installable, and every question has its own address"
status: Planned
labels: ["kind:story", "tier:L", "ask:security", "ask:architecture"]
dependencies: ['0209/A']
order: 20
---

## Goal

The user can install today's board on the phone from a trusted https address inside Tailscale and open it full screen, and every question has an address of its own that opens it.

Expected size: about 450 lines in 10 files, and as many of tests.

## Start here

- 0209/A's `design.md` and report.md: the approved name and icon, and what the trial found about ports and installing.
- `src/commands/board.ts`: the two listeners, `hostOk`, the Origin check of an action (it expects `http://`), `tailnetWhenReady`; what the board service stores of its options.
- `src/board/tailnet.ts`: `whoisGate`, `tailnetHosts`; `src/board/route.ts` and `web/src/App.tsx` (the route), `web/src/Questions.tsx` (which card is open).
- `docs/board.md`: "On Tailscale", "Actions and the session token", "Run the board at login".

## Change

- **`braid board --https`**, only together with `--host`, off by default; the board service takes it too. It adds an https listener on the Tailscale address, on its own port (`--https-port <n>`, else a free one that is printed; the service keeps a fixed one, since an installed app is tied to its address). The http address stays as it is.
- **The certificate** comes from `tailscale cert` through standard output, so braid writes no key file. It is asked for again daily and swapped without closing connections (`setSecureContext` [S14]). No lifetime is fixed in the code: they get shorter from February 2027 [S9]. When it can't be had, the board runs on without https and says why in one line, with what to do.
- **The first run says**, before a certificate is asked for, that the computer's Tailscale name goes on a public list for ever, and asks for a yes (an option says it for the service).
- **The same checks as on http:** the owner by `whois`, Host, Origin (now `https://`), the request header; `open` is refused. Only the MagicDNS name is a valid Host there. A connection from this computer's own Tailscale address is refused, since the app is for the phone.
- **Installable:** a manifest, icons (also maskable) and a service worker, served with the right types. The worker keeps one small page, "Can't reach your computer: is Tailscale on?", and nothing else: no board data and no old version stays on the phone.
- **A question's address:** `#/q/<project>/<name>`. Phone and desktop open that question in the Questions panel, whatever its filters are; an answered or withdrawn one says by whom, when and with what; an unknown one says so and shows the list. Back goes to the board.
- `braid board service status` and `braid doctor` say whether https works and until when the certificate holds.
- Shared: `Listener` and `hostOk` in `src/commands/board.ts`, used by every request of both listeners; `parseHash` in `src/board/route.ts`, used by every page.

## Already decided

- The braid's brief, "Already decided"; `tailscale cert` rather than `serve`, unless 0209/A found otherwise.
- The local board's address and token rules don't change.

## Out of scope

- Any push; the new layout; removing the http address.

## Completion

- [ ] The board opens over https with a trusted certificate, and a browser offers to install it
  Proof: on this computer's demo board, from a second device or address the checks allow: the certificate is accepted with no exception, and Chrome's installability check names no problem. The try on the user's phone is the coordinator's, after the review.
- [ ] Only the owner gets in over https, with every check of the http address
  Proof: tests with a fake `whois`: another user, a tagged node, a silent `whois`, a wrong Host, an `http://` Origin, a missing header and this computer's own address each get 403; they fail when the check is taken out.
- [ ] A certificate that ends is replaced without a restart; one that can't be had leaves the rest of the board working
  Proof: tests with a fake `tailscale` that gives a second certificate, fails, hangs, and isn't installed; a connection open during the swap stays open.
- [ ] Without `--https` no certificate is ever asked for
  Proof: a test that records every `tailscale` call.
- [ ] A question's address opens it, in every state
  Proof: tests of the route and the panel: open, filtered out, folded, snoozed, answered, withdrawn, unknown, in another project; pictures at 360x804 of an open, an answered and an unknown one.
- [ ] No board data is kept on the phone
  Proof: a test of what the worker stores; the browser's storage after a visit, in report.md.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; CI runs the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Failure modes

Each has a regression test.

- The board comes back on another https port than the phone installed: the app is dead. The service refuses another port than its stored one and says so.
- The computer was renamed in Tailscale: the address changes; status and doctor say the app must be installed again.
- A service worker from an older board: it takes the new one at the next open and shows no old page.
- Tailscale starts after the board, or stops: https waits as the http address does.
