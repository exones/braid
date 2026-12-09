// The metrics `braid stats --metric <name>` knows, in the order `--metrics` prints them (0132/E).
import { cacheHitRate, coldRereads, contextTax, coordinationRatio, idleWake, type Ctx, type Metric } from "./metrics.js";
import { burnRate, answersAndForwards, communication, flowTimes, handoffEffect, reactingShare } from "./metrics-events.js";
import { costPerMergedStrand, fixRounds, liveCheckFailures, reviews } from "./metrics-items.js";

export const METRICS: readonly { readonly name: string; readonly run: (ctx: Ctx) => Metric }[] = [
  { name: "coordination", run: coordinationRatio },
  { name: "cache", run: cacheHitRate },
  { name: "cold", run: coldRereads },
  { name: "context", run: contextTax },
  { name: "cost-per-strand", run: costPerMergedStrand },
  { name: "reviews", run: reviews },
  { name: "fix-rounds", run: fixRounds },
  { name: "live-checks", run: () => liveCheckFailures() },
  { name: "communication", run: communication },
  { name: "reacting", run: reactingShare },
  { name: "answers", run: answersAndForwards },
  { name: "flow", run: flowTimes },
  { name: "handoff", run: handoffEffect },
  { name: "idle-wake", run: idleWake },
  { name: "burn", run: burnRate },
];

export const METRIC_NAMES: readonly string[] = METRICS.map((m) => m.name);
