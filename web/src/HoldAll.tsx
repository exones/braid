// Hold all and Go all (0086/F, frame 6 of 0086/A's mockups): the header button, its confirm (a reason and the projects), the progress
// per project, the banner above the lanes while it is on, and Go all's confirmation. The page sends one `hold` or `go` per project
// with `{ all: true }`; the server records and sends (src/board/holding.ts) and says how far it got (src/board/holdall.ts).
import { useContext, useState } from "react";
import { Dialog } from "radix-ui";
import type { ProjectInfo } from "./api.ts";
import { postAction } from "./api.ts";
import { RefreshContext } from "./Close.tsx";
import { Alert, IconButton, PauseIcon, PlayIcon, Shell, ThreadLink } from "./Hold.tsx";

const HoldAllIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="2" y="4.5" width="3.5" height="15" rx="1" />
    <rect x="7.5" y="4.5" width="3.5" height="15" rx="1" />
    <rect x="13" y="4.5" width="3.5" height="15" rx="1" />
    <rect x="18.5" y="4.5" width="3.5" height="15" rx="1" />
  </svg>
);
const GoAllIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M3 5v14l9-7z" />
    <path d="M13 5v14l9-7z" />
  </svg>
);

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;
const time = (iso: string): string => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const CLOSE = "cursor-pointer rounded-md border border-slate-200 bg-white px-3 py-1 hover:border-blue-600 max-md:min-h-11";
const PRIMARY = "flex cursor-pointer items-center gap-1.5 rounded-md border border-sky-600 bg-sky-600 px-3 py-1 font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60 max-md:min-h-11";

