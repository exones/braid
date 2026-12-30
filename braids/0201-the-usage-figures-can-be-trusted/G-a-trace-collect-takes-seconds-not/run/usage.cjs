// Preload (node --require): when the process ends, writes its processor time and its peak working set, as the operating
// system counted them, to $USAGEOUT.
const { writeFileSync } = require("node:fs");
process.on("exit", () => {
  const u = process.resourceUsage();
  if (process.env.USAGEOUT) writeFileSync(process.env.USAGEOUT, JSON.stringify({ cpuSeconds: (u.userCPUTime + u.systemCPUTime) / 1e6, peakMB: u.maxRSS / 1024 }));
});
