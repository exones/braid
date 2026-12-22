// Time-travel reads of the repository: every function takes the decision's time and returns only what existed before it.
import { git } from "./records.mjs";

const iso = (ts) => new Date(ts).toISOString().replace(/\.\d+Z$/, "Z");

export function makeGit({ cwd, mainRef = "origin/main", pmRef = "origin/pm/autonomous-dev-machine" }) {
  const cache = new Map();
  const memo = (k, f) => (cache.has(k) ? cache.get(k) : (cache.set(k, f()), cache.get(k)));
  const g = (args, o = {}) => git(args, { cwd, allowFail: true, ...o });

  /** the newest commit of `ref` strictly before ts (committer date), with its date */
  function commitBefore(ref, ts) {
    const out = g(["log", "-1", "--format=%H %cI", `--until=${iso(ts)}`, ref]);
    if (!out?.trim()) return null;
    const [sha, date] = out.trim().split(" ");
    return { sha, date };
  }

  /** the newest commit on any ref before ts that touched the pathspec, with the matched files */
  function lastTouch(spec, ts, extra = []) {
    return memo(`touch:${spec}:${iso(ts)}`, () => {
      const out = g(["log", "--all", "-1", "--name-only", "--format=%H %cI", `--until=${iso(ts)}`, "--", spec, ...extra]);
      if (!out?.trim()) return null;
      const [head, ...files] = out.trim().split("\n").filter(Boolean);
      const [sha, date] = head.split(" ");
      return { sha, date, files };
    });
  }

  const show = (sha, path) => memo(`show:${sha}:${path}`, () => g(["show", `${sha}:${path}`]));
  const exists = (sha) => g(["cat-file", "-e", `${sha}^{commit}`]) !== null;
  const commitDate = (sha) => g(["log", "-1", "--format=%cI", sha])?.trim() || null;
  const tree = (sha) => memo(`tree:${sha}`, () => (g(["ls-tree", "-r", "--name-only", sha, "braids/"]) ?? "").split("\n").filter(Boolean));

  function itemParts(item) {
    const [braid, strand] = String(item).split("/");
    return /^\d{4}$/.test(braid) ? { braid, strand } : null;
  }

  /** the item's brief as it was before ts: { sha, date, path, text } or null */
  function briefAt(item, ts) {
    const p = itemParts(item);
    if (!p) return null;
    const spec = p.strand ? `:(glob)braids/${p.braid}-*/${p.strand}-*/brief.md` : `:(glob)braids/${p.braid}-*/brief.md`;
    const t = lastTouch(spec, ts);
    if (!t) return null;
    const path = t.files.find((f) => f.endsWith("brief.md"));
    const text = path ? show(t.sha, path) : null;
    return text ? { sha: t.sha, date: t.date, path, text } : null;
  }

  /** the braid-level brief (for the policy lines) of an item */
  const braidBriefAt = (item, ts) => { const p = itemParts(item); return p ? briefAt(p.braid, ts) : null; };

  /** the Decided: entries of the item's braid logs before ts, newest last */
  function decidedAt(item, ts) {
    const p = itemParts(item);
    if (!p) return [];
    const c = lastTouch(`:(glob)braids/${p.braid}-*/**/log-*.md`, ts);
    if (!c) return [];
    const out = [];
    for (const path of tree(c.sha).filter((f) => f.startsWith(`braids/${p.braid}-`) && /\/log-[^/]*\.md$/.test(f))) {
      const text = show(c.sha, path);
      if (!text) continue;
      const parts = text.replace(/\r\n?/g, "\n").split(/^## (\d{4}-\d{2}-\d{2} \d{2}:\d{2})Z(?: checkpoint)?[ \t]*$/m);
      for (let i = 1; i + 1 < parts.length; i += 2) {
        const body = parts[i + 1].trim();
        if (body.startsWith("Decided:") && new Date(`${parts[i].replace(" ", "T")}:00Z`) < new Date(ts)) {
          out.push({ at: `${parts[i].replace(" ", "T")}:00Z`, path, text: body.replace(/\s+/g, " ") });
        }
      }
    }
    return out.sort((a, b) => a.at.localeCompare(b.at));
  }

  return { commitBefore, lastTouch, show, exists, commitDate, briefAt, braidBriefAt, decidedAt, itemParts, mainRef, pmRef, g, cwd };
}
