// ls-remote and fetch of braid-requests against origin, five repeats (0152/J). Run in a checkout with an origin: node net.mjs
import { spawnSync } from "node:child_process";
const t = (a) => {
  const s = performance.now();
  const r = spawnSync("git", a, { encoding: "utf8" });
  return `${Math.round(performance.now() - s)}ms/${r.status}`;
};
for (let i = 0; i < 5; i++) {
  console.log("ls-remote", t(["ls-remote", "--exit-code", "origin", "refs/heads/braid-requests"]), "fetch", t(["fetch", "--quiet", "--no-tags", "origin", "+refs/heads/braid-requests:refs/remotes/origin/braid-requests"]), "rev-parse", t(["rev-parse", "HEAD"]));
}
