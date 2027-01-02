import "./support/git-pin.ts";
// The steps of a braid without strands, read from the boxes under `## Steps` of its brief (src/braids/brief.ts).
import assert from "node:assert/strict";
import { test } from "node:test";

// The built modules have no type declarations, so the path stays a plain string.
const load = (path: string): Promise<unknown> => import(path);
const { stepsOf } = (await load("../dist/braids/brief.js")) as { stepsOf: (body: string) => { text: string; done: boolean }[] };
const shown = (...lines: string[]): string[] => stepsOf(["## Goal", "", "- [ ] no step", "", ...lines].join("\r\n")).map((s) => `${s.done ? "x" : "-"} ${s.text}`);

test("each box is a step, with the indented lines right below it", () => {
  assert.deepEqual(shown("## steps", "", "- [x] The page,", "  on the phone too", "* [ ] The button", "  - [ ] its colour", "  not this", "", "  nor this", "- [X] Help", "", "## Completion", "", "- [ ] The PDF"), ["x The page, on the phone too", "- The button", "x Help"]);
});

test("a fence, a comment and the form's own place hold no step", () => {
  assert.deepEqual(shown("## Steps", "", "- [ ] <one step of the work, that leaves something working>", "<!-- - [ ] later", "- [ ] much later -->", "```", "- [ ] code", "```", "- [ ] <b>Bold</b> and real"), ["- <b>Bold</b> and real"]);
  assert.deepEqual(shown("`<!--` opens one.", "", "## Steps", "", "- [ ] Drop `<!--`", "- [ ] Drop `-->`", "", "## Notes", "", "a --> b"), ["- Drop `<!--`", "- Drop `-->`"]);
  assert.deepEqual(shown("## Steps", ""), []);
});
