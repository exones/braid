import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// filter.ts reads the Questions panel's constants from question-list.js, so it runs from the build like the other board tests.
/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const filter: any = await load("../dist/board/filter.js");
const { filterSearch, parseFilter, resolveProject, toggleProject } = filter;
const { parseQuestionView, questionViewSearch } = filter;
const { NO_FILTER }: any = await load("../dist/board/question-list.js");

const served = ["demo", "api", "notes"];

test("no parameter shows every project", () => {
  assert.deepEqual(parseFilter("", served), served);
  assert.deepEqual(parseFilter("?x=1", served), served);
});

test("projects= picks any number, in served order, with the older project= form accepted", () => {
  assert.deepEqual(parseFilter("?projects=api", served), ["api"]);
  assert.deepEqual(parseFilter("?projects=notes,demo", served), ["demo", "notes"]);
  assert.deepEqual(parseFilter("?project=api", served), ["api"]);
  assert.deepEqual(parseFilter("?projects=%20api%20,,api", served), ["api"]);
});

test("names that aren't served are dropped; none left means every project", () => {
  assert.deepEqual(parseFilter("?projects=api,gone", served), ["api"]);
  assert.deepEqual(parseFilter("?projects=gone", served), served);
  assert.deepEqual(parseFilter("?projects=", served), served);
});

test("the query is empty for all, and round-trips for a subset", () => {
  assert.equal(filterSearch(served, served), "");
  assert.equal(filterSearch([], served), "");
  assert.equal(filterSearch(["api"], served), "?projects=api");
  assert.equal(filterSearch(["notes", "demo"], served), "?projects=demo,notes");
  for (const sel of [["api"], ["demo", "notes"]]) {
    assert.deepEqual(parseFilter(filterSearch(sel, served), served), sel);
  }
  assert.equal(filterSearch(["my app"], ["my app", "b"]), "?projects=my%20app");
  assert.deepEqual(parseFilter("?projects=my%20app", ["my app", "b"]), ["my app"]);
});

test("toggling ticks and unticks in served order, and never empties the board", () => {
  assert.deepEqual(toggleProject(["demo", "api"], "notes", served), ["demo", "api", "notes"]);
  assert.deepEqual(toggleProject(["demo", "api"], "demo", served), ["api"]);
  assert.deepEqual(toggleProject(["notes"], "demo", served), ["demo", "notes"]);
  assert.deepEqual(toggleProject(["api"], "api", served), ["api"]);
});

test("an address names a served project, else it is unknown and nothing is fetched for it", () => {
  assert.deepEqual(resolveProject("api", ["demo"], served), { name: "api" });
  assert.deepEqual(resolveProject(null, ["api", "notes"], served), { name: "api" });
  assert.deepEqual(resolveProject(null, [], served), { name: "demo" });
  assert.deepEqual(resolveProject("gone", ["demo"], served), { unknown: "gone" });
  assert.deepEqual(resolveProject("API", ["demo"], served), { unknown: "API" });
  assert.equal(resolveProject(null, [], []), null);
  assert.deepEqual(resolveProject("api", [], []), { unknown: "api" });
});

const choices = { projects: ["demo", "api"], programmes: ["demo/working-product", "api/working-product"], braids: ["demo/0004", "demo/0003", "api/0005"] };

test("the Questions panel's view reads from the address, each filter on its own", () => {
  assert.deepEqual(parseQuestionView("", choices), { by: null, filter: NO_FILTER });
  assert.equal(parseQuestionView("?qgroup=kind", choices).by, "kind");
  assert.deepEqual(parseQuestionView("?qproject=api", choices).filter.projects, ["api"]);
  assert.deepEqual(parseQuestionView("?qprogramme=demo/working-product", choices).filter.programmes, ["demo/working-product"]);
  assert.deepEqual(parseQuestionView("?qbraid=demo/0004,api/0005", choices).filter.braids, ["demo/0004", "api/0005"]);
  assert.deepEqual(parseQuestionView("?qkind=decide,merge", choices).filter.kinds, ["decide", "merge"]);
  assert.deepEqual(parseQuestionView("?qwho=pm", choices).filter.askers, ["pm"]);
  assert.equal(parseQuestionView("?qsearch=refund", choices).filter.search, "refund");
});

test("unknown values drop from the view: a grouping, a project, a programme, a braid, a kind, an asker", () => {
  const v = parseQuestionView("?qgroup=colour&qproject=gone,api&qprogramme=demo/nope&qbraid=junk&qkind=fix,do&qwho=boss", choices);
  assert.equal(v.by, null);
  assert.deepEqual(v.filter, { ...NO_FILTER, projects: ["api"], kinds: ["do"] });
});

