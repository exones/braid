// A preload for `node --import` that makes a braid run repeatable (0152/F): the clock stands still at BRAID_FIXED_NOW (an ISO time),
// and `crypto.randomBytes` gives a seeded stream (BRAID_FIXED_SEED), so a request's name or an inbox entry's id is the same in two
// runs of two builds and their commits can be compared by id. Used only by scripts/measure-braid-writes.mjs; never in a real run.
import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";

const fixed = Date.parse(process.env.BRAID_FIXED_NOW ?? "2026-12-12T12:00:00.000Z");
const RealDate = Date;
class FixedDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) {
      super(fixed);
    } else {
      super(...args);
    }
  }
  static now() {
    return fixed;
  }
}
globalThis.Date = FixedDate;

let state = Number(process.env.BRAID_FIXED_SEED ?? 1) >>> 0;
const next = () => {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
};
crypto.randomBytes = (size, callback) => {
  const bytes = Buffer.alloc(size);
  for (let i = 0; i < size; i += 1) {
    bytes[i] = next() & 0xff;
  }
  if (typeof callback === "function") {
    callback(null, bytes);
    return undefined;
  }
  return bytes;
};
syncBuiltinESMExports();
