# A braid brief

An item is a braid (`0012`) or one of its strands (`0012/A`): a folder under `braids/` with a `brief.md` (front matter, then the brief), an optional `report.md` and one log file per thread. Who creates, owns and finishes an item is in [the workflow](../references/workflow.md). The template below is the format; `braid check` validates it.

## Fields

- `status`: `Backlog`, `Planned`, `Working`, `Done` or `Dropped` (workflow, "Items are braids"); `braid new` writes `Planned` (`--status Backlog` for an outline). Change it only with `braid edit <id> --status`, `braid backlog` or `braid drop`, never by hand.
- `labels`: `kind:story|task|spike` and `tier:S|M|L` (workflow, "Tiers"), plus `ui` for new or noticeably changed user-facing UI, `experiment` for an item whose proof is a comparison or measurement (its worker and reviewer load braid-experimenter), and `ask:<key>` for each [stop case](../references/stop-cases.md) the plan already shows.
- `dependencies`: real prerequisites only. `order`: run order among a braid's strands, 10, 20, 30, so one can slot in between.
- `related`: braids only; set as the skill's "Plan" step 3 says. Each link also gets a line under "Already decided".
- `autonomy`: braids only, and only at the user's request: the preset the braid runs on (`braid new|edit --autonomy <name>`); without it the project default applies. Its exceptions go in a `## Autonomy` section of free text.
- `delivery`: leave the default `epic`; the strands of a braid merge into its branch, then one PR into `main`.

## Create

```sh
# coordinator, on a branch it holds; each prints the id and folder
braid new 'Title' --labels 'kind:story,tier:M' --dep 0003 --related 0025
braid strand new 0012 'Title' --labels 'kind:task,tier:S' --order 10
# then write the body below into the printed folder's brief.md, under the front matter
```

```markdown
## Goal

<one to three sentences: the outcome and who it is for; for a spike the question, the time box and the decision it feeds>

Expected size: about <N> lines in <K> files.

For a spike, or a story that includes research, add under Change: look at <how wide: how many sources, of which kinds>, read each one rather than its title, record each in `sources.md` in the item folder in the [braid-researcher](../../braid-researcher/SKILL.md) source line format, and cite source ids (`[S1]`) for claims in `report.md`; name that file in Completion.

## Start here

- `<path>`: <what to look at and why, in reading order; context, not a plan: the worker writes the plan>

## Change

- `<path>`: <what to add or change>
- Shared: `<function, file or setting>`, used by <its users outside the item> (only when the item changes code others use)

## Already decided

- <a fact or choice; settled, not to be re-investigated>
- Related to <id> (<title>, on `<branch>`): <what is shared>; <how the two stay apart: order, which merges first>.

## Out of scope

- <what not to touch or build>

## Completion

Each box is done and how it will be proved. A claim about state is measured (the command and its output in the log, or under report.md's `## Verified`) or written as `assumed:`/`inferred:`; a measured claim beats an inferred one. Before a run or experiment that proves, measures or compares, the setup is checked in a readiness table (expected next to live); both sides of a comparison have matching readiness tables, or no verdict. A check can be wrong too: it ran, its counts are plausible, and it fails on a known bad case.

Every box (a line `- [ ] ` or `- [x] `) is followed directly by a line indented two spaces that starts with `Proof:`, then the proof in plain words. For simple code it is one line ("the gate and the non-regression tests pass; new test X fails before the change and passes after"), with no readiness table. A full proof design, on further lines indented two spaces and never as checkboxes, only for:
- a comparison or measurement: what is held equal (data and size, starting state, machine and storage, build settings and limits, number of runs with the spread) and what is measured and how;
- a claim about a setup or environment, or behaviour the gate can't show: which run on which setup shows it, and the known bad case it would catch;
- a spike: the question, the candidate answers, and the finding that decides between them.

Only what the worker can do and prove; none for the reviewer, coordinator or user. A goal's own brief has no worker: its boxes cover the whole, and the coordinator ticks them at "Finish". The docs box goes where `docs.update` in `BRAID.md` calls for it: every brief with `strand` or `both`, a story and the docs strand with `braid` (the default), none with `on-demand`.

- [ ] <first testable outcome>
  Proof: <what shows it holds, on what setup; what result would fail it>
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] Research items only: `sources.md` in the item folder (per source: id, link, version, access date, how it was read (whole, part, search result only), what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
```

## Work on it

```sh
# worker, on its item's branch
braid brief 0012/A Plan --file -              # the plan, before coding; or edit brief.md
'Found: the parser drops a trailing comment line; the old reader did the same, so the writer keeps it explicitly.' | braid log 0012/A --thread <your thread id> --file -
                                              # one labelled entry (braid-worker, "The log"); staged, not committed: commit it with your next real commit
braid report 0012/A --file <path>             # or write report.md directly (template below)
# tick the Completion boxes you proved; no CI box: braid accept checks CI

# coordinator, on plan/ or the braid branch, for items that haven't started
braid edit 0012/B --dep 0012/A --order 20     # --dep and --labels replace the list: repeat the others; `none` clears one

# coordinator: accept an item; <link>: the review comment; never commits on the PR's branch
braid accept 0012/A --review <link> --thread <your thread id> --log -
                                              # strand merged: on the braid branch; pulls, commits the log entry, pushes
braid accept 0012/A --head <reviewed sha> --review <link> --thread <your thread id> --merge --log -
                                              # strand on request: merges that head first; --preset: a merge under the braid's preset
braid accept 0013 --head <reviewed sha> --review <link> --thread <your thread id>
                                              # story or final PR: checks, before the handover

# the braid's log entry, on standard input of a strand's braid accept: the one fixed-format exception to the log rule
'0012/A merged: PR #41, abc1234. Done: <short report>. For later items: <notes for later strands, and the ids of the leftovers captured, or none>. Plan changes: <since the last entry, and why, or none>. User decided: <or none>.'

# pass log and report text on standard input (--file -, --log -) whenever it may hold quotes:
# on Windows the braid.cmd shim splits an argument that holds a quoted phrase
```

`report.md`:

```markdown
<what changed, why, validation, anything open>

Decisions: <the user's answers (`braid decisions`), then your own, or none>
For later items: <for later strands: changed names or interfaces, deviations from the plan, new decisions; then gaps for a later item, each self-contained (what, where, why); or none>
Needs the user: <none, or per stop case `<key>: <what it is about, then what is needed>`>

## Impact

- <area>: <what exactly; a shared piece with its other readers and writers and the search that found them>, or the single line `no impact outside its own code` (rules: braid-worker)

## Verified

- <claim>: <where the proof is: a log entry by its label and date, a file under the item's `run/` folder, a CI check, or a command and its output>

## Assumed or not checked

- <assumed: or inferred: the claim, and why it wasn't measured>
```

The two headings are exact text (`## Verified`, `## Assumed or not checked`). With nothing unmeasured, the second holds the single line `none` (no bullet).

## Read

```sh
braid list                 # every braid and its strands: id, status, order, title
braid view 0012/A          # fields, folder, report, logs and the brief
braid check                # after any direct edit of brief.md or report.md, and after a merge conflict in braids/; must print `braids OK`
```