/** Runs `post` for each project in turn; what failed, per project, in words. A project that fails doesn't stop the others. */
async function perProject(projects: readonly string[], post: (project: string) => Promise<unknown>): Promise<string[]> {
  const failed: string[] = [];
  for (const project of projects) {
    try {
      await post(project);
    } catch (e) {
      failed.push(`${project}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return failed;
}

/** The projects with a Hold all on, and those whose hold file can't be read (their progress is unknown). */
export const holdAllOf = (infos: readonly ProjectInfo[]) => ({
  on: infos.flatMap((i) => (i.holdAll?.on == null ? [] : [{ info: i, on: i.holdAll.on }])),
  unreadable: infos.filter((i) => i.pausesNote !== null),
});

/** The header's Hold all: a reason, what it waits for, and which projects. */
export function HoldAllButton({ infos, onHeld }: { infos: readonly ProjectInfo[]; onHeld: () => void }) {
  const refresh = useContext(RefreshContext);
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [waits, setWaits] = useState("");
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const can = (i: ProjectInfo): boolean => i.pausesNote === null && (i.holdAll?.braids.length ?? 0) + (i.holdAll?.under.length ?? 0) > 0;
  const chosen = infos.filter((i) => can(i) && !off.has(i.name));
  const threads = chosen.reduce((n, i) => n + (i.holdAll?.threads ?? 0), 0);
  const submit = async () => {
    if (busy || chosen.length === 0) {
      return;
    }
    if (words.trim() === "") {
      setError("Give a reason: the threads are told it.");
      return;
    }
    setBusy(true);
    setError(null);
    const failed = await perProject(chosen.map((i) => i.name), (project) => postAction("hold", { project, all: true, words, ...(waits.trim() === "" ? {} : { waitsFor: waits }) }));
    setBusy(false);
    refresh();
    if (failed.length > 0) {
      setError(failed.join(" · "));
      return;
    }
    setOpen(false);
    setWords("");
    setWaits("");
    onHeld();
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setError(null); setOff(new Set()); }}>
      <IconButton tip="Hold all: hold every working braid" tone="cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-blue-600" label="Hold all">
        <HoldAllIcon />
      </IconButton>
      <Shell title="Hold all?" sub="Working threads of the ticked projects are told to stop, by code. A braid already held keeps its own hold and Hold all holds it too, but its threads already told get no new text. A braid held only by a plan has its threads told too, but the plan's hold stays: Go all doesn't release it.">
        <label className="mt-1 block text-xs font-semibold" htmlFor="hold-all-words">Reason (required)</label>
        <input id="hold-all-words" autoFocus value={words} maxLength={500} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void submit(); }} className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 focus:border-blue-600 focus:outline-none max-md:min-h-11" placeholder="e.g. T3 restarts at 15:00: stop writing" />
        <label className="mt-2.5 block text-xs font-semibold" htmlFor="hold-all-waits">Waits for (optional)</label>
        <input id="hold-all-waits" value={waits} maxLength={500} onChange={(e) => setWaits(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void submit(); }} className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 focus:border-blue-600 focus:outline-none max-md:min-h-11" placeholder="e.g. the T3 restart" />
        <div className="mt-2.5 text-xs font-semibold">Projects</div>
        {infos.map((i) => (
          <label key={i.name} className="mt-1 flex cursor-pointer items-center gap-2 text-[13px] max-md:min-h-11">
            <input type="checkbox" disabled={!can(i)} checked={can(i) && !off.has(i.name)} onChange={(e) => setOff((s) => { const n = new Set(s); if (e.target.checked) { n.delete(i.name); } else { n.add(i.name); } return n; })} />
            <b>{i.name}</b>
            <span className="text-slate-500">
              {i.pausesNote !== null
                ? "the hold file is unreadable: nothing can be held here"
                : `${plural(i.holdAll?.braids.length ?? 0, "braid")} to hold · ${plural(i.holdAll?.threads ?? 0, "thread")}${(i.holdAll?.held.length ?? 0) === 0 ? "" : ` · already held: ${i.holdAll?.held.length}`}`}
            </span>
          </label>
        ))}
        {error !== null && <Alert>{error}</Alert>}
        <div className="mt-4 flex justify-end gap-2">
          <Dialog.Close className={CLOSE}>Cancel</Dialog.Close>
          <button type="button" disabled={busy || chosen.length === 0} onClick={() => void submit()} className={PRIMARY}>
            <PauseIcon /> {busy ? "Holding…" : `Hold all (${plural(threads, "thread")})`}
          </button>
        </div>
      </Shell>
    </Dialog.Root>
  );
}

/** Go all's button and its one confirmation: it releases only what Hold all held. */
function GoAllButton({ infos }: { infos: readonly ProjectInfo[] }) {
  const refresh = useContext(RefreshContext);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string[] | null>(null);
  const { on } = holdAllOf(infos);
  const names = on.map((p) => p.info.name);
  const per = (f: (p: (typeof on)[number]) => string): string => on.map(f).filter((s) => s !== "").join("; ");
  const stays = per(({ info, on: o }) => {
    const also = [o.also.length === 0 ? "" : `${o.also.join(", ")} (${info.name}) by a hold given since`, o.planHeld.length === 0 ? "" : `${o.planHeld.join(", ")} (${info.name}) by the plan`].filter((s) => s !== "").join("; ");
    const others = (info.holdAll?.held ?? []).filter((b) => !o.braids.includes(b) && !o.planHeld.includes(b));
    return [also, others.length === 0 ? "" : `${others.join(", ")} (${info.name}), held before`, o.limited.length === 0 ? "" : `${o.limited.join(", ")} (${info.name}) waits for its limit`].filter((s) => s !== "").join("; ");
  });
  const told = on.reduce((n, p) => n + p.on.told, 0);
  const go = async () => {
    setBusy(true);
    const untold: string[] = [];
    const failed = await perProject(names, async (project) => {
      const out = await postAction<{ failed?: readonly { item: string; kind: string; reason: string }[] }>("go", { project, all: true });
      untold.push(...(out.failed ?? []).map((f) => `${f.item} ${f.kind} (${f.reason})`));
    });
    setBusy(false);
    refresh();
    const problems = [...failed, ...(untold.length === 0 ? [] : [`released, but not told: ${untold.join(", ")}. Tell them from their threads.`])];
    if (problems.length === 0) {
      setOpen(false);
    } else {
      setResult(problems);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setResult(null); }}>
      <IconButton tip="Go all: release the holds Hold all made" tone="cursor-pointer border-sky-600 bg-sky-600 text-white hover:bg-sky-700" label="Go all">
        <GoAllIcon />
      </IconButton>
      <Shell title="Go all?" sub="Releases the holds Hold all made">
        <dl className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
          <dt className="text-slate-500">Releases</dt>
          <dd className="break-words">{per(({ info, on: o }) => { const free = o.braids.filter((b) => !o.also.includes(b) && !o.planHeld.includes(b)); return free.length === 0 ? "" : `${free.join(", ")} (${info.name})`; }) || "nothing"}</dd>
          <dt className="text-slate-500">Stays held</dt>
          <dd className="break-words">{stays === "" ? "nothing else is held" : stays}</dd>
          <dt className="text-slate-500">Sends to</dt>
          <dd>{plural(told, "thread")}, their coordinators and PMs: a go text</dd>
        </dl>
        {result !== null && <Alert>{result.join(" · ")}</Alert>}
        <div className="mt-4 flex justify-end gap-2">
          <Dialog.Close className={CLOSE}>{result === null ? "Cancel" : "Close"}</Dialog.Close>
          {result === null && (
            <button type="button" disabled={busy} onClick={() => void go()} className={PRIMARY}>
              <PlayIcon /> {busy ? "Sending…" : "Go all"}
            </button>
          )}
        </div>
      </Shell>
    </Dialog.Root>
  );
}

/** The summary of the Hold alls shown: whether everything is held, and the counts. */
function summaryOf(infos: readonly ProjectInfo[]) {
  const { on, unreadable } = holdAllOf(infos);
  const sum = (f: (o: (typeof on)[number]["on"]) => number): number => on.reduce((n, p) => n + f(p.on), 0);
  return {
    on,
    unreadable,
    asked: sum((o) => o.asked),
    answered: sum((o) => o.answered),
    still: sum((o) => o.still.length),
    failed: sum((o) => o.failed.length),
    since: on.map((p) => p.on.since).sort()[0] ?? null,
    // "All held" only when T3 shows none of those braids' threads running, in every project, and every project's holds are known.
    all: on.length > 0 && unreadable.length === 0 && on.every((p) => p.on.state === "held"),
  };
}

const STATE: Record<string, string> = { held: "held", working: "still working", sending: "not all told", unknown: "unknown: T3 not read" };

/** The progress view (frames 6c and 6d): per project, who was asked, who answered `Held:`, who still works and who couldn't be told. */
function Progress({ infos, onClose }: { infos: readonly ProjectInfo[]; onClose: () => void }) {
  const s = summaryOf(infos);
  const first = s.on[0]?.on;
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) { onClose(); } }}>
      <Shell
        title={s.on.length === 0 ? "Hold all" : s.all ? "✓ All held" : `Hold all: ${s.answered} of ${plural(s.asked, "thread")} held`}
        sub={first === undefined || s.since === null ? "No Hold all is on." : `Since ${time(s.since)} by ${first.who}${first.words === null ? "" : ` · “${first.words}”`}${first.waitsFor === null ? "" : ` · waits for ${first.waitsFor}`}`}
      >
        {s.all && <p className="mb-2 text-[13px] text-green-800">{s.answered} of {plural(s.asked, "thread")} answered Held and T3 shows none of these braids’ threads running.</p>}
        {s.on.map(({ info, on }) => (
          <div key={info.name} className="mb-2 rounded-md border border-slate-200 p-2 text-[13px]">
            <div className="flex flex-wrap items-center gap-2">
              <b>{info.name}</b>
              <span>{plural(on.asked, "thread")} asked · <b>{on.answered} answered Held</b>{on.failed.length === 0 ? "" : ` · ${plural(on.failed.length, "send")} failed`}</span>
              <span className="flex-1" />
              <span className={`rounded px-1.5 text-[11.5px] font-semibold ${on.state === "held" ? "bg-sky-100 text-sky-800" : "bg-amber-100 text-amber-900"}`}>{STATE[on.state]}</span>
            </div>
            <div className="mt-0.5 text-xs text-slate-500">{on.braids.join(", ")}{info.readAt === null ? "" : ` · T3 read at ${time(info.readAt)}`}</div>
            {on.planHeld.length > 0 && <div className="mt-1 text-xs">Held by the plan: {on.planHeld.join(", ")} (threads told; Go all doesn’t release it)</div>}
            {on.still.length > 0 && <div className="mt-1">Still working: {on.still.map((t) => <ThreadLink key={t.thread} t={t} />)}</div>}
            {on.failed.length > 0 && <div className="mt-1">Not told (tried again at each refresh): {on.failed.map((t) => <ThreadLink key={t.thread} t={t} />)}</div>}
          </div>
        ))}
        {s.unreadable.map((i) => (
          <Alert key={i.name}>{i.name}: the hold file is unreadable, so what is held there is unknown. Nothing is released or sent until it is repaired.</Alert>
        ))}
        {!s.all && s.on.length > 0 && <p className="text-xs text-slate-500">A busy thread gets the text at its next turn. The board checks T3 every 30 s; a background command runs on inside its thread until its turn ends.</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Dialog.Close className={CLOSE}>Close</Dialog.Close>
          {s.on.length > 0 && <GoAllButton infos={infos} />}
        </div>
      </Shell>
    </Dialog.Root>
  );
}

/** The banner above the lanes while a Hold all is on (frame 6e), or while a hold file can't be read; Show opens the progress. */
export function HoldAllBanner({ infos, open, setOpen }: { infos: readonly ProjectInfo[]; open: boolean; setOpen: (on: boolean) => void }) {
  const s = summaryOf(infos);
  if (s.on.length === 0 && s.unreadable.length === 0) {
    return open ? <Progress infos={infos} onClose={() => setOpen(false)} /> : null;
  }
  const tone = s.unreadable.length > 0 ? "border-red-300 bg-red-50 text-red-900" : s.all ? "border-green-300 bg-green-50 text-green-900" : "border-sky-300 bg-sky-50 text-sky-900";
  const words = s.on[0]?.on.words ?? null;
  return (
    <>
      <div role="status" aria-label="Hold all" className={`flex flex-wrap items-center gap-2 border-b px-5 py-2 text-[13px] ${tone}`}>
        {s.on.length > 0 && s.since !== null && (
          <span>
            {s.all ? <b>✓ All held</b> : <b>⏸ Hold all</b>} since {time(s.since)}
            {s.all
              ? words === null ? "" : ` · ${words}`
              : ` · ${s.answered} of ${plural(s.asked, "thread")} held, ${s.still} still working${s.failed === 0 ? "" : `, ${s.failed} not told`}`}
          </span>
        )}
        {s.unreadable.length > 0 && <span><b>⚠ Hold file unreadable</b> in {s.unreadable.map((i) => i.name).join(", ")}: what is held there is unknown, and nothing is released or sent.</span>}
        <span className="flex-1" />
        <button type="button" onClick={() => setOpen(true)} className={CLOSE}>Show</button>
        {s.on.length > 0 && <GoAllButton infos={infos} />}
      </div>
      {open && <Progress infos={infos} onClose={() => setOpen(false)} />}
    </>
  );
}
