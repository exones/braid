# The form of a brief and a report

`braid take --new` writes the brief's form into `brief.md`, `braid request-review` names what the report lacks, and `braid check` checks both. Older briefs with other sections stay valid. The front matter belongs to the commands; its fields are in [the braids format](https://github.com/exones/braid/blob/main/docs/braids-format.md).

`brief.md`, a page at most, for someone who wasn't there:

```markdown
## Goal

<what the user gets and why, in one to three sentences>

## Already decided

- <what, and by whom>

## Out of scope

- <what is left out on purpose>

## Plan

<the parts it touches, what others also use of them, the order of work>
Expected size: about <number> lines.

## Completion

- [ ] <something the user gets, that can be tried>
  Proof: <how it will be shown to work>
```

Two to five boxes, each followed directly by its `Proof:` line. A wish from elsewhere adds `From: <link>`, one line each.

**Proof follows the harm.** Normal use and each risky path, once; every combination only where money or data can be lost, and there one of each kind.

`report.md`:

```markdown
<what the user has now, in a few sentences>

Decisions: <the user's answers, then your own, one line each>

## Impact

- <what else this touches or changes for others, or: no impact outside its own code>

## Verified

- <claim>: <what you ran and saw>

## Assumed or not checked

- <claim, and why it wasn't checked, or: none>
```