test("the view round-trips through the address; the default view writes nothing and other parameters stay", () => {
  const view = { by: "kind", filter: { ...NO_FILTER, programmes: ["demo/working-product"], kinds: ["decide", "do"], askers: ["pm"], search: "re fund" } };
  const query = questionViewSearch("?projects=demo,api", view);
  assert.equal(query, "?projects=demo,api&qgroup=kind&qprogramme=demo/working-product&qkind=decide,do&qwho=pm&qsearch=re+fund");
  assert.deepEqual(parseQuestionView(query, choices), view);
  assert.equal(questionViewSearch(query, { by: "owner", filter: NO_FILTER }), "?projects=demo,api");
  assert.equal(questionViewSearch("?qgroup=kind&qkind=do", { by: null, filter: NO_FILTER }), "");
});

test("a count chip's address (0166/B): the programme's filter replaces any other, the grouping and other parameters stay", () => {
  const { ownerChipSearch } = filter;
  const opened = ownerChipSearch("", { programme: "demo/working-product" });
  assert.equal(opened, "?qprogramme=demo/working-product");
  assert.deepEqual(parseQuestionView(opened, choices).filter, { ...NO_FILTER, programmes: ["demo/working-product"] });
  assert.equal(ownerChipSearch("?projects=demo&qgroup=kind&qkind=do&qbraid=demo/0004", { programme: "demo/working-product" }), "?projects=demo&qgroup=kind&qprogramme=demo/working-product");
  assert.equal(ownerChipSearch("", { braid: "demo/0004" }), "?qbraid=demo/0004");
  assert.equal(ownerChipSearch(opened, { programme: "demo/working-product" }), opened, "the chip of the open view reads as on");
});

test("the chip is on when the panel is filtered to its owner, whatever else is filtered (0166/B)", () => {
  const { viewHasOwner } = filter;
  assert.equal(viewHasOwner("?qprogramme=demo/wp", { programme: "demo/wp" }), true);
  assert.equal(viewHasOwner("?qprogramme=demo/wp&qkind=do&qsearch=x&qgroup=kind", { programme: "demo/wp" }), true);
  assert.equal(viewHasOwner("?qprogramme=demo/wp,api/wp", { programme: "api/wp" }), true);
  assert.equal(viewHasOwner("?qprogramme=api/wp", { programme: "demo/wp" }), false);
  assert.equal(viewHasOwner("", { programme: "demo/wp" }), false);
  assert.equal(viewHasOwner("?qbraid=demo/0004&qkind=do", { braid: "demo/0004" }), true);
});

test("a braid with no open request keeps its place in the view; a repeated parameter and a lower-case kind read (0166/E)", () => {
  assert.deepEqual(parseQuestionView("?qbraid=demo/0011", choices).filter.braids, ["demo/0011"]);
  assert.deepEqual(parseQuestionView("?qbraid=demo/0004&qbraid=demo/0011,demo/0011", choices).filter.braids, ["demo/0004", "demo/0011"]);
  assert.deepEqual(parseQuestionView("?qproject=api&qproject=demo", choices).filter.projects, ["demo", "api"]);
  assert.deepEqual(parseQuestionView("?qkind=fyi,DECIDE&qkind=Merge", choices).filter.kinds, ["decide", "merge", "FYI"]);
  assert.deepEqual(parseQuestionView("?qwho=PM", choices).filter.askers, ["pm"]);
});

test("a link to a row drops each filter and search that would hide it, and keeps the rest (0205/D)", async () => {
  const { unhideRowSearch } = await load("../dist/board/filter.js");
  const row = { project: "demo", owner: { programme: null, braid: "0005", title: "Search" }, act: "broke", asker: null, handle: "0005 stalled", text: "Stalled", who: "board" };
  const limit = { ...row, owner: { programme: null, braid: null, title: "codex" } };
  const keeps = "?projects=demo&qgroup=kind&qproject=demo&qbraid=demo/0005&qsearch=stall";
  assert.equal(unhideRowSearch(keeps, row), keeps, "filters that accept the row stay");
  for (const hiding of ["qproject=api", "qprogramme=demo/p", "qbraid=demo/0004", "qkind=do", "qwho=pm", "qsearch=export"]) {
    assert.equal(unhideRowSearch(`?projects=demo&qgroup=kind&${hiding}`, row), "?projects=demo&qgroup=kind", hiding);
  }
  assert.equal(unhideRowSearch("?qbraid=demo/0005&qkind=do&qsearch=stall", row), "?qbraid=demo/0005&qsearch=stall");
  assert.equal(unhideRowSearch("?qbraid=demo/0005", limit), "", "a row of no one braid");
});
