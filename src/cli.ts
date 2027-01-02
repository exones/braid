#!/usr/bin/env node
// First: it stops an unsupported Node.js before any other module of braid runs.
import "./node-check.js";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { Said } from "./commands/inbox.js";
import { UsageError } from "./commands/usage-error.js";
import { namesThread } from "./commands/thread-flags.js";
import { eventKindOf } from "./trace/event-kind.js";
import { changedNothing, oldCopyNote } from "./trace/nochange.js";
import { readVersion } from "./version.js";

// Node prints "ExperimentalWarning: SQLite is an experimental feature" when `node:sqlite` loads (the trace commands do). That one warning is dropped;
// every other warning still prints. Commands load lazily, so this runs before anything loads `node:sqlite`.
const emitWarning = process.emitWarning.bind(process) as (warning: string | Error, ...rest: unknown[]) => void;
process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
  if (!/SQLite is an experimental feature/i.test(typeof warning === "string" ? warning : warning.message)) {
    emitWarning(warning, ...rest);
  }
}) as typeof process.emitWarning;

// 0152/B: every command's module is loaded by a dynamic import() when that command runs, so `--version`, `help` and
// the read commands pay only for the code they use. Only the error classes below are shared; the catch blocks load them.
// A command module is never imported at the top of this file.

export { readVersion };

/** The error classes the commands throw, loaded when an error is caught (the command that threw it has loaded them already). */
async function errorClasses() {
  const [numbers, requests, frontmatter, backlog, projects, threadCheck, privateText] = await Promise.all([
    import("./braids/numbers.js"),
    import("./braids/requests.js"),
    import("./braids/frontmatter.js"),
    import("./backlog/import.js"),
    import("./projects/list.js"),
    import("./commands/thread-check.js"),
    import("./braids/private-text.js"),
  ]);
  return {
    UsageError,
    GitError: numbers.GitError,
    LockError: requests.LockError,
    FormatError: frontmatter.FormatError,
    ImportRefusal: backlog.ImportRefusal,
    ProjectsFileError: projects.ProjectsFileError,
    ThreadRefusal: threadCheck.ThreadRefusal,
    PublicTextError: privateText.PublicTextError,
  };
}

async function rootOf(cwd: string): Promise<string> {
  return (await import("./braids/store.js")).findRoot(cwd);
}

