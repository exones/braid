---
id: '0103'
title: "Reports that say where we are"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P11. Inbox 2026-11-21-xebx. The user: "This we can think through later", so the coordinator settles the details with the user at planning.

This covers the PM's and coordinators' output in chat and in reports, intermediate ones included: where we are, and how it's going.

- **HTML only at a milestone,** when an item finishes and the next starts. The user, 2026-11-23, after a trial in the PM thread: "reserve this just only for like coming to the next item ... not on every chat ... a nicer markdown for your normal digest could be also nice because this is easier to generate".
- **Otherwise well-formatted Markdown,** with lists and no tables of more than one column. The user: "don't use tables with more than one column because on the phone I have to scroll".
- **Unambiguous phrases:** say what kind of change was made and its state (built and merged, PR open, planned in a row, a routine, captured in the inbox), never a bare "fixed". The PM once wrote "fixed in two places" for a plan line and a planned row. The user: "your wording was imprecise", and on moving it into the skill: "can be better formulated like use unambiguous phrases".
- **Everything named is a link:** a PR, commit, file, thread, braid, inbox entry or board request. The user, 2026-11-23: "in your recaps ... like I did that, I did that. It's very often that there are no links. For example you mention a PR and there is no link, you mention a file and there is no link, etc. Which makes it less convenient to use".
- **A living page** per programme or per braid, rendered in the thread (T3 `html_render`), with Markdown where the host has no HTML.

Mostly skill changes, so the user merges them. Should fit 0092's shorter skills. This is an outline.

## Working at the end

A PM or coordinator update reads on the phone without sideways scrolling, says the exact state of each change, and links everything it names. At each milestone a rendered page shows where the programme stands.
