---
id: '0201/G'
title: "A trace collect takes seconds, not minutes"
status: Planned
labels: ["kind:story", "tier:M", "experiment"]
dependencies: ['0201/F']
order: 27
---

## Goal

The board's trace collect takes seconds, so it no longer keeps a processor core busy all day.

Expected size: about 150 lines in 3 files, half of it tests.

## Background

Measured on the real board on 2026-12-26, from the process list: two collects in a row took 500 s and 477 s, with 488 s and 467 s of processor time, and each next one started within 10 s, because the board starts one every 5 minutes, never two at once. On a copy (0201/F, The collector never locks the trace for seconds), nearly all the time was the search for the T3 message that carries each request: one `LIKE` scan of T3's messages per request and name, for up to 400 requests. With those answers cached the same collect took about 6 s. Inferred: the real board spends its time there too.

## Start here

- `src/trace/messages.ts`: `collectMessages` (`byText`, `needlesOf`, `parseMessage`) and `requestRows`, which picks the carrier of each request event.
- `../F-the-collector-never-locks-the-trace-for/report.md` and its `run/`: the copy, the measuring script and the cache of the search it used. Here the search is what is measured, so no cache.
- `src/trace/ticker.ts`: how the board starts a collect.

## Change

- Measure first, on a copy, where a whole collect spends its time, without a cache.
- `src/trace/messages.ts`: find the carriers of all requests in one pass over T3's messages instead of one scan per request and name.
- Bound what is held in memory: stream the rows, or read only the columns and the time range the requests need; never T3's whole message store at once. Keep only the messages that matched.
- If another step of the collect then takes longer than 10 s, name it in the report; fix it only if it is small and in the same files.
- Shared: `collectMessages`, used by `braid trace collect` and the board's ticker.

## Already decided

- The PM, 2026-12-26 (gentle-blanket-x1m8): this strand comes before 0201/C (Merged strands and flow of every project), with the memory bound and the proof on repeated collects.
- The matches stay exactly those of today, because the stored rows depend on them: `LIKE` ignores the case of ASCII letters, it searches the raw JSON text, each name keeps its first 5 messages by time from 1 minute before the request, and only the first 400 requests are searched. Lifting a limit would change rows: name it for later, don't do it.
- No change to stored data, to a format or to a command. T3's database is only read: no index, no extra table, no temporary file beside it.
- Nothing in the repository, the PR or a request names another project, its client, its programmes, a local path or a host.
- **The real trace database is read-only for you.** Run your build only with `HOME` and `USERPROFILE` pointing at a scratch folder. For a trial, copy the databases there with one `VACUUM INTO` each over a read-only connection, and delete the copies at the end.

## Out of scope

- How often the board collects.
- Messages stored under another thread with the same title (an inbox entry).

## Completion

- [x] A whole collect on a copy takes under 30 s, the first one and a second one with little new
  Proof: on a copy of the real databases, with no cache: duration and processor time of the first collect and of the one right after it, before and after this change, three runs each with the spread, same copy, in a quiet moment agreed with the PM. The known bad case: the code before, minutes per collect.
- [x] A collect's peak memory stays bounded
  Proof: the collect process's peak memory before and after, in the same runs, both named in the report. It fails if the peak grows by more than 100 MB, or if a test with many large messages that match nothing shows them held at once.
- [x] Every message row is the same as before
  Proof: on that copy, all rows of `messages` from both builds compared, 0 different, and one changed value is caught; and a test for the limits under "Already decided": letter case, a name with `%`, `_` or a quote, the sixth match, a message before the time range.
- [x] The write lock stays under 1 s
  Proof: the longest lock in the same runs, measured with 0201/F's probe.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI runs the suites on the PR.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `src/trace/messages.ts`: one streamed pass over T3's user messages finds every request's names at once (ignoring ASCII case, on the raw JSON, 5 per name from 1 minute before the request, first 400 requests); agents' messages are streamed too and keep only a label and a length.
2. Tests: the pass against one `LIKE` search per request and name on the limits; many large messages under a small heap. Both fail on the code before.
3. Draft PR, then a trial of `run/measure.mjs` on a copy; the measurement in a quiet moment on the coordinator's go.