export function helpText(version: string): string {
  return [
    `braid ${version}`,
    "",
    "Usage: braid <command>",
    "",
    "Commands:",
    "  skills install [--from <folder>] [--target <folder>] [--force]  Copy the braid skills this braid holds into the skills folder of each agent found on this machine (Cursor, Codex, Claude, Antigravity, Gemini CLI: its settings folder in your home folder or its command on PATH) and into ~/.braid/skills; none found: it says so and installs nothing. --target names the folders instead (repeat it). --from installs the braid skills of that folder instead, keeping their stamps. A folder braid did not install is left alone without --force; every folder is checked before anything is copied; a braid skill it installed that is gone is removed",
    "  init [--yes] [--gate <command>] [--provider <name> | --model \"<provider / model / options>\"]  Make this Git repository a braid project: BRAID.md from the packaged template with what it finds (main branch, gate from package.json, ci from the workflows; the models from T3's own providers over braid's sign-in (braid t3 login): one that does the work (asked when there are several, or --provider), the reviewer and steering.fallback a second one, each with the favourite model in T3, else the first listed, and T3's default options; --model fills every role instead (the fallback another provider when T3 has one); what it does not know stays a placeholder and is listed), braids/, .gitignore lines and a ## braid section in AGENTS.md (and CLAUDE.md). Shows what it writes and asks once (--yes or no terminal: no question), commits nothing; run again, it changes no filled value. Ends with what braid doctor finds missing",
    "  list [--open|--dropped] [--fresh]  List braids and their strands in run order, dropped ones left out; --open: every unfinished braid on any branch, with its goal (--no-fetch), a Working one marked stale when no thread runs, no PR is open and it has no log entry, commit or record event for 24 hours; --dropped: every dropped braid and strand with the why of its drop; GitHub's pull requests may be up to 30 s old, --fresh reads them now",
    "  view <id> [--links] [--fresh]  Show a braid (0002) or a strand (0002/A); --links adds the open braids that link to a braid; GitHub's pull requests may be up to 30 s old, --fresh reads them now",
    "  take <braid_id> | --new \"<short_title>\"  This job is mine: finds or makes the braid with its branch and folder, and prints the brief, where to work, what is open and what you may decide. Refused while another agent works on it, or when it is Done or Dropped. The first of the four commands of a braid's owner, the one agent that plans, builds and delivers it; each ends with Next: and may be run again",
    "  request-place <braid_id>    May I start building? Commits and pushes the brief, then checks the limits and the free place as braid launch --role worker does, for the owner's own model (models.coordinator), and records the start; no agent is launched. Exit 4 without a free place, 3 at a usage limit: the board wakes the owner again",
    "  request-review <braid_id> [--again]  Look at it: checks the boxes and the report, runs the whole gate (minutes: start it in the background), pushes, makes the pull request (its text is report.md; a later call leaves the text alone) and prints the reviewer's delegate_task input; from the second review on only what changed; a request nobody answered is no review and doesn't count. After three reviews it says to ask whoever merges; --again is their yes to one more",
    "  deliver <braid_id> --file <result_page_file> | --merge <commit>  It is finished: waits for the checks, accepts it, makes an HTML page from the Markdown summary and prints its path, then merges it where the braid's autonomy allows, hands it to the programme's PM, or asks the user on the board. --merge is the yes to that commit: merges it, records Done and cleans up (the PM's under the programme's autonomy; never its first braid)",
    "  new <title>                 Create a braid with the next free number, reserved on origin first (on braid-records, with the folder's name) so nobody planning at the same moment gets it too; offline, without a remote or with --no-fetch the braid is created all the same and a warning says the number isn't reserved; a folder here whose number is reserved for another one is named. The title and --slug are public: a local path, this machine's user or host name, a Tailscale name or an IP address in them is refused",
    "  strand new <braid> <title>  Create a strand with the next free letter. The title and --slug are public: a local path, this machine's user or host name, a Tailscale name or an IP address in them is refused",
    "  title <id> --role <role> [--thread <id>]  Print the thread title for an item: <emoji> <repo> <id> <role>: <title> (role coordinator, worker, review, research or sprinter); with tracing on, also ties the thread (by --thread, else by the title) in the trace database",
    "  handoff <number> [--file <path>|- [--moment <word>] [--thread <id>]]  Print the newest hand-off of a braid (on braid-records, or in the braid's own handoffs/ folder where it lives), with the branch and file it read, then each item's newest checkpoint on braid-records; a first line `note:` says when the record couldn't be fetched or read. With --file: write a new one to braid-records and push it, never to a braid branch, so a PR that waits for its merge keeps its head; the opening lines (time, moment, thread, the previous hand-off) are added and its name is printed; the text is public: a local path, this machine's user or host name, a Tailscale name or an IP address in it is refused, the text kept in a file under .braid/ with the command that sends it again",
    "  edit <id>                   Change --status (Backlog, Planned, Working, Done, Dropped; an older word such as To Do is written as its new one; a status the record on braid-records reads otherwise is recorded there too; Done needs a merged PR and records it, refused over a drop or backlog move; outside the branch its brief lives on --status only records the move, leaving the working tree alone), --title, --labels, --dep, --related, --order, --delivery, --autonomy (none clears a list, the order or the preset). The title is public: a private detail in it is refused, as by braid new",
    "  backlog <id> [--thread <id>]  Move a Planned braid or strand back to Backlog: recorded at once on braid-records, from any checkout; a held braid too (started or not): its hold is released, it leaves the line and its threads are told; refused for a started unheld, Done or dropped item. The brief catches up at its branch's next commit (braid edit <id> --status Backlog)",
    "  drop <id> --why \"<reason>\" [--force] [--thread <id>]  Drop a braid or strand that isn't Done: recorded at once on braid-records with the why (public: a local path, this machine's user or host name, a Tailscale name or an IP address in it is refused); it reads Dropped everywhere (run in the braid's own folder, the brief is changed too: commit it), leaves braid list and shows in the board's Done lane. Refused while an agent of it runs (a braid's coordinator too) or a PR of it is open, naming them, or while GitHub, T3 or a thread that may be its own can't be read, unless --force. Its dependants stay blocked until they are dropped too or their dependencies change. --undo instead of --why moves a dropped item back to Backlog",
    "  autonomy <id>               Print the autonomy preset a braid (or a strand's braid) runs on, read as origin/<the PR's base> has it, where its name and text come from, and the brief's ## Autonomy section (<preset> instead of an id: that preset's text, before any braid too; --list: the presets available here)",
    "  limits [<instance>]         Whether an agent may be launched on each provider in BRAID.md models, from T3's usage caches: windows, what is left, verdict ok|pause|unknown, for pause the resume time (--role <role> [--tier <T>] [--kind <k>] narrows, e.g. --role worker --kind story; review is reviewer; --json; exit 3 on pause). The session and weekly thresholds are this machine's, in ~/.braid/limits.json (seeded once from the lowest among the projects of braid projects; BRAID.md's own keys are then ignored, with a note): braid limits set session|weekly \"<n>% left\" changes one",
    "  pace [--json]               How fast each provider's usage is spent (a range, from the used percent alone), where it stands at the reset at that speed, the places (stories or strands worked on at once) that fit, what takes them, the paused items that take none with why, and overbooking, kept by the acting board in ~/.braid/pace.json. braid pace off|shadow|on sets the machine's mode: shadow (the default) only measures, on lets a new story or strand start only when a place is free (braid launch and braid queue --take say so; reviews, fix rounds, relaunches of an item worked on in the last 24 hours (an answer counts) and other roles never wait), off measures nothing; braid pace set aim|room|hours|min|max|pace-stale|refresh <value>; braid pace set goes-back started|done sets who goes back first when more stories and strands are at work than places: started first (the default) or closest to done; braid pace log [--since <iso|2h|1d>] [--json]: the changes of places, the launches, refusals and messages, and why (tracing on)",
    "  usage [--since <iso|2h|30m|1d>] [--top <n>] [--json] [--source auto|t3|claude]  Which sessions used the most, read-only. TEMPORARY source t3: T3's local database (~/.t3/userdata/statev2.sqlite or BRAID_T3_DB), every provider, one line per T3 thread: title, provider and model, turns, tokens by kind, context now / max, share of the weighted total as an estimate (cached 0.1, uncached in 1, out 5; tokens are T3's per-turn totals where it has them, else the turn's last call, marked [last call only], which undercounts), prompt-cache ttl (unknown when T3 gives none) and warm or cold, '[short cache: waits over <ttl> re-cache the whole context]' when the ttl is under 1 hour, '!' for a context over 300k, one total line; it may break with a T3 update and goes away when T3 exposes usage. Source claude (the exact view for Claude): the Claude Code transcripts under <CLAUDE_CONFIG_DIR or ~/.claude>/projects (subagents count toward their session; what each session is: its title, else the braid id its first message names, else launched by <sender id>, else a T3 thread id, else unknown). Default auto: t3 when readable, else claude after 'T3 usage unavailable: <reason>' on stderr; --source t3 then exits 1. The first line names the source. Default --since 24h, --top 10",
    "  trace on [--path <file>] [--keep <days>] | off | status | collect [--since <iso|2h|1d>] | repair [--write] | mark \"<label>\" [--programme <slug>] [--at <iso>]  Opt-in tracing into a local SQLite database (default ~/.braid/trace.sqlite, setting in ~/.braid/trace.json): on creates it and keeps calls and events --keep days (default 180), off stops writing and leaves the file; every command and board action that changes state also writes an event (time, item, thread, duration, exit code; read-only, refused and no-op commands none), collect also takes limit snapshots of each provider window (at most every 5 minutes) and one row per message between agent threads (kind label, length and the woken run's cost, never text) and one event per agent T3 ran on another computer (nothing about that computer), collect reads Claude Code transcripts and Codex session files incrementally into calls (one row per model call, Claude by message id: uncached input, cache read, 5 m and 1 h cache writes, output, thinking, context, gap; calls before tracing was turned on are marked backfilled) and T3's local database per turn for the rest, Cursor included (a thread the transcripts or Codex files cover is counted from them only), and the board runs it every 5 minutes; braid launch --child and braid title --role [--thread <id>] tie threads to project, programme, braid, strand and role, and collect gives the other threads and the events the programme whose plan, in their own project, names their braid (a PM thread whose title names one programme of its project takes that one instead); repair shows what is stored under another project's programme or misses its own, and with --write makes a backup beside the database, then corrects it; mark writes a marker (an event named by your label, at most 60 characters) that the board's Metrics page draws on its charts, e.g. \"size valve on\"; status: the setting, rows per table, oldest and newest call, the backfill, failures. Numbers, ids, titles and roles only: no prompt or message text",
    "  stats [--by role|braid|strand|thread|model|day] [--since <iso|7d|12h>] [--until <iso|1d>] [--project <name>] [--programme <slug>] [--window] [--json]  (also: stats --metric <name>|--metrics, see below) Effective usage from the trace database (braid trace on), read-only: each call's tokens weighted by the price ratios in force at its time (Sonnet uncached input = 1), summed by role (default), braid, strand, thread, model or day, with each row's calls and its share of the range's total; models without a price are counted at the default and listed as unpriced; a line says how much of the range has no programme, also with --programme, and another how many runs of agents on another computer are not included. --window adds each row's points of the Claude weekly allowance: between two changes of the provider's percentage (the limit snapshots) the points gained are shared out by usage, over n windows when the range spans several, and what can't be shared out is said. Default --since 7d. braid stats --metric <name> | --metrics prints the metrics (coordination, cache, cold, context, cost-per-strand, reviews, fix-rounds, live-checks, communication, paperwork, answers, flow, handoff, idle-wake, burn) with the same filters (coordination: PM + coordinators per unit of all other work, unknown role on neither side; cost-per-strand: a merged strand's own threads, without coordinator and PM; communication: each call counted once; paperwork: messages between the PM and the coordinators sent through T3 per merged strand, by programme, also one that tells of a board question or answer (the board's own record of it isn't counted); it doesn't judge whether a message was needed), --by for the per-call ones and --json; cost-per-strand, paperwork and flow read the items of every project in braid's list, so any checkout gives the same figures, name a project that can't be read, and follow --programme and --project; --by braid|strand name the project when the range holds more than one (\"project\" in --json); a metric with no source for the range prints \"no data: <reason>\", never zero. braid stats sql \"<select>\" [--json] runs one SELECT on a read-only connection (a write is refused). braid stats baseline save <name> --since <date> [--until <date>] [--programme <slug>] [--project <name>] | baseline list | baseline delete <name> keeps named periods in ~/.braid/baselines.json (the trace database is not touched); braid stats compare <name> [--since <date>] [--until <date>] [--programme <slug>] [--json] compares a later period (default: the last N days) with one: per metric the daily median and range on each side and a verdict, better or worse only when the ranges do not overlap and the median moves beyond the baseline's own day-to-day spread and 5%, with at least 5 days each side, else can't decide; periods with another day count or scope get no verdict",
    "  pause <number> --provider <instance> --thread <id>  Record that a braid waits for a provider's usage window in .braid/pauses.json: window, usage and resume time from braid limits (without --until refused unless its verdict is pause, with --window too; --window <id> only picks the window, --until <iso> sets the resume time and pauses anyway), --task <id> the scheduled resume task, --by coordinator|pm|board; refused on a held braid. The board and status show it",
    "  hold <number> \"<words>\" --thread <id>  Hold a braid (Queued, Working or not started): it stops where it is, shows Held with your words, and goes back where it was on braid release (a started braid with a row in a running programme's plan: into its line). The hold is a record on braid-records, so every checkout reads it after a fetch; its words are public: a local path, this machine's user or host name, a Tailscale name or an IP address in them is refused. --waits-for \"<what>\", --by user|pm|coordinator; --programme <slug> \"<words>\" holds a programme with one switch, --all \"<words>\" is Hold all. The same as braid pause --hold",
    "  release <number>            Lift a braid's hold and send the go texts (braid resume for a hold); a limit pause it covered stays until its resume. A started braid with a row in a running programme's plan goes back into its line (its old place, else the front) and its coordinator is told to wait for the PM's continue. A braid held by its programme (or Hold all) is refused, nothing changed, naming the two ways: --only lets this braid run and leaves the programme held, until its next hold; --programme <slug> [--first <n>] ends the programme's hold, with that braid first in its line. A braid's own hold outlives its programme's release. --all: ends Hold all, other holds stay",
    "  pause <number> --hold \"<words>\" --thread <id>  Record a deliberate hold (yours or the PM's): no provider, no resume time, never stalled; shows paused with your words until braid resume (--waits-for \"<what>\": what it waits for; --by user|pm|coordinator: who held it); the running board sends the braid's threads (not --thread's), its coordinator and its PM the hold text and counts their Held: replies, signed in to T3 stopping the working threads first; a limit pause it replaces comes back with braid resume",
    "  pause --all --hold \"<words>\"  Hold all in this repository: one switch (holds/all.json on braid-records) over every open braid, later ones too; a braid with a hold of its own, or its programme's, stays held by that after Go all; older versions of braid read it from a mark per braid (--waits-for, --thread: left untold, --by user|pm|coordinator); the running board sends the hold texts and counts the Held: replies",
    "  pause --programme <slug> --hold \"<words>\"  Hold a programme with one switch: the hold: line of its plan on pm/<slug>, one commit, over every open braid of it, later ones and its sprinters' too, with no record on any braid; started braids go to the front of its line; refused, nothing held, when the remote can't be reached; a braid's own hold stays (--waits-for, --by pm|user, --thread: the plan's PM thread unless given). The board, its limit pause, resume, nudges, reminders and wakes honour it like any hold",
    "  programme take <programme_name> | --new \"<short_title>\"  The PM's programme: prints the goal, the plan, the decisions, how each braid stands, what waits for the PM and what it may merge, and makes the calling thread its PM (refused while another one works); --new makes the plan on pm/<slug>",
    "  programme pm [<programme_name>]  Where the PM of a programme is: its thread's link and whether it is at work; when that thread is gone, another thread with the PM's title, or how to start a new one",
    "  programme add-braid <programme_name> \"<short_title>\" --brief <brief_file> [--after <braid_id>]  Plans a braid on its own branch with that brief and puts it last in the programme's line; --after: it waits until that braid is merged",
    "  programme start-next <programme_name>  Starts braids of the line as the board's Start does, a started one is told to go on, or gets a new owner when its thread is gone, as many as the programme's limit and the places allow; or says why none",
    "  programme limit <programme_name> <number>  Sets how many braids of the programme may run at once; what runs goes on",
    "  programme log <programme_name> \"<text>\" | --file <plan_file> | --hand-off <file>  Puts a decision, the plan (the section Plan of the programme's file, not the whole file), or the hand-off to the next PM session beside the programme's plan, with the command as its only writer",
    "  programme close <slug> [--by user|pm]  Record that a finished programme is closed: who and when, as a request on pm/<slug> (key programme-close, answered Close); it answers the PM's open close question when there is one. The board's Close button on a programme with every row done records the same; a programme reads finished from it, or from an older plan's state: done. Never writes the PM's branch",
    "  programme autonomy <slug> [<preset>|none [--until <iso|16:30|2h> [--then <preset>]] [--by user|pm]]  The programme's autonomy (0173): without a preset prints autonomy: in the plan on pm/<slug>, the preset in force now and when it changes, then that preset's text as origin/main has it (a project file replaces a shipped one), so the PM reads its table; with one, checks the presets exist and the time is to come, and writes one commit on pm/<slug> (on origin while the PM's worktree has the branch) that changes the autonomy: line and adds a change-log line; none removes it (the project default runs). Past the until-time the then-preset runs, else the project default",
    "  resume <number>             Clear a braid's pause and print what was cleared; --limit resumes a limit pause only, never a hold: the board's record is cleared and each paused agent gets its resume text by code (a send that fails stays pending and the board retries it); --limit --all: every board pause of the repository, a PM-run braid by one message to its PM; a cleared hold (one braid's own, or --programme <slug> [--first <n>]: the programme's, leaving a braid's own; a braid held only by its programme is refused as by braid release) sends the go texts the board's Go sends (a thread still unreachable after a retry, such as an archived one, is named, its coordinator is told instead and an FYI shows it on the board; exit 1 only when no thread got the go); --all-holds (Go all): end Hold all and send the go texts, leaving other holds and limit pauses; every resume is refused while .braid/pauses.json is unreadable",
    "  brief <id> <section>       Set a section of brief.md from --file <path>, --file - or --text",
    "  log <id> <text>             Append an entry to this thread's log and git add it (staged, not committed; --thread (else T3CODE_THREAD_ID, else the user log), --checkpoint, --file; a lone - as the text reads stdin; --commit commits it with this thread's other staged log files and pushes). While the item's PR, or the PR of the branch checked out here, is handed over or accepted at its head, --checkpoint writes to braid-records instead (braid handoff <number> prints it; public, checked as there) and stages nothing, and --commit without it is refused",
    "  report <id>                 Write report.md from --file <path>, --file - or --text (--append adds)",
    "  import-backlog              Turn backlog/ tasks into braids/ (--dry-run: print only; backlog/ is never touched)",
    "  check                       Check every brief under braids/ and BRAID.md (a placeholder left in its front matter: a value that is only a <…>, or a <…> text of braid's template; with braids/, a missing BRAID.md or required key gate, main, ci, models); list each error with its file (exit 2 on any). From braid 0091 (BRAID.md evidence-from moves the cutoff) a Completion box without a Proof: line on the next line is an error; from braid 0124 (or a later evidence-from) so is a strand's or story's report.md without a non-empty ## Impact. A brief stored Done whose started item has no Done on the record warns, as do an unknown related or dependency id, dependencies in a circle and unticked boxes beside a report.md. --plan <file>: check a programme's plan file (pm/<slug>.md) instead, each row against its braid as the record reads it (a row that says dropped while its braid isn't is noted); an error names its line, and hold: or state: held warns (record holds with braid pause --programme), and so does a next over 120 characters (it still passes). --changed <base>: also check the relative links of the Markdown under braids/ that changed since <base> (for a plan-only CI path, docs/ci-plan-only.md)",
    "  status <number> [--fresh]   One line per strand: status, lane (as the board shows it; stale on the braid's line when nothing is moving it), ask:<key>, branch, PR, ci checks, T3 thread, and under it every open request of the item with its name (reads GitHub and T3, no fetch; GitHub's pull requests and T3's answers may be up to 30 s old, --fresh reads them now)",
    "  next <number>               The next strand to run, or why none is ready",
    "  start <id> [--force] [--no-worktree] [--thread <id>]  Create the strand branch from its braid branch, push it, add a worktree, and record the start on braid-records (--no-worktree: only the branch, pushed and recorded, no worktree; a held braid, or one whose hold can't be read, is refused, with --force too (release it first); --force: skip the ready check; --thread: the coordinator's thread). A request the user can see stays open and is named",
    "  launch <id> --role worker|review|research|sprinter  Prepare one subagent launch (reviewer is review; --pr takes a number on the item's own branch, or a PR's full URL, which also takes an extra PR of the item on another branch) and print the delegate_task input as JSON: nothing is started when T3 Code is missing or older than 0.1.2 or BRAID.md has a placeholder left, a worker or sprinter on a held braid is refused, the role's limits check (exit 3 on pause, nothing started), for a worker with braid pace on a free place (exit 4 without one: nothing started, no branch, the braid back in its programme's line; an item worked on in the last 24 hours (an answer counts) goes ahead, any other waits like a new one, a braid marked to go back starts no next strand and goes into its line, behind the started braids there that the setting puts higher, and --over-places launches one the user asked for by name), for a worker the item branch pushed with no worktree and the start recorded, the model from BRAID.md models by tier and kind, the title and the first message (--thread: the coordinator's thread; review: --pr <n>|<PR url> [--focus <text>]; research: --question <text> [--decision <text>] [--time-box <text>]; sprinter: a fast-lane sprinter for a tier S story labelled sprinter, shared checkout, on models.sprinter or else models.coordinator, needs --thread <the PM's thread>, is refused with a fourth fast-lane fix in flight under it or while a worktree has the story's branch checked out, and warns when no running programme's plan names that thread). With --child <thread id> it records the child delegate_task returned, with its role, as braid review does",
    "  review <id> --thread <id>   Record a reviewer subagent's thread with the folder and branch T3 gives for it: the board and status show the review while it runs, clean removes that checkout once it has reported. A checkout that is the main one, yours, the thread's parent's or another recorded thread's is not recorded: clean keeps it and says why",
    "  times [<id>] [--since <date>]  How long each item took, read-only: launched (braid start or launch), PR opened, handover and merged (GitHub) as spans from the launch, a braid with its strands and a total; a time with no record is named",
    "  decisions <id> [--since <date, ISO time or sha>]  List the Decided: log entries of a braid and its strands (or of one strand) and their requests, waits aside, answered by you or the PM (from braid-records), oldest first; --since <YYYY-MM-DD> keeps that day and later, a time (2026-11-20T14:00Z) or a commit only what came after",
    "  accept <id> [--head <sha>] [--merge [--preset|--programme]]  Accept an item after checks: records the acceptance on braid-records and commits nothing on the PR's branch; the item is Done once its PR merged, and a merge it makes or finds is recorded as Done on braid-records. A strand after its merge (--merge merges the reviewed head first; --preset makes it a merge under the braid's autonomy preset, refused unless the preset's merge value allows this PR, and for a PR into main of a braid that is a row of a running programme, whose merge into main is --programme's; the BRAID.md merge-gate command, if any, runs last and a non-zero exit refuses the merge; --programme (a story or final PR into main) makes it a merge under the programme's autonomy, refused unless the braid is a row of a running programme whose preset now, read from origin/pm/<slug>, has merge: all; --log adds a braid log entry on the braid branch), a story or final PR at its reviewed head (--merge merges that head; --review <url> names the review comment; the acceptance is also posted on the PR). From braid 0091 (BRAID.md evidence-from) refused when report.md lacks ## Verified or ## Assumed or not checked, or either is empty. Refused, naming them, while a request the user can see is open on the item (asked of the user, forwarded or asked by the PM); withdraw a stale one with its reason",
    "  ci <number> [--timeout <minutes> | --once]  Wait for the braid branch's CI (reads only): each check is answered by the newest commit from the tip down to the newest one outside braids/ and epics/ that has a run for it (else a merge commit's second parent), and a cancelled run stays pending while a newer commit may still run it: exit 0 green, 1 a ci check failed (as soon as one is seen), 2 no run within 5 minutes or an error, with ci: all every reported check is waited for after a 2-minute start grace, 3 still running when --timeout (minutes, default 30) is up: call again; --once reads once and never waits; braid wait <number> without --for, --until or --lift still runs it and names braid ci",
    "  pr wait <number|PR url> [--item <id>] [--head <sha>] [--timeout <minutes>]  Block until every check on a PR's head has finished, for agents that can't watch a PR (reads only): prints one line per check (name, conclusion, link); with ci names in BRAID.md only those count and each must have reported, one that never does within 5 minutes is exit 2; a failed read is tried again at the next poll; with ci: all or no names, a finished set reads green only after a 2-minute start grace. Exit 0 all green, 1 a check failed, 2 no answer (closed or merged PR, no such PR, not signed in, no permission, gh not installed, five failed reads in a row, a ci check never reported), 3 still running, or GitHub not read, at --timeout (minutes, default 20), 4 the head moved away from --head (or the first head seen; both are printed)",
    "  gate [--braid] [--no-wait] [-- <command>...]  Run BRAID.md's worker gate (--braid: the braid gate; none runs nothing), or the command after --, at the root of this checkout, at most two at once on this machine: with both gate slots held it says who holds them and waits up to 10 minutes, then exits 75 with nothing started: run it once more (--no-wait: exit 75 at once); else exits with the command's code",
    "  facts <pr number|PR url> [--item <id>]  The stop-case diff facts of a PR (dependency, process, deleted tests, skip markers, size), each with its case, and the BRAID.md merge-gate, if any, with whether it runs on this PR's merge",
    "  recap <id>                  A draft recap and braid log line from report.md, the Decided: entries and answered requests, the PR (head, checks) and the facts, to edit",
    "  handover <id> --head <sha>  Open a review request after checking the PR is open, at that head and green; prints its name (yellow-bear-7f3k) and the recap draft (--context-file <file>|- or --context <text>, required: what is merged and why, readable without the chat; past 400 characters in parts that each open with a bold label; --thread, else the host's T3CODE_THREAD_ID, else it warns; --to pm); the context is public: a local path, this machine's user or host name, a Tailscale name or an IP address in it is refused",
    "  ask <id> <text>             Open a request for what the coordinator needs from you and print its name (yellow-bear-7f3k: two words to say aloud and the four characters of its code q-7f3k) (--kind question|decision|plan|action|fyi (fyi: something to see, blocking nothing; look is the older spelling), --option <text> repeated for the likely answers A to D, --context-file <file>|- or --context <text> (Markdown, at most 4000 characters; required, readable without the chat, except for a wait on another braid or a timed wait; past 400 characters in parts that each open with a **bold label**), --key <stop case>, --thread (the thread the answer wakes; else the host's T3CODE_THREAD_ID; with neither it warns on standard error), --file -; prints what it unblocks and decide|do|merge|FYI; --to pm: the PM answers first, from the braid's PM-run line; --to <braid number>: another braid's coordinator, reminded by the running board after 1 h, 3 h more, then every 6 h; --to self --done-when time:<iso>: a timed wait, nobody asked: the card shows Waiting until <time>, no push, no stall until then, the board's wake ends it; --done-when answered|pr:<n>|braid:<number>|time:<iso>: met when that PR merges, that braid is Done on origin/<main>, that time comes; the running board then wakes the asking thread once). A question withdraws nothing, so any number stay open on an item; a wait replaces its asker's wait to that braid, a timed wait its timed wait from the same --thread (another thread's stays open). Finds the item on any branch, on origin/<main> or in the record. The PM's own: --by pm on a braid, or ask pm/<slug> for the programme (--kind action: something only you can do, a coordinator may open one too; --about <braid>|<strand>|<row of its plan>: what the programme's question is about, checked, so the panel files, filters and folds it with that braid; without it the question is the programme's own and the output suggests an --about when the text names exactly one); --before-start: the braid can't start without the answer, so it stays in the Questions panel while the braid is queued, held or not started; a PM request marks its braid's card and is pushed with a Thread button for the PM thread; its texts are public: a local path, this machine's user or host name, a Tailscale name or an IP address in them is refused",
    "  forward <name>|<id>         The PM hands a request addressed to it on to you (an id with several to forward lists them and needs the name): it reaches you as the PM's ask (the programme's Needs you; a braid with no programme: its card's mark, a handover: a PR to merge) at once, and is pushed with a Thread button for the PM's thread (the merges one PM forwards are one push listing them), while the braid is paused or held only after braid resume (--note <text>); a wait to another braid is never forwarded; the note is public: a local path, this machine's user or host name, a Tailscale name or an IP address in it is refused",
    "  answer <name>|<id> [<answer> [--change]|--ack|--dismiss]  --ack: the user saw an FYI (answered, nobody woken); --dismiss: the user closes any request without an answer (withdrawn; the board tells the asking thread once). Else record the answer on braid-records, never on a braid branch: the text after the name or from --file <file>|- (--log is the same), a lone letter of a stored option (A, any case) recorded as that option and one naming none refused, who answered (--from user|pm|coordinator; pm needs --reason <why>; without --from a request --to pm that wasn't forwarded records the PM, any other the user); a wait (to a braid, or timed) takes no --from: met, by the coordinator, when its condition holds now, else refused (done when answered: answered by the coordinator); an answer recorded outside the asking thread (--thread, else T3CODE_THREAD_ID, says where) makes the running board wake that thread once with it, and the PM that forwarded the request; a wake that can't go is recorded with its reason; an id acts only when one request is open for it (--by coordinator|pm picks the asker's; pm/<slug>: the PM's); with several it lists their names with their kinds, changes nothing and needs the name. An already closed request is refused, with who closed it, whether the agent was told, whether its thread runs or changed since, and whether the PR merged; --change (with its name) records a new answer to it all the same, the user's, or with --from pm --reason the PM's to change its own: both answers stay on the record, braid undoes nothing, and the board tells the agent what changed. A wait and a T3 approval take none; the answer and the reason are public: a local path, this machine's user or host name, a Tailscale name or an IP address in them is refused",
    "  withdraw <name>|<id> --why <reason>  Withdraw a request no longer needed; it stays on the record as withdrawn with the reason (an id as for answer: --by coordinator|pm, the name when several are open); the reason is public: a local path, this machine's user or host name, a Tailscale name or an IP address in it is refused",
    "  eta <name> <duration|time> [<why>]  The addressee of an open request (another braid's coordinator; the PM for a request to the PM, or with --by pm) says when it expects to get to it: a duration (2h, 90m, 1h30m, 2d) or a time (16:30, today or tomorrow; 2026-11-24T09:00; with no zone it is this machine's local time); sets its estimate and records an eta event with the why; a later call moves it; refused on a closed request. The running board reminds no sooner, and reads the wait as stalled once it passes; the why is public: a local path, this machine's user or host name, a Tailscale name or an IP address in it is refused",
    "  snooze <name>|pm/<slug> --until <when>|--lift  The user puts off one question, or a whole programme (its questions and any opened until then), until a time (0183/C): out of the board's list, counts, card needs and pushes, and it comes back by itself; tomorrow, <n>d, next-week and a date mean 09:00 local time, or give <n>h, \"<date> <hh:mm>\" or an ISO time (not past, at most a year ahead). The board tells the asker once that it is no answer. --lift brings it back at once and sends nothing. Record one only when the user said so",
    "  requests [<name>] [--fresh]  List the open requests on braid-records: name, item, kind, age, what it blocks and decide|do|merge|FYI, who asks or whom it is for, done when, expected by, text, its options as A. lines and whether context is stored; with a name (yellow-bear-7f3k, yellow bear 7f3k, 7f3k or q-7f3k in any case; yellow bear alone for an open one): that request's whole history (each event's time, who and text); --closed [--since <YYYY-MM-DD>]: the closed ones, newest first, with state, who closed them and the answer; the record is not fetched again within 30 s of the last fetch and GitHub's pull requests may be up to 30 s old, --fresh fetches and reads them now",
    "  queue [<number>|P<row> [--at <place>]]  The queue of a programme (0162/B, 0171): one ordered list, queue: in the plan file on pm/<slug>, the braids the PM's runner starts or continues, in order. braid queue <number> puts a Planned or started braid of a running programme's rows in its line (last, or at --at <place>), one commit to pm/<slug> that changes only the queue: lines; a started one reads Queued (started n/m) once nothing of it runs; P<row> holds a place for a plan row with no braid yet (taken once its braid is Planned); refused for a strand, a braid in no programme (start it with braid launch or the board's Start), one Backlog, Done or Dropped, or one already in the line. braid queue alone shows each programme's line: place, braid, title, since (--programme <slug>: one). --order <n>|P<row>,... reorders a line (each item once); --take [--programme <slug>] prints the first startable braid (the number alone; stderr says start or continue and the message for its coordinator) and takes it out, then the braids of old --for pm records; --take <number> takes that braid, wherever it stands; with braid pace on a take needs a free place unless the braid's next step needs none (its PR waits, the final PR), started braids go before new ones, and --take <number> --over-places takes one the user asked for by name all the same; a held programme's line gives only a braid let go with braid release <number> --only; a worker launch of a Planned braid in a line takes it out, of a started one is refused. While the PM's worktree has pm/<slug> checked out, the commit goes on origin/pm/<slug> only and the PM pulls. The old braid queue <number> \"<what>\" --for pm and --lift still work: they are braid wait <number> --for pm and --lift",
    "  unqueue <number>            Queued → Planned: takes the braid out of its programme's line (one commit to pm/<slug>), its plan kept (--programme <slug>); a card \"not in the line\" has its old wait for the PM's go lifted",
    "  wait [<number> [\"<what>\"] --for pm [--at <place>] | <id> [\"<what>\"] --for <braid number> | --until <iso|16:30|2h> --thread <id>]  The mid-way wait of a started braid (0162/B, 0171): --for pm the PM's go, a slot: it puts the braid in its programme's line (the end, or --at), a commit marked (by the coordinator) and no wait record, so it leaves Working once nothing of it runs (refused for a braid in no programme, naming --until and braid ask --to pm; --until with it is refused); --lift [--by pm|coordinator] ends a wait for the PM's go recorded before 0171, and braid launch on the braid ends it too. --for <braid> another braid (what braid ask --to <braid> --done-when braid:<braid> writes: met when that braid is Done, reminded after 1 h, 3 h more, then every 6 h), --until <time> a time (what braid ask --to self --done-when time:<iso> writes: the board's wake ends it; opened after checks failed, it also says they are expected: no failed-checks alarm until then); both stay Working, taking a slot, with the card saying what on. braid wait alone lists the open waits: item, what on, since, until, the whole thread id, what. The old braid ask forms still work and name braid wait; the words are public: a local path, this machine's user or host name, a Tailscale name or an IP address in them is refused",
    "  worklist [<id>...] [--all] [--thread <id>] | done <id>... [--thread <id>] | threshold [<n>|off]  The agents' messages the running board took from this PM's or coordinator's queue when more than the threshold waited (--thread, else the host's T3CODE_THREAD_ID): the open ones by braid, the newest first, older ones of the same braid marked older, how many are still on their way and whether the thread is held; with ids, those in full; done marks what was dealt with; --all: every entry of the last 7 days with its state; threshold: how many may wait before the board moves them, for every project on this machine (~/.braid/worklist.json, 10 by default; off: the board starts no sweep)",
    "  long <id> <duration|time> [<what>] --thread <id>  A thread starting a long job declares its expected runtime with a margin (3h, 90m, 16:30): the board marks no Long turn for the turn under way before then (a turn of 60 minutes or more is marked and pushes once)",
    "  note <text> --from <source>  Capture a leftover on the braid-inbox branch and push it (source: 0012/A, review 0012/A, PR #12 or user; --ref <url> repeats; --file -); the branch is public: a local path, this machine's user or host name, a Tailscale name or an IP address in it is refused",
    "  note --idea <text>          Capture an idea on the braid-inbox branch and push it (from: user unless --from; --file -)",
    "  inbox                       List the open inbox entries: kind, id, age, source, passed, title (--leftovers, --ideas, --all adds taken and dropped, --no-fetch)",
    "  inbox show <id>             Print one inbox entry in full, with the item folder its source names",
    "  inbox take <entry>... --into <braid id>[,<braid id>...]  Mark entries taken into braids (one commit on braid-inbox)",
    "  inbox pass <leftover>...    Pass leftovers over in a sweep: passed + 1; at 2 the leftover is dropped (an idea is refused)",
    "  inbox drop <entry>... --why <reason>  Drop entries with a reason",
    "  inbox reopen <entry>        Bring a dropped or taken entry back to open (why and into removed, passed 0)",
    "  clean [<number>|<id>] [--yes] [--fresh] [--sizes] [--own-artifacts]  Remove worktrees and local branches of merged items (kept folders get a size only with --sizes; a dry run without --yes, which may read GitHub and T3 up to 30 s old, --fresh reads them now; merged: in origin/<base> or at or behind the merged PR's head; never loses uncommitted or unpushed work or deletes a checked-out branch, keeps the main checkout, this one and every folder a T3 thread has, idle or not, or may have, and says why it keeps one; a finished item's own recorded children keep none once they have stopped, nor does a reviewer or PM's checker that has reported, also while its item runs, once its commit is on origin (with a number or id: the item's reviewers and the checkers whose title names exactly it); a removal that was stopped is finished by the next run; progress on stderr; `<id>` reads only that braid; with --yes a merged item whose record lacks Done gets it on braid-records). Files git ignores go with a removed folder. Also the worktrees and branches of Dropped items once their commits are on origin; an item whose PR closed without a merge keeps its own until it is Done or Dropped. Without a number also unrecorded t3-* checkouts whose commit is pushed (and, on a branch, merged), finished plan-* worktrees and pm-* worktrees of done or stopped programmes, orphan folders git no longer lists that are empty or match a commit on origin (others kept with their size), T3 read once more when it didn't answer, and one line per worktree kept. Also the artifacts of braids Done or Dropped for over 14 days (BRAID.md artifacts-keep: 30 days, or never) in ~/.braid/artifacts/<repo>, keeping every file the project's texts cite on any branch, and only once --own-artifacts has recorded that no other project uses that folder. Also lists Claude's scratchpads (the temporary folder of each Claude chat) and removes, for good, those of this project's workers, reviewers, researchers, sprinters and checkers that ended over 7 days ago with no newer file; every other chat's is only listed. A whole-project --yes run records what it kept in .braid/leftovers.json, for braid doctor and the board",
    "  doctor [--json] [--clean] [--all]  Read-only: first whether this computer and this repository are ready for braid, one line per check (fine, missing or can't tell, with what to do; exit 1 when something braid needs is missing): git, gh and its sign-in, a GitHub remote, T3 Code (installed, 0.1.2 or newer, running), braid's T3 sign-in, a provider, the skills, a running board and, with a Claude provider, the wait settings and the ## braid section (advice), BRAID.md complete. Then the folders the last braid clean --yes kept (path, item, why, size; --clean: a dry run of braid clean now, minutes), the free space of each drive holding the checkout or a worktree folder with a warning below BRAID.md disk-low (default: the larger of 10 GB and 5 %), and the sizes of ~/.braid/artifacts (this project's, its largest items, all) and ~/.braid/nuget, and the artifacts braid clean deleted lately; this project, or with --all every listed one; it removes nothing",
    "  board                       Open the board in the browser; after it starts it prints what braid doctor finds missing (--no-open: only print the address; --no-pause: show the limits but don't pause or resume agents, and turn off the wake of a request whose done-when holds, with its reminders, nudges and hand-off asks, start no clean sweep and settle or archive no thread; --demo: sample data, never pauses, --demo-not-ready: a project with problems, --demo-pace on|shadow|off: the demo with the pace in that mode; --host tailscale: also on this machine's Tailscale address, for its owner only; --port <n>: both listeners on that port; --url [--port <n>]: print the running board's address with its token, from ~/.braid/board-<port>.url, (also of a busy board, noted on stderr), or say that none runs; --service: the run of the task below)",
    "  board service <sub>         Windows: the board as a Task Scheduler task of yours, started at logon, again every 5 minutes if it stopped, no window: install [--port <n>, default 8765] [--host tailscale] (from your checkout), remove, stop (disables the task, so it stays stopped) and start (enables and runs it), restart [stop, start and restart take --if-installed: nothing when no task], status (state, last result (the previous run's while it runs, shown as previous run:), port, address, the running board's version against this one or busy, the acting leases it and other boards hold, its log ~/.braid/board-<port>.log); elsewhere it points to the systemd recipe in docs/board.md",
    "  notify [setup|test|off]     Phone pushes from the running board over ntfy: setup [--topic <t>] [--server <url>] [--new-topic] once per machine, test sends a push, then one it clears, off stops them; alone: the state (token only from BRAID_NTFY_TOKEN)",
    "  notify send <line> --thread <id>  The PM's own push, sent at once without the board: the line (200 characters at most), with a Thread button for the thread (--programme <slug>; a newer line of a programme replaces the older; off, not set up or a failed send: says why, exit 0)",
    "  t3 login [--url <origin>]   Sign braid in to T3's MCP at Full access, for the board and the commands that read T3: opens T3's approval page, takes the answer on a one-off 127.0.0.1 port and keeps the token only in the OS secret store (5 minutes to approve; --url: T3's address, local only unless braid t3 set --local-only off, then https only)",
    "  t3 logout                   Sign the board out of T3: revokes \"braid board\" in T3 and deletes the sign-in here (if T3 can't be reached: deleted here, revoke it in T3's Settings)",
    "  t3 status                   Whether the board is signed in to T3, at which address and until when, and the two settings in ~/.braid/t3.json; never the token",
    "  t3 set [--access auto|cli] [--local-only on|off]  The two T3 settings: access auto (the sign-in when signed in, else the t3 command line) or cli (always the command line); local only on (a local T3 address only) or off (also https elsewhere)",
    "  projects add [<path>]       Add a project to this machine's list in ~/.braid/projects.json (its main checkout; --name <n>, --port <n>) and print its readiness",
    "  projects remove <name>      Remove a project from the list",
    "  projects list               Each listed project: name, path, port and readiness (GitHub not checked)",
    "  help                        Show this help",
    "",
    "Options:",
    "  --version                   Print the version",
    "  --help                      Show this help; after a command, that command's lines",
    "",
    "new and strand new also take --status, --labels, --dep, --order, --related, --delivery and --autonomy (braids),",
    "--slug, and --no-fetch (skip git fetch before choosing the number or letter; new then reserves nothing).",
    "",
  ].join("\n");
}

