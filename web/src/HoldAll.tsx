// Hold all and Go all (0086/F, frame 6 of 0086/A's mockups): the header button, its confirm (a reason and the projects), the progress
// per project, the banner above the lanes while it is on, and Go all's confirmation. The page sends one `hold` or `go` per project
// with `{ all: true }`; the server records and sends (src/board/holding.ts) and says how far it got (src/board/holdall.ts).
import { useContext, useState } from "react";
import { Dialog } from "radix-ui";
import type { ProjectInfo, TaggedProgramme } from "./api.ts";
import { clock } from "../../src/board/time.ts";
import { RefreshContext } from "./Close.tsx";
import { MarkLine, MarksContext } from "./CardMark.tsx";
import { Alert, IconButton, PauseIcon, PlayIcon, postGo, postHold, Shell, ThreadLink } from "./Hold.tsx";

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
const time = (iso: string): string => clock(iso, new Date());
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

/** A project's line in the Hold all form: the switch holds every open braid; only the working ones have threads to tell. */
export function holdCounts(v: ProjectInfo["holdAll"]): string {
  const held = v?.held.length ?? 0;
  return `${plural((v?.open ?? v?.braids)?.length ?? 0, "open braid")} to hold · ${v?.braids.length ?? 0} working, told (${plural(v?.threads ?? 0, "thread")})${held === 0 ? "" : ` · already held: ${held}`}`;
}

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
    const failed = await perProject(chosen.map((i) => i.name), async (project) => {
      await postHold({ project, all: true, words, ...(waits.trim() === "" ? {} : { waitsFor: waits }) });
    });
    setBusy(false);
    if (failed.length > 0) {
      // What was refused says the page is behind; what was saved shows without this read.
      refresh();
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
      <IconButton tip="Hold all: hold every open braid, one switch" tone="cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-blue-600" label="Hold all">
        <HoldAllIcon />
      </IconButton>
      <Shell title="Hold all?" sub="One switch over every open braid of the ticked projects, braids added later too; working threads are told to stop, by code. Nothing is written on the braids: Go all ends it, and a programme's or a braid's own hold stays.">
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
                : holdCounts(i.holdAll)}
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

/**
 * What Go all's confirmation says (0180, mockup 4): Hold all is one switch, so it is told by programme. What goes on (the programmes
 * no hold of their own keeps, and the braids in no programme, as they were), what stays held (a programme's own hold, a braid's own
 * hold, a limit), and who is told.
 */
export function goAllRows(infos: readonly ProjectInfo[], programmes: readonly TaggedProgramme[]): [string, string][] {
  const { on } = holdAllOf(infos);
  const several = on.length > 1;
  const named = (slug: string, project: string) => (several ? `${project} · ${slug}` : slug);
  const live = programmes.filter((p) => on.some((o) => o.info.name === p.project) && p.section !== null && p.section !== "finished");
  const free = live.filter((p) => p.held === null).map((p) => named(p.slug, p.project));
  const heldProgrammes = live.flatMap((p) => (p.held === null ? [] : [`${named(p.slug, p.project)}, since${p.held.since === null ? ": not recorded" : ` ${time(p.held.since)}`}${p.held.words === null ? "" : `: ${p.held.words}`}`]));
  const own = on.flatMap(({ info, on: o }) => {
    const ids = [...new Set([...o.also, ...(info.holdAll?.held ?? []).filter((b) => !o.braids.includes(b) && !o.planHeld.includes(b))])];
    return ids.length === 0 ? [] : [`${ids.join(", ")}${several ? ` (${info.name})` : ""}, on ${ids.length === 1 ? "its" : "their"} own`];
  });
  const limited = on.flatMap(({ info, on: o }) => (o.limited.length === 0 ? [] : [`${o.limited.join(", ")}${several ? ` (${info.name})` : ""} waits for its limit`]));
  const told = on.reduce((n, p) => n + p.on.told, 0);
  const goesOn = [...free, "the braids in no programme"];
  return [
    ["Goes on", `${goesOn.length === 1 ? goesOn[0] : `${goesOn.slice(0, -1).join(", ")} and ${goesOn[goesOn.length - 1]}`}, as they were`],
    ["Stays held", [...heldProgrammes, ...own, ...limited].join("; ") || "nothing else is held"],
    ["Sends to", `${plural(told, "thread")}, their coordinators and PMs: a go text`],
  ];
}

/** Go all, project by project; returns what was refused, in words. */
export const goAllProjects = (names: readonly string[]): Promise<string[]> => perProject(names, (project) => postGo({ project, all: true }));

