// What another writer sees: tries to take the write lock every few milliseconds until the stop file appears, and reports the
// longest time it couldn't. A hold is counted from the last try that got the lock, so it errs long by one pause.
// Arguments: database, stop file. Prints "ready", then one JSON line.
const { DatabaseSync } = require("node:sqlite");
const { existsSync } = require("node:fs");
const [, , file, stop] = process.argv;
const db = new DatabaseSync(file, { timeout: 0 });
const pause = new Int32Array(new SharedArrayBuffer(4));
let free = performance.now();
let busy = false;
let longest = 0;
let longestGap = 0;
const holds = [];
let tries = 0;
console.log("ready");
while (!existsSync(stop)) {
  tries += 1;
  let got = false;
  try {
    db.exec("BEGIN IMMEDIATE");
    db.exec("ROLLBACK");
    got = true;
  } catch (error) {
    if (!/locked|busy/i.test(error.message)) throw error;
  }
  const now = performance.now();
  if (got) {
    const span = now - free;
    if (busy) {
      longest = Math.max(longest, span);
      if (span > 100) holds.push(Math.round(span));
    } else {
      longestGap = Math.max(longestGap, span);
    }
    free = now;
    busy = false;
  } else {
    busy = true;
  }
  Atomics.wait(pause, 0, 0, 5);
}
db.close();
console.log(JSON.stringify({ longestMs: Math.round(longest), holdsOver100ms: holds, tries, longestPauseWhileFreeMs: Math.round(longestGap) }));
