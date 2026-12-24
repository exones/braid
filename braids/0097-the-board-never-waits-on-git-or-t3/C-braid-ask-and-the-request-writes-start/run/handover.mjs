// `braid handover` with a stand-in for gh (the scratch clone has no GitHub): one open, green PR for the item's branch.
// git processes are counted by GIT_TRACE2_EVENT as for the other commands; gh's own git calls are not among them.
import { pathToFileURL } from "node:url";
import { join } from "node:path";
const [cli, repo, branch, head, thread, context] = process.argv.slice(2);
const { handoverCommand } = await import(pathToFileURL(join(cli, "dist/commands/requests.js")).href);
const checks = ["verify (ubuntu-latest)", "verify (windows-latest)"].map((name) => ({ name, status: "COMPLETED", conclusion: "SUCCESS" }));
const pr = { number: 1, url: "https://example.invalid/pr/1", state: "OPEN", headRefName: branch, headRefOid: head, baseRefName: "braid/0097-the-board-never-waits-on-git-or-t3", mergedAt: null, mergeable: "MERGEABLE", statusCheckRollup: checks };
const gh = (_root, args) => ({ status: 0, stdout: JSON.stringify(args[1] === "list" ? [pr] : pr), stderr: "", error: undefined });
process.stdout.write(await handoverCommand(repo, ["0097/C", "--head", head, "--thread", thread, "--context-file", context], { gh }));