export interface Output {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

function fail(code: number, message: string): Output {
  return { code, stdout: "", stderr: `error: ${message}
` };
}

const BRAID_COMMANDS = new Set(["autonomy", "limits", "pace", "pause", "programme", "resume", "hold", "release", "decisions", "times", "note", "inbox", "ask", "answer", "withdraw", "forward", "eta", "snooze", "requests", "queue", "unqueue", "wait", "import-backlog", "check", "list", "view", "new", "strand", "edit", "backlog", "drop", "brief", "log", "report", "title", "handoff", "worklist"]);

async function dispatch(command: string, args: readonly string[], cwd: string, root: string): Promise<string | Said> {
  switch (command) {
    case "autonomy":
      return (await import("./commands/autonomy.js")).autonomyCommand(root, args);
    case "limits":
      return (await import("./commands/limits.js")).limitsCommand(root, args);
    case "pace":
      return (await import("./commands/pace.js")).paceCommand(root, args);
    case "programme":
      return (await import("./commands/programme.js")).programmeCommand(root, args);
    case "pause": {
      const m = await import("./commands/pauses.js");
      const out = m.pauseCommand(root, args);
      return `${out}${m.holdWarnings()}`;
    }
    case "times":
      return (await import("./commands/times.js")).timesCommand(root, args);
    case "decisions":
      return (await import("./commands/decisions.js")).decisionsCommand(root, args);
    case "note":
      return (await import("./commands/inbox.js")).noteCommand(root, cwd, args);
    case "inbox":
      return (await import("./commands/inbox.js")).inboxCommand(root, args);
    case "ask": {
      const since = new Date();
      const asked = (await import("./commands/requests.js")).askCommand(root, args, { say: (text) => void process.stdout.write(text) });
      const unreached = await (await import("./commands/owners.js")).wakePm(root, args, since);
      const out = unreached === null ? asked : `${asked}${unreached}\n`;
      // 0162/B: a wait on another braid and a timed wait are braid wait now; the old forms still work and name it.
      const note = (await import("./commands/waitfor.js")).oldAskWait(args);
      return note === null ? out : { stdout: out, stderr: `${note}\n` };
    }
    case "answer":
      return (await import("./commands/requests.js")).answerOrChange(root, cwd, args);
    case "withdraw":
      return (await import("./commands/requests.js")).withdrawCommand(root, args);
    case "forward":
      return (await import("./commands/requests.js")).forwardCommand(root, args);
    case "requests":
      return (await import("./commands/requests.js")).requestsCommand(root, args);
    case "eta":
      return (await import("./commands/requests.js")).etaCommand(root, args);
    case "queue":
      return (await import("./commands/queue.js")).queueCommand(root, args);
    case "snooze":
      return (await import("./commands/snooze.js")).snoozeCommand(root, args);
    case "unqueue":
      return (await import("./commands/queue.js")).unqueueCommand(root, args);
    case "wait":
      return (await import("./commands/waitfor.js")).waitForCommand(root, args);
    case "check": {
      if (args[0] === "--plan") {
        if (args.length !== 2) {
          throw new UsageError("usage: braid check --plan <file>");
        }
        const file = resolve(cwd, args[1] ?? "");
        let text: string;
        try {
          text = readFileSync(file, "utf8");
        } catch {
          throw new UsageError(`braid check --plan: can't read ${args[1] ?? ""}`);
        }
        const { parsePlan, planNotes } = await import("./braids/plan.js");
        const { recordStatuses } = await import("./commands/braids.js");
        const { readHoldLine } = await import("./braids/holds.js");
        const plan = parsePlan(text, args[1] ?? "");
        // 0180: the plan's `hold:` line is the programme's hold. One written by hand holds too, but the board tells nobody of it.
        const said = [...(plan.hold === null || readHoldLine(plan.hold.words).who !== null ? [] : ["hold:"]), ...(plan.state === "held" ? ["state: held"] : [])];
        const warning = said.length === 0 ? "" : `warning: ${args[1] ?? ""}: ${said.join(" and ")} written by hand holds the programme, but the board tells its threads nothing; hold it with braid hold --programme ${plan.programme} "<words>" (braid release --programme ${plan.programme} lifts it)\n`;
        // 0086/G: a row's state is read from its braid's lane; only dropped and stopped are kept by hand. A hand-kept state that disagrees is noted, and the check passes.
        let done: Map<string, boolean | "dropped"> | null = null;
        let statuses = new Map<string, string>();
        try {
          // 0174/A (eybz): each braid from the record (a done event, the moves) and its stored status, wherever it lives; no GitHub.
          statuses = recordStatuses(root);
          done = new Map([...statuses].map(([n, s]) => [n, s === "Dropped" ? "dropped" : s === "Done"]));
        } catch {
          // the braids can't be read here (not in a project): only rows without a braid are checked
        }
        // 0162/B, 0171: the line holds Planned and started (Working) braids, and rows still being planned (a row item whose braid is Backlog);
        // a braid that is Done or Dropped (as the record reads it, 0174/A), or a braid item that is Backlog, is refused.
        const { queueRefusal } = await import("./braids/plan.js");
        const refused = plan.queue.flatMap((e) => {
          const why = e.braid === null ? null : queueRefusal(statuses.get(e.braid), e.row !== undefined);
          return why === null ? [] : [`${e.row === undefined ? "" : `row ${e.row}: `}braid ${e.braid ?? ""} is ${why}`];
        });
        if (refused.length > 0) {
          const { FormatError } = await import("./braids/frontmatter.js");
          throw new FormatError(args[1] ?? "", `queue: ${refused.join(", ")}: the line holds Planned and started braids only (braid unqueue, or the runner's braid queue --take, takes one out)`);
        }
        // 0173/A: the presets autonomy: names exist here (the shipped ones and the project's autonomy/*.md).
        const { autonomyPresets } = await import("./braids/plan.js");
        const { availablePresets } = await import("./braids/autonomy.js");
        const available = availablePresets(root);
        const unknown = autonomyPresets(plan.autonomy).filter((n) => !available.has(n));
        if (unknown.length > 0) {
          const { FormatError } = await import("./braids/frontmatter.js");
          throw new FormatError(args[1] ?? "", `autonomy: preset ${unknown.join(", ")} does not exist; available: ${[...available.keys()].join(", ")}`);
        }
        const notes = planNotes(plan, done, false).map((n) => `note: ${args[1] ?? ""}: ${n}\n`).join("");
        // 0169: the programme card clamps Next to one line.
        const long = plan.next !== null && plan.next.length > 120 ? `warning: ${args[1] ?? ""}: next is ${plan.next.length} characters; the programme card shows one line of it, keep it to 120 or fewer\n` : "";
        return { stdout: `plan OK: pm/${plan.programme}, ${plan.state}, ${plan.rows.length} row${plan.rows.length === 1 ? "" : "s"}\n`, stderr: warning + long + notes };
      }
      let linkErrors: readonly string[] = [];
      if (args[0] === "--changed") {
        if (args.length !== 2 || (args[1] ?? "").startsWith("-")) {
          throw new UsageError("usage: braid check --changed <base> (the base is a commit or branch; --plan and --changed don't combine)");
        }
        linkErrors = (await import("./braids/links.js")).checkChangedLinks(root, args[1] ?? "");
      } else if (args.length > 0) {
        throw new UsageError(`braid check takes no arguments, or --plan <file>, or --changed <base>; got: ${args.join(" ")}`);
      }
      const result = (await import("./braids/check.js")).checkBraids(root, { record: true });
      const { braidMdErrors } = await import("./braids/braid-md.js");
      const errors = [...braidMdErrors((await import("./braids/store.js")).fsTree(root)), ...result.errors, ...linkErrors];
      const warnings = result.warnings.map((w) => `warning: ${w}\n`).join("");
      if (errors.length > 0) {
        throw new CheckError(errors, warnings);
      }
      return { stdout: `braids OK: ${result.braids} braids, ${result.strands} strands\n`, stderr: warnings };
    }
    case "import-backlog": {
      const extra = args.filter((a) => a !== "--dry-run");
      if (extra.length > 0) {
        throw new UsageError(`braid import-backlog takes only --dry-run; got: ${extra.join(" ")}`);
      }
      return (await import("./backlog/import.js")).importBacklog(root, args.includes("--dry-run"));
    }
    case "list":
      if (args.includes("--dropped")) {
        if (args.length > 1) {
          throw new UsageError(`braid list --dropped takes no other arguments; got: ${args.join(" ")}`);
        }
        return (await import("./commands/braids.js")).listDropped(root);
      }
      if (args.includes("--open")) {
        const extra = args.filter((a) => a !== "--open" && a !== "--no-fetch");
        if (extra.length > 0) {
          throw new UsageError(`braid list --open takes only --no-fetch; got: ${extra.join(" ")}`);
        }
        return (await import("./commands/braids.js")).listOpen(root, !args.includes("--no-fetch"));
      }
      if (args.length > 0) {
        throw new UsageError(`braid list takes no arguments; got: ${args.join(" ")}`);
      }
      return (await import("./commands/braids.js")).listBraids(root);
    case "view": {
      const ids = args.filter((a) => a !== "--links");
      if (ids.length > 1) {
        throw new UsageError(`braid view takes one id; got: ${args.join(" ")}`);
      }
      return (await import("./commands/braids.js")).viewItem(root, ids[0], args.includes("--links"));
    }
    case "new":
      return (await import("./commands/edit.js")).newBraid(root, args);
    case "strand": {
      const [sub, ...rest] = args;
      if (sub !== "new") {
        throw new UsageError("usage: braid strand new <braid> <title>");
      }
      return (await import("./commands/edit.js")).newStrand(root, rest);
    }
    case "title":
      return (await import("./commands/braids.js")).titleCommand(root, args);
    case "worklist":
      return (await import("./commands/worklist.js")).worklistCommand(root, args);
    case "handoff":
      return (await import("./commands/handoff.js")).handoffCommand(root, args, cwd);
    case "edit":
      return (await import("./commands/edit.js")).editItem(root, args);
    case "backlog":
      return (await import("./board/held-moves.js")).backlogAny(root, args);
    case "drop":
      return (await import("./commands/moves.js")).dropCommand(root, args, {}, true);
    case "log":
      return (await import("./commands/logs.js")).logEntry(root, cwd, args);
    case "report":
      return (await import("./commands/logs.js")).reportItem(root, cwd, args);
    default:
      return (await import("./commands/edit.js")).setBriefSection(root, cwd, args);
  }
}

class CheckError extends Error {
  constructor(
    readonly errors: readonly string[],
    readonly warnings = "",
  ) {
    super(errors.join("\n"));
  }
}

async function braidsCommand(command: string, args: readonly string[], cwd: string): Promise<Output> {
  const root = await rootOf(cwd);
  try {
    const out = await dispatch(command, args, cwd, root);
    return typeof out === "string" ? { code: 0, stdout: out, stderr: "" } : { code: 0, ...out };
  } catch (error) {
    const E = await errorClasses();
    if (error instanceof E.UsageError || error instanceof E.GitError || error instanceof E.LockError) {
      return fail(1, (await import("./commands/outside.js")).whereToRun(cwd, error.message));
    }
    if (error instanceof E.ImportRefusal) {
      return { code: error.code, stdout: "", stderr: error.problems.map((p) => `error: ${p}
`).join("") };
    }
    if (error instanceof CheckError) {
      return { code: 2, stdout: "", stderr: `${error.warnings}${error.errors.join("\n")}
${error.errors.length} error${error.errors.length === 1 ? "" : "s"}
` };
    }
    if (error instanceof E.FormatError) {
      return fail(2, `${error.file}: ${error.message}`);
    }
    throw error;
  }
}

/** The commands that never write a ref: their refs are read once per run (0152/I). */
const READ_ONLY_COMMANDS = new Set(["list", "view", "requests", "status", "check", "autonomy", "decisions", "facts", "inbox", "limits"]);

/** The read commands that load every braid's brief from the working tree. */
const PRIME_COMMANDS = new Set(["list", "view", "requests", "status", "check", "autonomy"]);

/** `~/.braid`, as `braidHome` gives it, without loading its module at startup. */
const braidHomeDir = (): string => join(homedir(), ".braid");

/** `braid clean` without `--yes` writes nothing (0152/F): it reads like the read commands. */
const isDryClean = (argv: readonly string[]): boolean => argv[2] === "clean" && !argv.includes("--yes");

/**
 * The writing commands whose reading comes before their writes (0152/F): a ref read stays valid until a `git` command that may write has run
 * (`gitWrites`), and what Git says about an object id is kept between runs, so the reading part starts few processes and the first write ends the memo.
 */
const WRITING_COMMANDS = new Set(["note", "ask", "answer", "withdraw", "handover", "wait", "eta", "forward", "launch", "accept"]);

/** Those of them that load the braids of the working tree (`ask`, `forward`, `launch`, `accept` look the item up); `note` and `answer` read none. */
const PRIME_WRITING = new Set(["ask", "withdraw", "handover", "wait", "eta", "forward", "launch", "accept"]);

/** Reads `braids/` of the project that holds `cwd` ahead; a folder that isn't a project is left to the command to refuse. */
async function primeFor(cwd: string): Promise<void> {
  try {
    const { findRoot } = await import("./braids/store.js");
    await (await import("./braids/worktree.js")).primeWorkingTree(findRoot(cwd));
  } catch {
    // Not primed: the command reads the files itself.
  }
}

/** The read commands that may use GitHub answers up to 30 s old; `--fresh` makes them read GitHub now (0152/E). */
const FRESH_COMMANDS = new Set(["list", "view", "requests", "status", "clean"]);

/** Takes `--fresh` off a read command's arguments and turns the short GitHub cache off for this run. */
async function takeFresh(argv: readonly string[]): Promise<readonly string[]> {
  if (!FRESH_COMMANDS.has(argv[0] ?? "") || !argv.includes("--fresh")) {
    return argv;
  }
  (await import("./board/ghcache.js")).setFresh();
  return argv.filter((a) => a !== "--fresh");
}

export async function run(args: readonly string[], cwd: string = process.cwd()): Promise<Output> {
  const [first, ...rest] = await takeFresh(args);
  if (first === "--version") {
    return { code: 0, stdout: `braid ${readVersion()}\n`, stderr: "" };
  }
  if (first === undefined || first === "help" || first === "--help") {
    return { code: 0, stdout: helpText(readVersion()), stderr: "" };
  }
  const help = helpFor([first, ...rest], readVersion());
  if (help !== null) {
    return { code: 0, stdout: help, stderr: "" };
  }
  if (BRAID_COMMANDS.has(first)) {
    return await braidsCommand(first, rest, cwd);
  }
  return { code: 1, stdout: "", stderr: `error: unknown command: ${first}\nRun braid help.\n` };
}

/** `braid <command> --help`: that command's lines of the help. */
const commandHelp = (command: string, version: string): string => `${helpText(version).split("\n").filter((line) => line.startsWith(`  ${command} `)).join("\n")}\n`;

/** `braid <command> [<subcommand>] --help`: that command's help lines, or null when the arguments hold no `--help` or the command has no lines in the help. */
export function helpFor(argv: readonly string[], version: string): string | null {
  const [command, sub] = argv;
  if (command === undefined || command.startsWith("-") || !argv.includes("--help")) {
    return null;
  }
  for (const name of sub !== undefined && !sub.startsWith("-") ? [`${command} ${sub}`, command] : [command]) {
    const text = commandHelp(name, version);
    if (text !== "\n") {
      return text;
    }
  }
  return null;
}

/** `braid board --help`: the board's lines of the help. */
export const boardHelp = (version: string): string => `${helpText(version).split("\n").filter((line) => /^ {2}board( |$)/.test(line)).join("\n")}\n`;

/** The commands of a braid's owner and of a programme's PM (src/commands/owner.ts, programme-run.ts): each runs several of today's commands. */
async function ownersCommand(argv: readonly string[]): Promise<void> {
  const [name = "", ...rest] = argv;
  try {
    const root = await rootOf(process.cwd());
    const { traceCommandEvent } = await import("./trace/events.js");
    const { originRepoName } = await import("./braids/repo.js");
    const opts = {
      preflight: async (r: string) => (await import("./braids/setup.js")).launchRefusals(r),
      say: (line: string) => void process.stderr.write(`${line}\n`),
      // The events keep the names of the commands run inside, which the metrics count.
      trace: (inside: readonly string[], startedAt: number) => traceCommandEvent(inside, startedAt, 0, () => originRepoName(root), undefined, { root: () => root }),
    };
    const owner = name === "programme" ? null : await import("./commands/owner.js");
    const out =
      owner === null ? await (await import("./commands/programme-run.js")).programmeRunCommand(root, rest, process.cwd(), opts)
      : name === "take" ? await owner.takeCommand(root, rest, opts)
      : name === "request-place" ? await owner.requestPlaceCommand(root, rest, opts)
      : name === "request-review" ? await owner.requestReviewCommand(root, rest, opts)
      : await owner.deliverCommand(root, rest, process.cwd(), opts);
    process.stdout.write(out.stdout);
    process.stderr.write(out.stderr);
    process.exitCode = out.code;
  } catch (error) {
    const E = await errorClasses();
    if (error instanceof E.UsageError || error instanceof E.GitError || error instanceof E.PublicTextError || error instanceof E.LockError) {
      process.stderr.write(`error: ${(await import("./commands/outside.js")).whereToRun(process.cwd(), error.message)}\n`);
      process.exitCode = 1;
      return;
    }
    if (error instanceof E.FormatError) {
      process.stderr.write(`error: ${error.file}: ${error.message}\n`);
      process.exitCode = 2;
      return;
    }
    throw error;
  }
}

async function dispatchMain(given: readonly string[]): Promise<void> {
  const argv = await takeFresh(given);
  const help = argv[0] === "board" ? null : helpFor(argv, readVersion());
  if (help !== null) {
    process.stdout.write(help);
    return;
  }
  if (argv[0] === "board") {
    if (argv.includes("--help")) {
      process.stdout.write(boardHelp(readVersion()));
      return;
    }
    try {
      if (argv[1] === "service") {
        const out = await (await import("./commands/service.js")).serviceCommand(argv.slice(2));
        process.stdout.write(out.stdout);
        process.stderr.write(out.stderr);
        process.exitCode = out.code;
        return;
      }
      if (argv.includes("--url")) {
        const out = await (await import("./commands/board.js")).boardUrl(argv.slice(1));
        process.stdout.write(out.stdout);
        process.stderr.write(out.stderr);
        process.exitCode = out.code;
        return;
      }
      // The demo reads no repository, so it does not look for one.
      await (await import("./commands/board.js")).runBoard(argv.includes("--demo") || argv.includes("--demo-t3-down") || argv.includes("--demo-not-ready") || argv.includes("--demo-pace") ? process.cwd() : await rootOf(process.cwd()), argv.slice(1), undefined, { setup: async (projects) => (await import("./braids/setup.js")).boardLines(projects) });
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError) {
        process.stderr.write(`error: ${error.message}\n`);
        process.exitCode = 1;
        return;
      }
      if (error instanceof E.FormatError) {
        process.stderr.write(`error: ${error.file}: ${error.message}\n`);
        process.exitCode = 2;
        return;
      }
      if (error instanceof E.ProjectsFileError) {
        process.stderr.write(`error: ${error.message}\n`);
        process.exitCode = 2;
        return;
      }
      throw error;
    }
    return;
  }
  // Before anything is written: a wrong `--thread` id is refused (src/commands/thread-check.ts).
  try {
    // Only a command that names a thread option has anything to check; the rest never load the T3 sign-in.
    let warning: string | null = null;
    if (namesThread(argv[0] ?? "", argv.slice(1))) {
      (await import("./braids/private-text.js")).checkThreadText(argv[0] ?? "", argv.slice(1), process.cwd());
      warning = await (await import("./commands/thread-check.js")).checkThread(argv[0] ?? "", argv.slice(1), process.env);
    }
    if (warning !== null) {
      process.stderr.write(`${warning}\n`);
    }
  } catch (error) {
    const E = await errorClasses();
    if (error instanceof E.ThreadRefusal || error instanceof E.PublicTextError) {
      if (argv[0] === "handoff" || argv[0] === "log") {
        const root = await rootOf(process.cwd()).catch(() => null);
        if (root !== null) {
          (await import("./commands/handoff.js")).keepRefused(root, argv[0], argv.slice(1), process.cwd(), error);
        }
      }
      process.stderr.write(`error: ${error.message}\n`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
  if (argv[0] === "pr" && argv[1] !== "wait") {
    process.stderr.write("error: usage: braid pr wait <number|PR url> [--item <id>] [--head <sha>] [--timeout <minutes>]\n");
    process.exitCode = 2;
    return;
  }
  if (argv[0] === "pr" && argv[1] === "wait") {
    // Same answer-by-exit-code as `braid wait`: an error is 2 (no answer), never 1 (a check failed).
    try {
      const out = await (await import("./commands/pr-wait.js")).prWaitCommand(await rootOf(process.cwd()), argv.slice(2));
      process.stdout.write(out.stdout);
      process.exitCode = out.code;
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError || error instanceof E.FormatError) {
        process.stderr.write(`error: ${error instanceof E.FormatError ? `${error.file}: ` : ""}${error.message}\n`);
        process.exitCode = 2;
        return;
      }
      throw error;
    }
    return;
  }
  // `braid ci` is the braid-branch CI wait (0162/B); `braid wait <n>` without --for, --until or --lift still runs it and names braid ci.
  if (argv[0] === "ci" || (argv[0] === "wait" && !(await import("./commands/waitfor.js")).isWaitVerb(argv.slice(1)))) {
    if (argv[0] === "wait") {
      const n = argv.slice(1).find((a) => !a.startsWith("-")) ?? "<number>";
      process.stderr.write(`note: the CI wait is now braid ci ${n}; braid wait ${n} --for pm|<braid> | --until <time> is the mid-way wait\n`);
    }
    // The exit code is the answer, so an error is 2 (no answer), never 1 (CI failed).
    try {
      const out = await (await import("./commands/wait.js")).waitCommand(await rootOf(process.cwd()), argv.slice(1));
      process.stdout.write(out.stdout);
      process.exitCode = out.code;
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError || error instanceof E.GitError || error instanceof E.FormatError) {
        process.stderr.write(`error: ${error instanceof E.FormatError ? `${error.file}: ` : ""}${error.message}
`);
        process.exitCode = 2;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "gate") {
    try {
      process.exitCode = await (await import("./commands/gate.js")).gateCommand(await rootOf(process.cwd()), argv.slice(1));
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError) {
        process.stderr.write(`error: ${error.message}
`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "init" || argv[0] === "skills") {
    try {
      if (argv[0] === "init") {
        process.exitCode = await (await import("./commands/init.js")).initCommand(argv.slice(1), process.cwd());
      } else {
        process.stdout.write((await import("./commands/skills.js")).skillsCommand(argv.slice(1)));
      }
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError) {
        process.stderr.write(`error: ${error.message}\n`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "notify") {
    try {
      process.stdout.write(await (await import("./commands/notify.js")).notifyCommand(argv.slice(1)));
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError) {
        process.stderr.write(`error: ${error.message}
`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "long") {
    try {
      process.stdout.write(await (await import("./commands/long.js")).longCommand(await rootOf(process.cwd()), argv.slice(1)));
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError || error instanceof E.LockError) {
        process.stderr.write(`error: ${error.message}\n`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "t3") {
    try {
      process.stdout.write(await (await import("./commands/t3.js")).t3Command(argv.slice(1)));
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError) {
        process.stderr.write(`error: ${error.message}
`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "projects") {
    try {
      const out = (await import("./commands/projects.js")).projectsCommand(argv.slice(1));
      process.stdout.write(out.stdout);
      process.stderr.write(out.stderr);
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError || error instanceof E.LockError || error instanceof E.ProjectsFileError) {
        process.stderr.write(`error: ${error.message}
`);
        process.exitCode = error instanceof E.ProjectsFileError ? 2 : 1;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "doctor") {
    try {
      const say = (line: string): boolean => process.stderr.write(`${line}\n`);
      const exit = (code: number): void => void (process.exitCode = code);
      process.stdout.write(await (await import("./commands/doctor.js")).doctorCommand(process.cwd(), argv.slice(1), { progress: say, setup: {}, exit }));
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError || error instanceof E.GitError) {
        process.stderr.write(`error: ${error.message}\n`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "stats") {
    try {
      const out = (await import("./commands/stats.js")).statsCommand(argv.slice(1));
      process.stdout.write(out.stdout);
      process.stderr.write(out.stderr);
      process.exitCode = out.code;
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError) {
        process.stderr.write(`error: ${error.message}
`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "usage") {
    try {
      const out = await (await import("./commands/usage.js")).usageCommand(argv.slice(1));
      process.stdout.write(out.stdout);
      process.stderr.write(out.stderr);
      process.exitCode = out.code;
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError) {
        process.stderr.write(`error: ${error.message}
`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "trace") {
    try {
      const out = await (await import("./commands/trace.js")).traceCommand(argv.slice(1));
      process.stdout.write(out.stdout);
      process.stderr.write(out.stderr);
      process.exitCode = out.code;
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError) {
        process.stderr.write(`error: ${error.message}
`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }
  if (["take", "request-place", "request-review", "deliver"].includes(argv[0] ?? "") || (argv[0] === "programme" && ["take", "pm", "add-braid", "start-next", "limit", "log"].includes(argv[1] ?? ""))) {
    await ownersCommand(argv);
    return;
  }
  if (argv[0] === "launch") {
    if (argv.includes("--help")) {
      process.stdout.write(commandHelp("launch", readVersion()));
      return;
    }
    try {
      const preflight = async (root: string) => (await import("./braids/setup.js")).launchRefusals(root);
      const out = await (await import("./commands/launch.js")).launchCommand(await rootOf(process.cwd()), argv.slice(1), { preflight });
      process.stdout.write(out.stdout);
      process.stderr.write(out.stderr);
      process.exitCode = out.code;
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError || error instanceof E.GitError) {
        process.stderr.write(`error: ${error.message}
`);
        process.exitCode = 1;
        return;
      }
      // An unreadable brief names its file and reason, as `braid view` and `start` do.
      if (error instanceof E.FormatError) {
        process.stderr.write(`error: ${error.file}: ${error.message}
`);
        process.exitCode = 2;
        return;
      }
      throw error;
    }
    return;
  }
  if (argv[0] === "status" || argv[0] === "next" || argv[0] === "start" || argv[0] === "clean" || argv[0] === "accept" || argv[0] === "facts" || argv[0] === "recap" || argv[0] === "handover" || argv[0] === "review") {
    try {
      const name = argv[0];
      const run =
        name === "status" ? (await import("./commands/coordinate.js")).statusCommand
        : name === "next" ? (await import("./commands/coordinate.js")).nextCommand
        : name === "start" ? (await import("./commands/start.js")).startCommand
        : name === "accept" ? (await import("./commands/done.js")).acceptCommand
        : name === "facts" ? (await import("./commands/facts.js")).factsCommand
        : name === "recap" ? (await import("./commands/facts.js")).recapCommand
        : name === "handover" ? (await import("./commands/requests.js")).handoverCommand
        : name === "review" ? (await import("./commands/requests.js")).reviewCommand
        : (await import("./commands/clean.js")).cleanCommand;
      const say = (line: string): boolean => process.stderr.write(`${line}\n`);
      const { claudeTemp } = name === "clean" ? await import("./braids/scratchpads.js") : {};
      const withProgress = name === "clean" ? (r: string, a: readonly string[]) => (run as typeof import("./commands/clean.js").cleanCommand)(r, a, { progress: say, beatThread: true, home: braidHomeDir(), ...(claudeTemp === undefined ? {} : { claude: () => claudeTemp() }) })
        : name === "accept" ? (r: string, a: readonly string[]) => (run as typeof import("./commands/done.js").acceptCommand)(r, a, { progress: say })
        : run;
      process.stdout.write(await withProgress(await rootOf(process.cwd()), argv.slice(1)));
    } catch (error) {
      const E = await errorClasses();
      // A private detail in a `handover` or `accept` text exits 1, as everywhere (0197); a lock that can't be had stays 5.
      if (error instanceof E.UsageError || error instanceof E.GitError || error instanceof E.PublicTextError) {
        process.stderr.write(`error: ${error.message}
`);
        process.exitCode = 1;
        return;
      }
      if (error instanceof E.FormatError) {
        process.stderr.write(`error: ${error.file}: ${error.message}
`);
        process.exitCode = 2;
        return;
      }
      throw error;
    }
    return;
  }
  // The board's resume path (0074/D), Hold all and Go all (0086/F) read T3 or send by `t3`: they run here, not in the synchronous dispatch.
  const pauses = argv[0] === "pause" || argv[0] === "resume" || argv[0] === "hold" || argv[0] === "release" ? await import("./commands/pauses.js") : null;
  const sending =
    pauses === null ? null
    : argv[0] === "hold" ? pauses.holdCommand
    : argv[0] === "release" ? pauses.releaseCommand
    : argv[0] === "pause" && argv.includes("--all") ? pauses.pauseAllCommand
    : argv[0] === "resume" && argv.includes("--all-holds") ? pauses.resumeAllHoldsCommand
    : argv[0] === "resume" && argv.includes("--limit") ? pauses.resumeLimitCommand
    : argv[0] === "resume" ? pauses.resumeHoldCommand
    : null;
  if (sending !== null) {
    try {
      const said = await sending(await rootOf(process.cwd()), argv.slice(1));
      process.stdout.write(`${said}${pauses?.holdWarnings() ?? ""}`);
    } catch (error) {
      const E = await errorClasses();
      if (error instanceof E.UsageError || error instanceof E.GitError || error instanceof E.LockError) {
        process.stderr.write(`error: ${error.message}
`);
        process.exitCode = 1;
        return;
      }
      throw error;
    }
    return;
  }
  const out = await run(argv);
  process.stdout.write(out.stdout);
  process.stderr.write(out.stderr);
  process.exitCode = out.code;
}

/**
 * Runs one command and, when tracing is on, records its event (0132/D): one wrapper for every command, so no command knows
 * about it. Tracing off reads only trace.json; the record is written after the command ran and never changes its output
 * or exit code.
 */
async function main(argv: readonly string[]): Promise<void> {
  const startedAt = Date.now();
  let failed = false;
  try {
    await dispatchMain(argv);
    const note = oldCopyNote();
    if (note !== null) {
      process.stderr.write(`${note}\n`);
    }
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    // A command that only reads writes no event: it never loads the trace record or the repository lookups.
    if (eventKindOf(argv) !== null) {
      const { traceCommandEvent } = await import("./trace/events.js");
      const { findRoot } = await import("./braids/store.js");
      const { originRepoName } = await import("./braids/repo.js");
      traceCommandEvent(
        argv,
        startedAt,
        failed ? 5 : Number(process.exitCode ?? 0),
        () => {
          try {
            return originRepoName(findRoot(process.cwd()));
          } catch {
            return null;
          }
        },
        undefined,
        {
          changedNothing: changedNothing(),
          root: () => {
            try {
              return findRoot(process.cwd());
            } catch {
              return null;
            }
          },
        },
      );
    }
  }
}

// Only as the entry point: importing this module (a test) must run no command.
if (import.meta.main) {
  try {
    // A command that only reads may keep a ref read for the rest of the run (0152/I).
    if (READ_ONLY_COMMANDS.has(process.argv[2] ?? "") || WRITING_COMMANDS.has(process.argv[2] ?? "") || isDryClean(process.argv)) {
      (await import("./braids/gitio.js")).setReadRun();
    }
    // The commands that read every braid's brief read them ahead in parallel (0152/J).
    if (PRIME_COMMANDS.has(process.argv[2] ?? "") || PRIME_WRITING.has(process.argv[2] ?? "") || isDryClean(process.argv)) {
      await primeFor(process.cwd());
    }
    await main(process.argv.slice(2));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`error: ${message || "unexpected failure"}\n`);
    if (process.env["BRAID_STACK"] && error instanceof Error) {
      process.stderr.write(`${error.stack ?? ""}\n`);
    }
    process.exitCode = 5;
  }
}
