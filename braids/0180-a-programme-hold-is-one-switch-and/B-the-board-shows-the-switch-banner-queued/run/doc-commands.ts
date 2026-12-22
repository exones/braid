// 0180/B: the commands the docs quote, run on a scratch repository with a remote (the test fixtures' world), output to doc-commands.txt.
// Run from the repository root after npm run build: node braids/0180-…/B-…/run/doc-commands.ts
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { git, world } from "../../../../test/support/done-fixtures.ts";

const CLI = fileURLToPath(new URL("../../../../dist/cli.js", import.meta.url));
const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const home = mkdtempSync(join(tmpdir(), "braid-0180b-home-"));
const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "Roaming"), LOCALAPPDATA: join(home, "Local"), XDG_CONFIG_HOME: join(home, ".config") };
const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
const w = world();
const braids: Record<string, string> = { "0012": "Planned", "0013": "Planned", "0014": "Planned" };
for (const [n, s] of Object.entries(braids)) {
  put(w.root, `braids/${n}-b/brief.md`, brief(n, s));
}
git(w.root, "add", "-A");
git(w.root, "commit", "-q", "-m", "more braids");
const pm = join(dirname(w.root), "pm-demo");
git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
const rows = Object.keys(braids).map((n, i) => `  - P${i + 1} | ${n} | T ${n} | planned`);
put(pm, "pm/demo.md", ["---", "programme: demo", "title: Demo", "goal: G", `thread: ${PM}`, "limit: 2", "state: running", "rows:", ...rows, "queue:", "  - 0012", "  - 0013", "  - 0014", "---", "", "# Demo", ""].join("\n"));
git(pm, "add", "-A");
git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
git(pm, "push", "-q", "-u", "origin", "pm/demo");
git(w.root, "worktree", "remove", "--force", pm);

const out: string[] = [];
const run = (...args: string[]) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: w.root, encoding: "utf8", env });
  out.push(`$ braid ${args.map((a) => (a.includes(" ") ? `"${a}"` : a)).join(" ")}`, `exit ${r.status}`, r.stdout.trimEnd(), r.stderr.trimEnd(), "");
};
run("queue", "--programme", "demo");
run("hold", "--programme", "demo", "usage pause", "--thread", PM);
run("queue", "--programme", "demo");
run("release", "0013");
run("release", "0013", "--only");
run("queue", "--take", "--programme", "demo");
run("hold", "--programme", "demo", "usage pause", "--thread", PM);
run("release", "--programme", "demo", "--first", "0014");
run("queue", "--programme", "demo");
writeFileSync(fileURLToPath(new URL("doc-commands.txt", import.meta.url)), out.join("\n").replaceAll(w.root, "<repo>").replaceAll(home, "<home>"));
