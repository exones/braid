## 2026-12-17 13:02Z

Found: of the four small rows, the Done lane filter overflow (2026-12-16-cruc) is already fixed by 3ea69632 (0169, flex-wrap on the filter); measured on the demo board at 1900 px: lane right edge 1259 px, the widest button ends at 1242 px (Dropped wraps to a second row). A board Hold writes by: coordinator, who: user, thread "" (holdRecord); by is limited to coordinator|pm|board so older CLIs keep reading it, so changing it is a record-format change.

## 2026-12-17 13:02Z

Decided: 2026-12-16-k4ho is fixed in what is shown only (braid status says "set on the board", the details box drops the empty thread); the stored record keeps by as it is, since a new value would break older readers and every reader already names the holder from who.

## 2026-12-17 13:02Z

Decided: in the mockups and in the build, To backlog on a started held braid moves it to Not started (Backlog): braid backlog will accept a braid that is held (release, out of the line, backlog event) and keep refusing a started braid that is not held. Its branch, PRs and strand statuses stay; a backlog event overrides the braid status (statusOf, src/braids/lifecycle.ts).

## 2026-12-17 13:02Z checkpoint

checkpoint: the small fixes are committed; mockups of the three controls are in mockups/; the throwaway patch is in the artifacts folder (mockup.patch), not in the branch. Next: the PM verdict, then build a6up, cimn, x4vc, run the gate and open the PR.

## 2026-12-17 15:07Z

Decided: On the three controls I chose what the mockups did not show: To backlog sends the threads a "Backlog from the user" text instead of a Go; Queue puts a braid at the end of the line (Go would put it at the front); a braid Hold all also holds, a plan-only hold and, for To backlog, a limit pause under the hold are refused with nothing changed; Back to the queue, Undo drop and Plan it are icon-only on a phone too, so no card mixes icons and words. All reversible in the page or the texts.

## 2026-12-17 15:07Z

Found: `braids.test.ts` "usage errors exit 1" fails in a local checkout, base 3702ae34 too (measured on a clean worktree): the fixture folder has no .git of its own, so `braid view 0009` there answers with this repository's braid 0009.
