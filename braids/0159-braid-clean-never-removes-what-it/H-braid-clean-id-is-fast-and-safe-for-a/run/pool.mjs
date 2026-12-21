import { CheckPool } from "./dist-new/braids/worktree-checks.js";
const root = "C:/code/everix4";
const wts = ["809dcc4b-9ca4c824992d4a3b","d87cdb6f-198dfcf7884385fe","0d820681-f116e2b3bbf4d349","5cbe1d8a-f9c96a8128a59dc1","b7c9b716-cb48d6ca76550d9f","9aef406e-e426ba2903ed4b20","e61173f4-66738ea6ca9b35b6","b237cd2e-856089c9d8c191cb","4a59b9ee-423c84ee12c95f2f"].map((x) => "C:/worktrees/everix4/t3-" + x);
for (const size of [6, 9, 9, 6, 6, 9, 9, 6]) {
  const t = performance.now();
  const p = new CheckPool(root, size);
  for (const w of wts) p.add(w);
  const a = await p.finish();
  console.log(size, ((performance.now() - t) / 1000).toFixed(1), "s", a.size, "answered,", [...a.values()].filter((v) => v !== null).length, "kept");
}
