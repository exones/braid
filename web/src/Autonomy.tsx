// The programme card's autonomy chip and its control (0173/B, the mockups in braids/0173-…/run/): a popover by the chip on a wide
// screen, a bottom sheet on a phone. The `autonomy` action writes the plan's line; the board reads it again after.
import { useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { Dialog, Popover } from "radix-ui";
import type { AutonomyView } from "../../src/board/autonomy.ts";
import { changeWords, chipRest, shortTime } from "../../src/board/autonomy-words.ts";
import { postAction, type TaggedProgramme } from "./api.ts";
import { RefreshContext } from "./Close.tsx";

const TONE: Readonly<Record<string, string>> = { careful: "border-slate-300 bg-slate-50 text-slate-700", steady: "border-blue-300 bg-blue-50 text-blue-900", free: "border-violet-400 bg-violet-50 text-violet-900" };
const PLAIN_TONE = TONE["careful"] as string;

const PHONE = "(max-width: 767px)";
export const usePhone = (): boolean =>
  useSyncExternalStore(
    (change) => {
      const query = matchMedia(PHONE);
      query.addEventListener("change", change);
      return () => query.removeEventListener("change", change);
    },
    () => matchMedia(PHONE).matches,
  );

const Head = ({ children }: { children: ReactNode }) => <div className="mt-3 mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{children}</div>;

function Option({ checked, name, words, onPick }: { checked: boolean; name: string; words: string; onPick: () => void }) {
  return (
    <label className={`flex cursor-pointer items-start gap-2 rounded-md border px-2 py-1.5 max-md:min-h-11 ${checked ? "border-teal-700 bg-teal-50" : "border-slate-200"}`}>
      <input type="radio" name="preset" checked={checked} onChange={onPick} className="mt-1 accent-teal-700" />
      <span className="min-w-0">
        <b className="text-[13px]">{name}</b>
        <span className="block text-xs leading-snug text-slate-500">{words}</span>
      </span>
    </label>
  );
}

/** `datetime-local`'s value for a moment, in this browser's zone. */
const localValue = (d: Date): string => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function quickTimes(now: Date): { label: string; value: string }[] {
  const evening = new Date(now);
  evening.setHours(18, 0, 0, 0);
  const morning = new Date(now);
  morning.setDate(morning.getDate() + 1);
  morning.setHours(9, 0, 0, 0);
  return [
    { label: "in 2 h", value: localValue(new Date(now.getTime() + 2 * 3_600_000)) },
    ...(evening > now ? [{ label: "18:00", value: localValue(evening) }] : []),
    { label: "tomorrow 09:00", value: localValue(morning) },
  ];
}

const FIELD = "w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[13px] max-md:min-h-11";

function Form({ p, a, title, close }: { p: TaggedProgramme; a: AutonomyView; title: ReactNode; close: () => void }) {
  const refresh = useContext(RefreshContext);
  const now = new Date();
  // What is set now; past its until-time the control starts from the preset in force.
  const live = a.stored !== null && a.effective.passed === null;
  const [preset, setPreset] = useState(live ? (a.stored?.preset ?? "none") : a.effective.from === "then" ? a.effective.name : "none");
  const [until, setUntil] = useState(a.effective.changesAt === null ? "" : localValue(new Date(a.effective.changesAt)));
  const [then, setThen] = useState(live ? (a.stored?.then ?? "") : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timed = preset !== "none" && until !== "";
  const at = timed ? new Date(until) : null;
  const past = at !== null && !(at.getTime() > now.getTime());
  const name = preset === "none" ? a.fallback : preset;
  const after = then === "" ? a.fallback : then;
  const mergesMain = a.presets.find((x) => x.name === name)?.mergesMain === true;
  const when = at === null || past ? "" : shortTime(at.toISOString(), now);
  const action = preset === "none" ? "Use the project default" : `Set ${preset}${when === "" ? "" : ` until ${when}`}`;
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await postAction("autonomy", { project: p.project, programme: p.slug, preset, ...(at === null ? {} : { until: at.toISOString(), ...(then === "" ? {} : { then }) }) });
      refresh();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        {title}
        <button type="button" aria-label="Close" onClick={close} className="cursor-pointer text-slate-500 max-md:min-h-11 max-md:min-w-11">✕</button>
      </div>
      <div className="text-xs text-slate-500">
        Now: <b className="text-slate-700">{a.effective.name}</b> {a.effective.from === "default" && a.effective.passed === null ? "(the project default)" : chipRest(a, now).replace(/^· /, "")}
      </div>
      <Head>Preset</Head>
      <div className="flex flex-col gap-1">
        <Option checked={preset === "none"} name={`Project default · ${a.fallback}`} words="Follows BRAID.md" onPick={() => setPreset("none")} />
        {a.presets.map((x) => (
          <Option key={x.name} checked={preset === x.name} name={x.name} words={x.summary} onPick={() => setPreset(x.name)} />
        ))}
      </div>
      {preset !== "none" && (
        <>
          <Head>Until (optional)</Head>
          <div className="flex items-center gap-1">
            <input type="datetime-local" aria-label="Until" value={until} onChange={(e) => setUntil(e.target.value)} className={FIELD} />
            {until !== "" && (
              <button type="button" aria-label="No until-time" onClick={() => setUntil("")} className="cursor-pointer px-1 text-slate-400 max-md:min-h-11 max-md:min-w-11">✕</button>
            )}
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {quickTimes(now).map((q) => (
              <button key={q.label} type="button" onClick={() => setUntil(q.value)} className={`cursor-pointer rounded-full border px-2 py-0.5 text-xs max-md:min-h-11 max-md:px-3 ${until === q.value ? "border-teal-700 bg-teal-50 font-semibold text-teal-900" : "border-slate-200 text-slate-700"}`}>
                {q.label}
              </button>
            ))}
          </div>
          {timed && (
            <>
              <Head>Then</Head>
              <select aria-label="Then" value={then} onChange={(e) => setThen(e.target.value)} className={FIELD}>
                <option value="">Project default · {a.fallback}</option>
                {a.presets.map((x) => (
                  <option key={x.name} value={x.name}>{x.name}</option>
                ))}
              </select>
            </>
          )}
        </>
      )}
      <div className={`mt-3 rounded-md border-l-[3px] px-2 py-1.5 text-[12.5px] leading-snug ${mergesMain ? "border-violet-500 bg-violet-50 text-violet-950" : "border-slate-300 bg-slate-50 text-slate-800"}`}>
        {past ? (
          "The until-time is past: choose a later one."
        ) : (
          <>
            <b>{name}</b> from now{when === "" ? "" : <> until {when}, then <b>{after}</b></>}. {mergesMain ? `While ${name}, the PM merges into main without asking you. ` : ""}The PM is told.
          </>
        )}
      </div>
      {a.log[0] !== undefined && <div className="mt-2 text-[11.5px] leading-snug text-slate-500">Last change: {changeWords(a.log[0])}</div>}
      {error !== null && <p role="alert" className="mt-2 text-[13px] text-red-800">{error}</p>}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={close} className="cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 text-[13px] hover:border-blue-600 max-md:min-h-11">Cancel</button>
        <button type="button" disabled={busy || past} onClick={() => void save()} className="cursor-pointer rounded-md border border-teal-700 bg-teal-700 px-3 py-1 text-[13px] font-semibold text-white disabled:cursor-default disabled:opacity-60 max-md:min-h-11">
          {busy ? "Setting…" : action}
        </button>
      </div>
    </>
  );
}

/** The chip that says the programme's preset now, and opens the control. Nothing for a programme with no autonomy to show. */
export function AutonomyChip({ p }: { p: TaggedProgramme }) {
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  const a = p.autonomy;
  if (a == null) {
    return null;
  }
  const chip = (
    <button type="button" data-autonomy={p.key} title="Autonomy: what the PM decides itself" className={`inline-flex max-w-full cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-left text-[12.5px] leading-snug max-md:min-h-11 max-md:px-3 ${TONE[a.effective.name] ?? PLAIN_TONE} ${open ? "ring-2 ring-teal-600" : ""}`}>
      <span aria-hidden>🎚</span>
      <span className="min-w-0">
        <b>{a.effective.name}</b> {chipRest(a, new Date())}
      </span>
      <span aria-hidden className="text-[10px] opacity-60">▾</span>
    </button>
  );
  const heading = `Autonomy of ${p.slug}`;
  if (phone) {
    return (
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>{chip}</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
          <Dialog.Content aria-describedby={undefined} className="fixed inset-x-0 bottom-0 z-50 max-h-[94%] overflow-auto rounded-t-2xl bg-white px-4 py-3 text-sm shadow-xl">
            <Form p={p} a={a} title={<Dialog.Title className="text-[14px] font-bold">{heading}</Dialog.Title>} close={() => setOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{chip}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="right" align="start" sideOffset={16} collisionPadding={8} aria-label={heading} className="z-50 max-h-[var(--radix-popover-content-available-height)] w-[340px] overflow-auto rounded-lg border border-slate-300 bg-white p-3 text-sm shadow-xl">
          <Form p={p} a={a} title={<b className="text-[14px]">{heading}</b>} close={() => setOpen(false)} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The details page's Autonomy section: the chip, who last set it, and the latest change-log lines as what happened. */
export function AutonomySection({ p }: { p: TaggedProgramme }) {
  const a = p.autonomy;
  if (a == null) {
    return null;
  }
  const last = a.log[0] === undefined ? null : /by (the user|the PM)$/.exec(a.log[0]);
  return (
    <>
      <Head>Autonomy</Head>
      <div className="flex flex-wrap items-center gap-2">
        <AutonomyChip p={p} />
        {last !== null && <span className="text-xs text-slate-500">set by {last[1] === "the PM" ? "the PM" : "you"}</span>}
      </div>
      {a.log.length > 0 && (
        <ul className="mt-1.5 text-[12.5px] leading-snug text-slate-600">
          {a.log.map((line, i) => (
            <li key={`${i} ${line}`} className="border-b border-slate-200 py-1">{changeWords(line)}</li>
          ))}
        </ul>
      )}
    </>
  );
}