/** Go all's button and its one confirmation: it ends Hold all; every other hold stays. */
function GoAllButton({ infos, programmes }: { infos: readonly ProjectInfo[]; programmes: readonly TaggedProgramme[] }) {
  const refresh = useContext(RefreshContext);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string[] | null>(null);
  const { on } = holdAllOf(infos);
  const names = on.map((p) => p.info.name);
  const first = on[0]?.on;
  const go = async () => {
    setBusy(true);
    const problems = await goAllProjects(names);
    setBusy(false);
    if (problems.length === 0) {
      setOpen(false);
    } else {
      refresh();
      setResult(problems);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); setResult(null); }}>
      <IconButton tip="Go all: end Hold all; every other hold stays" tone="cursor-pointer border-sky-600 bg-sky-600 text-white hover:bg-sky-700" label="Go all">
        <GoAllIcon />
      </IconButton>
      <Shell title="Go all?" sub={first === undefined ? "Ends Hold all." : `Hold all since ${time(first.since)}${first.words === null ? "" : `: “${first.words}”`}.`}>
        <dl className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
          {goAllRows(infos, programmes).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-slate-500">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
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
function Progress({ infos, programmes, onClose }: { infos: readonly ProjectInfo[]; programmes: readonly TaggedProgramme[]; onClose: () => void }) {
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
            {on.planHeld.length > 0 && <div className="mt-1 text-xs">Held with their programme too: {on.planHeld.join(", ")} (Go all doesn’t release them)</div>}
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
          {s.on.length > 0 && <GoAllButton infos={infos} programmes={programmes} />}
        </div>
      </Shell>
    </Dialog.Root>
  );
}

/** The banner above the lanes while a Hold all is on (frame 6e), or while a hold file can't be read; Show opens the progress. */
export function HoldAllBanner({ infos, programmes, open, setOpen }: { infos: readonly ProjectInfo[]; programmes: readonly TaggedProgramme[]; open: boolean; setOpen: (on: boolean) => void }) {
  const s = summaryOf(infos);
  const marks = useContext(MarksContext);
  // A Hold all or a Go all has no card: while one is on its way, or came back, it stands here.
  const going = infos.flatMap((i) => {
    const mark = marks.get(`${i.name}/all`);
    return mark === undefined ? [] : [{ name: i.name, mark }];
  });
  const way = going.length === 0 ? null : (
    <div data-all-on-its-way className="border-b border-sky-300 bg-sky-50 px-5 py-1.5 text-[13px] text-sky-900">
      {going.map(({ name, mark }) => (
        <div key={name} className="flex flex-wrap items-center gap-2">
          <b>{mark.kind === "holding" ? "Hold all" : mark.kind === "going" ? "Go all" : "Hold all / Go all"}{infos.length > 1 ? ` · ${name}` : ""}</b>
          <MarkLine mark={mark} />
        </div>
      ))}
    </div>
  );
  if (s.on.length === 0 && s.unreadable.length === 0) {
    return (
      <>
        {way}
        {open && <Progress infos={infos} programmes={programmes} onClose={() => setOpen(false)} />}
      </>
    );
  }
  const tone = s.unreadable.length > 0 ? "border-red-300 bg-red-50 text-red-900" : s.all ? "border-green-300 bg-green-50 text-green-900" : "border-sky-300 bg-sky-50 text-sky-900";
  const first = s.on[0]?.on;
  const words = first?.words ?? null;
  return (
    <>
      {way}
      <div role="status" aria-label="Hold all" className={`flex flex-wrap items-center gap-2 border-b px-5 py-2 text-[13px] ${tone}`}>
        {s.on.length > 0 && s.since !== null && (
          <span>
            {s.all ? <b>✓ All held</b> : <b>⏸ Hold all</b>} since {time(s.since)}{first === undefined ? "" : ` by ${first.who}`}
            {words === null ? "" : ` · “${words}”`}
            {s.all ? "" : ` · ${s.answered} of ${plural(s.asked, "thread")} held, ${s.still} still stopping${s.failed === 0 ? "" : `, ${s.failed} not told`}`}
          </span>
        )}
        {s.unreadable.length > 0 && <span><b>⚠ Hold file unreadable</b> in {s.unreadable.map((i) => i.name).join(", ")}: what is held there is unknown, and nothing is released or sent.</span>}
        <span className="flex-1" />
        <button type="button" onClick={() => setOpen(true)} className={CLOSE}>Show</button>
        {s.on.length > 0 && <GoAllButton infos={infos} programmes={programmes} />}
      </div>
      {open && <Progress infos={infos} programmes={programmes} onClose={() => setOpen(false)} />}
    </>
  );
}
