// Closed-loop simulation of the planned controller (run/controller.mjs) over one 7-day Claude window, with rates measured
// from the trace history (run/activity.mjs, run/sum of run/activity-buckets.csv, 2026-12-05 to 2026-12-22):
//   - a slotted agent (worker or reviewer) moves the weekly window 0.16 points per hour it works (1,833 M effective tokens
//     over 700 slotted agent-hours, at 62 points per billion effective tokens), each agent's intensity lognormal (sigma 0.8);
//   - the unslotted roles (coordinators, PMs, sprinters, checkers, researchers) move it 0.33 points an hour on average
//     (2,109 M over 399 hours): `follow` = proportional to the slotted agents running (0.35 per agent-hour all in),
//     `constant` = 0.33 an hour whatever runs, `half` = half each;
//   - T3 refreshes the reading at intervals drawn from the measured gaps of Claude_Everix/seven_day (run/readiness.json
//     quantiles), shows whole percents (as Claude's cache does), and the reading is unknown past `stale` minutes;
//   - demand never runs out (a backlog always has a launch waiting): the worst case for overshoot; a run lasts a lognormal
//     time with median 1 h and p90 3.3 h (worker active hours, run/activity.json).
// It does not model the user's own work or another account's use. Usage: node run/sim.mjs > run/sim.json
import { providerGap, step } from "./controller.mjs";

const MIN = 60000, H = 60 * MIN, WEEK = 7 * 24 * H;
const PER_AGENT = 0.16, UNSLOTTED = 0.33, FOLLOW_PER_AGENT = 0.35 - 0.16;
// Refresh gaps of the Claude cache (minutes): quantiles p10..p99 from the history, sampled piecewise-linearly.
const GAPS = [[0, 5], [0.5, 9.2], [0.75, 20], [0.9, 40], [0.99, 270], [1, 566]];

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
function sampleGap(r) {
  const u = r();
  for (let i = 1; i < GAPS.length; i++) {
    const [p0, g0] = GAPS[i - 1], [p1, g1] = GAPS[i];
    if (u <= p1) return (g0 + ((u - p0) / (p1 - p0)) * (g1 - g0)) * MIN;
  }
  return GAPS.at(-1)[1] * MIN;
}

export function simulate({ threshold = 90, aim = null, staleMin = 10, machines = 1, unslotted = "half", decay = false, seed = 1, refresh = "measured", maxAgents = 20 }) {
  const r = rng(seed);
  let used = 0; // true percent used
  let shown = 0, checkedAt = 0, nextRefresh = 0;
  const resetsAt = WEEK;
  const agents = Array.from({ length: machines }, () => []); // per machine: [{ends, rate}]
  const states = Array.from({ length: machines }, () => ({ slots: null, lastMove: -Infinity }));
  let moves = 0, overThresholdMin = 0, firstOver = null, agentMin = 0, maxSlots = 0, unknownMin = 0;
  const hourly = [];
  for (let t = 0; t < WEEK; t += MIN) {
    if (t >= nextRefresh) {
      shown = Math.floor(used);
      checkedAt = t;
      nextRefresh = t + (refresh === "measured" ? sampleGap(r) : 5 * MIN);
    }
    const fresh = t - checkedAt <= staleMin * MIN;
    // The controller paces against `aim` (a target below the threshold) when given; the threshold pause stays at `threshold`.
    const gap = fresh ? providerGap([{ used: shown, resetsAt, mins: 10080, threshold: aim ?? threshold }], t) : null;
    if (gap == null) unknownMin++;
    let running = 0;
    for (let m = 0; m < machines; m++) {
      agents[m] = agents[m].filter((a) => a.ends > t);
      const before = states[m].slots;
      states[m] = step(states[m], gap, agents[m].length, t, { decay });
      if (before != null && states[m].slots !== before) moves++;
      // Launch while there is a free slot (demand never runs out); the threshold pause stops launches at the threshold.
      while (agents[m].length < Math.min(states[m].slots, maxAgents) && shown < threshold) {
        agents[m].push({ ends: t + Math.exp(Math.log(H) + 0.93 * normal(r)), rate: PER_AGENT * Math.exp(0.8 * normal(r) - 0.32) });
      }
      running += agents[m].length;
    }
    maxSlots = Math.max(maxSlots, states.reduce((s, x) => s + x.slots, 0));
    agentMin += running;
    const slottedRate = agents.flat().reduce((s, a) => s + a.rate, 0);
    const unslottedRate = unslotted === "follow" ? FOLLOW_PER_AGENT * running : unslotted === "constant" ? UNSLOTTED : 0.5 * UNSLOTTED + 0.5 * FOLLOW_PER_AGENT * running;
    used += (slottedRate + unslottedRate) / 60;
    if (used >= threshold) {
      overThresholdMin++;
      firstOver ??= t;
    }
    if (t % (6 * H) === 0) hourly.push([t / H, +used.toFixed(1), running, states.reduce((s, x) => s + x.slots, 0)]);
  }
  return {
    usedAtReset: +used.toFixed(1),
    reachedThresholdHoursBeforeReset: firstOver == null ? 0 : +((WEEK - firstOver) / H).toFixed(1),
    meanAgents: +(agentMin / (WEEK / MIN)).toFixed(2),
    maxSlots,
    movesPerDay: +(moves / 7).toFixed(1),
    unknownShare: +(unknownMin / (WEEK / MIN)).toFixed(2),
    hourly,
  };
}

const q = (xs, p) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];

if (process.argv[1]?.endsWith("sim.mjs")) {
  const variants = {
    oneMachine: {},
    oneMachine97: { threshold: 97 },
    unslottedFollow: { unslotted: "follow" },
    unslottedConstant: { unslotted: "constant" },
    stale60: { staleMin: 60 },
    refresh5: { refresh: "every5" },
    twoMachines: { machines: 2 },
    twoMachinesConstant: { machines: 2, unslotted: "constant" },
    threeMachines: { machines: 3 },
    decay: { decay: true },
    aim85: { aim: 85 },
    aim80: { aim: 80 },
    aim85stale60: { aim: 85, staleMin: 60 },
    twoMachinesAim80: { machines: 2, aim: 80 },
  };
  const out = { runs: 40, variants: {} };
  for (const [name, v] of Object.entries(variants)) {
    const rs = Array.from({ length: out.runs }, (_, i) => simulate({ ...v, seed: i + 1 }));
    const pick = (k) => ({ p10: q(rs.map((x) => x[k]), 0.1), p50: q(rs.map((x) => x[k]), 0.5), p90: q(rs.map((x) => x[k]), 0.9) });
    out.variants[name] = {
      settings: v,
      usedAtReset: pick("usedAtReset"),
      runsReachingThreshold: rs.filter((x) => x.reachedThresholdHoursBeforeReset > 0).length,
      hoursAtThresholdBeforeReset: pick("reachedThresholdHoursBeforeReset"),
      meanAgents: pick("meanAgents"),
      maxSlots: pick("maxSlots"),
      movesPerDay: pick("movesPerDay"),
      unknownShare: pick("unknownShare"),
      sampleRun: rs[0].hourly,
    };
  }
  console.log(JSON.stringify(out, null, 1));
}
