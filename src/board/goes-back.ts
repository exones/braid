// The board's action `pace-goes-back` (0135/N): who goes back first when too many braids are at work. It writes that one setting of
// `~/.braid/pace.json` and nothing else: the body is `{ project?, value }`, and any other key or value is refused.
import type { Action } from "../commands/board.js";
import { UsageError } from "../commands/usage-error.js";
import { GOES_BACK } from "../pace/order.js";
import { PaceFileError, updatePace } from "../pace/state.js";

export function goesBackAction(after: () => void = () => {}, home?: string): Action {
  return (body) => {
    const b = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
    const rule = GOES_BACK.find((r) => r === b["value"]);
    if (rule === undefined || Object.keys(b).some((k) => k !== "project" && k !== "value")) {
      throw new UsageError(`pace-goes-back takes only { value: ${GOES_BACK.join(" or ")} }: it changes nothing else of the pace`);
    }
    try {
      updatePace((pace) => ({ pace: { ...pace, settings: { ...pace.settings, goesBack: rule } }, result: undefined }), home);
    } catch (error) {
      if (error instanceof PaceFileError) {
        throw new UsageError(`${error.message}; nothing changed`);
      }
      throw error;
    }
    after();
    return { ok: true, value: rule };
  };
}
