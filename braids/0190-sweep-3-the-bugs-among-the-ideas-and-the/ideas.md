# The ideas, sorted for the release candidate

For the release candidate (0102). From [triage.md](triage.md), which holds the evidence. "Needs you" marks a change to decided behaviour, a skill, an instruction file or a check. Size: S up to a day, M two to three days, L more. Nothing here is dropped: every idea stays in the inbox until the user decides.

## Must be in it (1)

| id | title | what a user gains | size | needs you | overlaps |
| --- | --- | --- | --- | --- | --- |
| 2026-11-29-bii6 | Refuse private details in requests | Your questions, answers and notes never publish local paths, user names or machine names on a public repository. | S | yes | 0092, 0093, 0188 |

## Good to have in it (25)

| id | title | what a user gains | size | needs you | overlaps |
| --- | --- | --- | --- | --- | --- |
| 2026-11-25-e80b | Workers' test runs wait for a free machine slot | Several agents testing at once no longer freeze your computer. | S | yes | 2026-12-22-h85f, 2026-12-03-ewng, 0099 |
| 2026-11-25-ocb7 | Agents never kill processes outside their own work | An agent can't shut down your other programs or projects by accident. | S | yes | 2026-12-06-80g8, 0099, 0139 |
| 2026-11-26-1m84 | A final PR can set the autonomy it is judged by | An agent can't widen its own permissions inside the change that is being judged. | M | yes | 0187 |
| 2026-11-26-cae2 | A pause checkpoint withdraws an open handover | Pausing the agents no longer cancels a merge request that is waiting for you. | S | yes | 2026-12-07-ljzt |
| 2026-11-27-or4x(1) | Offer a refused answer to the asking agent | What you typed still reaches the agent when its question closed a moment earlier. | S |  | 2026-12-06-sa3c |
| 2026-11-29-meog(2) | An FYI blocks accepting finished work | A note that needs no answer no longer stops finished work from being accepted. | S | yes |  |
| 2026-12-02-1h8v | Hand a braid to a new coordinator thread | When an agent's chat breaks or gets too big, a new one can take over and gets all messages. | M |  | 2026-12-04-akaa |
| 2026-12-05-nh1f(1) | Default hand-off limit is above T3's compaction | In a new project, agents save their state before the host shortens their memory. | S | yes | 2026-12-20-jkfm |
| 2026-12-06-sa3c | Change an answer after a misclick | A wrong tap on an answer can be corrected, and the agent is told. | S | yes | 2026-12-16-ov41, 2026-11-27-or4x |
| 2026-12-07-ljzt | A hand-off moves an accepted PR's head | A finished change that waits for your merge stays ready to merge when its agent restarts with a fresh memory. | S | yes | 2026-12-07-qqg2, 2026-12-07-uwsl, 2026-12-17-1nbt, 2026-12-17-wkvr, 2026-11-26-cae2 |
| 2026-12-09-ke3w | Board starts a fresh session the PM missed | You are no longer asked to do a mechanical restart step that the board can do itself. | S |  | 2026-12-12-075a, 2026-12-13-2hlm |
| 2026-12-11-3do1 | Warn when GitHub keeps merged branches | Your repository doesn't fill up with dozens of finished branches. | S |  | 0100, 0088 |
| 2026-12-12-ncxm | Record a failed check you accepted as unrelated | You can merge past a known unrelated failure, with your reason on the record. | S | yes | 0187 |
| 2026-12-12-zp4z | PM and coordinators delegate work, stay available | The person in charge gets quick answers, and one long job no longer stalls every other piece of work. | S | yes | 0036, 0139 |
| 2026-12-13-2hlm(2) | Cancel a fresh-session message once it isn't needed | A coordinator is no longer restarted on top of work it already started, so no work is launched twice. | S | yes | 0179, 2026-12-09-ke3w, 0139 |
| 2026-12-15-sezv | Rename the shared record branch to braid-records | The shared branch in your repository has a name that says what it holds. | M |  | 0101 |
| 2026-12-17-1n72(2) | Cap the minor findings in a review | Work reaches the user sooner, because agents stop spending rounds on trifles. | S | yes | 0139, 0092, 2026-11-30-6bnu, 2026-12-17-rflg |
| 2026-12-17-jwpf | Parallel planning can give two braids one number | Two people or agents planning at once never end up with the same braid number. | M |  | 2026-11-28-l2s7, 2026-11-25-1hox, 2026-12-14-hdup, 0188, 0129 |
| 2026-12-17-rflg(1,5) | Weigh each strand's checking cost when splitting | Work arrives sooner, because it is cut into fewer pieces that each wait for review and CI. | S | yes | 0139, 2026-12-11-iv12 |
| 2026-12-20-b60r | Audit skills for outdated text before the rewrite | The instructions a new user's agents read are shorter and free of outdated rules. | S | yes | 0139, 0092, 2026-12-11-sb4l |
| 2026-12-21-8r3c(1) | Workers open PRs outside a GitHub stack | A small change can't get tied to the final delivery by accident. | S | yes |  |
| 2026-12-22-5mdn | Accept a strand with named boxes left open | You can knowingly merge work with one item left open, and the reason is recorded while every other check still runs. | S | yes | 2026-12-12-ncxm, 2026-12-22-9akd |
| 2026-12-22-5te8(1,3) | Messages that need no reply shouldn't queue | A busy programme manager answers in minutes instead of working through a long queue one message at a time. | M |  | 0179 |
| 2026-12-22-lkh2(2) | A relayed user answer is recorded as the PM's | The record shows correctly whether you or an agent made a decision. | S | yes |  |
| 2026-12-22-z4it | accept can't squash-merge | braid can merge in projects that only allow squash merges. | S | yes |  |

## After it (100)

| id | title | what a user gains | size | needs you | overlaps |
| --- | --- | --- | --- | --- | --- |
| 2026-11-18-lpz8 | Keep the braid records on their own branch | Code history and pull requests hold only code, without planning and log commits. | L |  | 0035, 0075, 0152, 0189 |
| 2026-11-19-cbe0 | Decisions say how to reverse them | When a decision is questioned later, the way back is already written down. | S |  | 2026-11-28-cnhf |
| 2026-11-22-7zbv | Start a braid from a GitHub issue | You can turn an existing issue into planned work and have it closed when the work lands. | M |  | 0188, 2026-11-23-gwwt |
| 2026-11-22-b8ok | An easy way back after a merged braid | If a change turns out wrong, you know at once how to go back to the state before it. | S |  | 0101 |
| 2026-11-23-4s1a(3) | Tell T3 that deleted tasks and watches still wake | Agents stop spending turns on reminders that were already cancelled. | S | yes | 0179 |
| 2026-11-23-gwwt | Work with a project's own work tracker folder | A project that already tracks work in its own folders can use braid without keeping everything twice. | M |  | 2026-11-22-7zbv, 0188 |
| 2026-11-24-zfcm(2) | Reviewer reports unticked boxes as blocking | A missing tick is fixed in the same review round. | S | yes | 2026-12-06-lzu1, 0117 |
| 2026-11-24-zfcm(3) | A tick-only commit keeps the review valid | Ticking a finished checklist item doesn't cost another review. | S | yes | 2026-12-07-ljzt, 2026-11-26-cae2 |
| 2026-11-25-meq3 | Coordinators under a PM stop proposing sweeps | Someone running several braids through a PM no longer gets the same cleanup proposal after every merge. | S | yes | 0036, 0139, 2026-12-20-b60r |
| 2026-11-26-tlu2(1) | A PM can wait until a set time | The programme manager isn't nudged while it waits on purpose, for example until morning. | S |  | 0172 |
| 2026-11-27-8dc4 | Worktree folders named after the strand | You can tell from a folder's name which piece of work it belongs to. | M |  | 0088 |
| 2026-11-28-8nsy | Remove the old backlog import command | One command less that no new user needs; waits until the last old project has moved. | S | yes | 0187 |
| 2026-11-28-a44s | Remind coordinators when a decisions digest is due | You reliably hear which decisions were made for you after every few merges. | S |  | 0092, 0139 |
| 2026-11-28-cnhf | Shorten the rows of the decisions record | Agents and readers find a decision faster. | M | yes | 0187 |
| 2026-11-28-jq7w | Ask T3 for control over its git checkpoints | Agents finish their turns faster on big repositories, once T3 offers the setting. | S | yes | 0083, 0088 |
| 2026-11-28-l9f6 | Hand over a second PR of one item | An extra early delivery reaches you as a normal merge request. | S |  | 2026-12-22-9akd |
| 2026-11-28-ovjx(2) | Warn when a thread title has another number | Messages for a renumbered braid don't go to the wrong agent. | S |  | 0092, 2026-12-02-1h8v |
| 2026-11-28-qb86 | Background programs end when their braid ends | Servers and loops agents leave behind stop by themselves when the work is done. | M |  | 0088, 0099, 0095 |
| 2026-11-29-7xb0 | Table of states before reviewing lane rules | Changes to the board's lanes reach users with fewer wrong states. | S |  | 2026-11-30-6bnu |
| 2026-11-29-d2ri(2) | Clean also sweeps braid's temporary folders | Old temporary folders stop collecting on the machine. | S |  | 0088 |
| 2026-11-29-jtxm(2) | Tell the PM when an answer wasn't delivered | An agent no longer sits idle unnoticed because its answer didn't arrive. | S |  | 2026-11-29-meog |
| 2026-11-29-meog(4) | Failed wakes are retried without a pause | A broken delivery no longer keeps the machine busy. | S | yes | 0097, 2026-12-07-3x6f |
| 2026-11-29-xueu | Refuse a merge while a warning is undecided | An agent can't merge a change by itself before it has dealt with braid's warnings about it. | S | yes |  |
| 2026-11-30-0det(2) | One held braid counts as hold for PM nudge | A project manager agent isn't told "no hold" when one of its pieces of work is deliberately held. | S |  | 0172 |
| 2026-11-30-0udy(2) | Phone access without Tailscale and ntfy | Your phone works with braid without installing and setting up two other tools. | L |  |  |
| 2026-11-30-0udy(3) | Easy start with a single agent | A new user gets a first result from one agent before learning the whole method. | M |  | 0092, 0100, 2026-12-02-atuc |
| 2026-11-30-0udy(4) | Start work from a GitHub or Jira issue | You start a braid from an issue you already have, and it closes when the work merges. | M |  | 0188, 2026-11-22-7zbv, 2026-11-23-gwwt |
| 2026-11-30-0udy(5) | Several people use braid on one project | A small team can share one project, each person getting only their own questions. | L |  | 0188, 2026-11-28-l2s7, 2026-12-17-jwpf |
| 2026-11-30-0udy(6) | Work continues while the laptop sleeps | Agents keep working when your computer is off. | L |  |  |
| 2026-11-30-0udy(7) | See changes and a preview on the board | You look at what changed without leaving the board. | L |  |  |
| 2026-11-30-6bnu | Fix rounds carry only proven blocking findings | Fixes finish in fewer review rounds, because guesses are no longer added as must-do work. | S | yes | 0139, 2026-12-17-1n72, 2026-11-29-7xb0 |
| 2026-11-30-hd5l | Archive old closed requests | The board and commands stay quick in projects with a long history. | M |  | 2026-11-28-ai16, 0189, 0097 |
| 2026-11-30-kth9(3) | Show the command a permission prompt asks about | You can see what an agent wants to run without opening its thread. | S |  | 2026-11-30-2h9i |
| 2026-12-03-0wzz | New worker checkouts reuse installed dependencies | Agents start working minutes sooner and each checkout takes less disk space. | M |  | 0098, 0099 |
| 2026-12-03-ewng(1) | Plain quick gate never runs the full test suite | Work on braid itself doesn't lose ten minutes to an unwanted full test run. | S | yes | 2026-12-06-cs7q, 2026-11-25-e80b |
| 2026-12-03-flp8(1) | Look up the last reviewed commit of a PR | A second review covers only what changed, even when a new session takes over. | S |  | 2026-12-17-rkem |
| 2026-12-03-flp8(2) | Reviews recorded as real GitHub reviews | The pull request page itself shows whether the change was approved and at which version. | M |  | 0139 |
| 2026-12-03-seel(2) | Allow a third fix round after user decides | A small fix can finish in place once the user has settled the open question, instead of restarting as a bigger job. | S | yes | 0139 |
| 2026-12-03-seel(3) | Fast-lane briefs name earlier decisions they touch | Small fixes stop colliding with something the user already decided. | S | yes | 0117, 0139 |
| 2026-12-03-vqcg | Stray "Otherwise" in the worker skill | The worker's instructions read clearly from the first step. | S | yes | 0092, 0139 |
| 2026-12-04-akaa | Move a long PM to a new thread | Very long programme conversations stay quick to open and use. | M |  | 2026-12-04-arz2, 2026-12-02-1h8v, 0125 |
| 2026-12-04-arz2(1,3) | Item count triggers the move to a new thread | Long conversations are replaced before the app slows down. | S |  | 2026-12-04-akaa |
| 2026-12-04-hdpx | A helper that runs a measurement matrix | Comparisons are run the same way every time. | M |  | 0187 |
| 2026-12-04-o838 | A short skill of its own for sprinters | Small fixes start faster and use fewer tokens. | S |  | 0092, 0139 |
| 2026-12-04-t5qk | Say that conflict fixes need a re-check | Changes made while resolving a conflict are always looked at. | S | yes |  |
| 2026-12-04-zd1b(1) | Shared realistic test setup for board automation | Fewer faults in the messages the board sends to agents. | M |  |  |
| 2026-12-04-zd1b(2) | Reviewers check message timing of board automation | Faults in the board's messages to agents are caught in review, not in use. | S | yes | 0092 |
| 2026-12-05-36f1(2) | Ship braid's skills as a Claude plugin | Claude users could install braid's skills with one command from its Git address. | S |  | 0100, 0101 |
| 2026-12-05-nh1f(2) | Write a hand-off right before a compaction | An agent whose memory is shortened in the middle of work can continue from a saved state. | M |  | 2026-12-20-jkfm |
| 2026-12-05-yt2c | Price GPT and Grok models in usage figures | Usage costs are right for every provider, not only Claude. | S |  | 0187 |
| 2026-12-06-7c2m(2) | Mark a finished braid as not yet checked | You see that a result hasn't been checked before you merge it. | S |  | 2026-12-22-ruls |
| 2026-12-06-7yuk(3) | Card moves at once after pressing Hold | A button press shows its result at once instead of seconds later. | S |  | 0097, 2026-12-17-542w |
| 2026-12-06-80g8(2) | One call starts and stops a demo board | Agents checking the board clean up their demo without touching other programs. | S |  | 2026-12-15-h33f |
| 2026-12-06-97hb(3) | Reviewer skill lacks explicit data-change checks | Reviews of changes to stored data always ask for a safe trial run first. | S | yes | 0092, 0139 |
| 2026-12-07-m4qt(2) | Collect without new rows still clears metrics cache | The usage page skips some needless re-reading. | S |  | 0097 |
| 2026-12-07-nsha(2,3) | Installer refuses a fixture repo and tests name targets | A test or a wrong folder can never replace your installed braid skills. | S |  | 0100 |
| 2026-12-07-nsha(4) | Warn workers that red-before runs execute old code | Agents proving a test fails first don't damage your real setup while doing it. | S | yes | 0092, 0139 |
| 2026-12-11-bfer(2) | Docs suggest shells without the PowerShell profile | Agents on Windows start each command a little faster. | S |  |  |
| 2026-12-11-iv12(2) | Start agents without tool servers they never use | Every agent call gets cheaper, about 15,000 tokens less by the reporter's figure. | S |  | 2026-12-11-0cpg, 0102 |
| 2026-12-11-iv12(4) | Separate reviewer only for risky strands | Ordinary steps finish sooner and cost less, while risky ones keep an independent review. | M |  | 2026-12-11-0cpg, 2026-12-14-074b, 0139 |
| 2026-12-11-iv12(5) | Batch the user's questions; show agents elapsed time | The user is interrupted less often, and agents plan with the real time and limits in view. | M |  | 2026-12-11-0cpg, 0036, 0094, 0135 |
| 2026-12-11-iv12(6) | Shorter command output for agents by default | Agents spend fewer tokens reading what braid prints. | M |  | 0139, 2026-12-17-gdop |
| 2026-12-11-s4j3 | Tests for the batched file reader's fallbacks | Fewer surprises when a fast read fails. | S |  | 0187 |
| 2026-12-11-ums3(2) | Merge answer wakes both PM and sprinter | A small fix is merged by one agent, without a second one repeating the work. | S | yes | 0094 |
| 2026-12-12-g1ha | Pin the number of GitHub calls in tests | braid can't become slow on GitHub unnoticed. | S |  | 0187 |
| 2026-12-12-jbjp | Commands read from the running board's warm data | Commands that only show information answer almost at once while the board runs. | L |  | 2026-11-28-ai16, 0189, 0097 |
| 2026-12-13-cy2d | Record workers that run on another machine | Work on a second machine is tracked and cleaned up like the rest. | M |  | 0187 |
| 2026-12-14-074b | Measure whether reviews catch what matters | Reviews can be made lighter where the record shows it is safe, and only there. | M |  | 2026-12-11-iv12, 2026-12-17-nc3m, 0132 |
| 2026-12-14-hdup(2) | Claims by silent agents expire | Work claimed by an agent that went silent is offered to someone else. | M |  | 2026-12-17-jwpf, 0135 |
| 2026-12-15-h33f(1) | Start an isolated test board with one command | Someone testing braid gets a throwaway board that sends nothing and touches no other project. | S |  | 2026-12-22-qg04, 2026-12-16-0v4w |
| 2026-12-15-h33f(2) | A command that stops a running board cleanly | You can stop any braid board by its port, even one an agent left running. | S |  | 2026-12-06-80g8, 2026-12-18-tcb5 |
| 2026-12-15-lim4 | Show a pull request from a second repository | Work that spans two repositories is visible in one place. | M |  | 0187 |
| 2026-12-16-d45w(2) | Start a dependent strand from its dependency's branch | You can start a strand early on top of the unmerged work it builds on. | S |  | 0011 |
| 2026-12-16-o43n | Follow-up spike on the steering decision gate | Agents' decisions are routed to you more accurately. | S |  | 0187 |
| 2026-12-17-542w(1) | Autonomy chip updates at once after Set | The autonomy setting shows its new value right after you set it. | S |  | 2026-12-06-7yuk, 0097 |
| 2026-12-17-542w(4) | Repeating a relative autonomy end writes new commits | Repeating a command doesn't add needless history. | S |  | 2026-12-17-542w(2) |
| 2026-12-17-bbnb(2) | Catch-up after a long hold or pause | Work that waited for days checks what changed around it before it spends more time and usage. | M |  | 0139, 0010 |
| 2026-12-17-gdop(2) | After a compaction, reread only what was cut | Agents would spend less re-reading their instructions after their history is shortened. | S | yes | 2026-11-23-j4i2, 2026-12-20-jkfm, 0139 |
| 2026-12-17-gdop(6) | Test lighter review on past pull requests | Shows with evidence whether small changes can skip a separate review. | S |  | 2026-12-11-0cpg, 2026-12-14-074b |
| 2026-12-17-i27l | Push a question about already finished work | A late question reaches your phone too. | S | yes | 0187 |
| 2026-12-17-jpmr | Plan check stays silent on a wrong done row | A plan that wrongly calls a braid done is pointed out. | S | yes | 0174, 0187 |
| 2026-12-17-m0qk | Can a sprinter message another programme's PM? | A helper agent's problem report reaches the right place on the first try. | S |  | 2026-12-13-cy2d, 2026-11-29-jtxm, 0179 |
| 2026-12-17-n57y | Test every printed hint against its command | Error messages never suggest an option that doesn't exist. | S |  | 0187 |
| 2026-12-17-nc3m(1,2) | Measure gains and overhead of parallel braids | The user can see how many pieces of work are worth running at once, and when the process itself grows too heavy. | M |  | 0135, 0011, 2026-12-14-074b, 2026-12-20-y6k8 |
| 2026-12-17-rflg(2) | Start next strand while the last is reviewed | Work with several steps finishes sooner, because waiting time overlaps. | L |  | 0011 |
| 2026-12-17-rflg(3) | Lighter checks on strands, full on final PR | Projects with slow CI wait less on each step. | M |  | 0114, 2026-12-11-iv12 |
| 2026-12-20-jkfm | Enforce key rules in commands, for any provider | Agents keep to the safety rules in long sessions, whichever provider they run on. | M |  | 0139, 0092, 2026-12-17-gdop, 2026-12-21-lj1t |
| 2026-12-20-pnwr(1) | Final review that reports findings per strand | A large change gets one last review whose findings point to the part that caused them. | S |  | 2026-12-11-0cpg, 2026-12-14-074b |
| 2026-12-20-pnwr(2) | Block merges into main with a permission rule | An agent can't merge into the main branch by mistake, whatever its instructions say. | S |  | 2026-12-17-1n72, 2026-12-20-jkfm |
| 2026-12-20-y6k8 | Test which effort level each role needs | The same quality for fewer tokens, with defaults backed by a measurement. | M |  | 2026-12-17-nc3m, 2026-12-11-iv12 |
| 2026-12-21-bny6(1) | Small one-agent braids can't join the line | Small jobs run by a single agent can wait their turn like every other braid. | S |  | 2026-12-04-qvkw, 2026-12-04-4epi |
| 2026-12-21-c8qn | Stop starting new work while user is away | Agents don't keep starting work for days when nobody is watching. | M |  | 0135, 0173 |
| 2026-12-21-kkky(1,2,3) | Wrong release wording for old hold records | The release texts are also right for holds made by an older version. | S |  | 0187, 2026-12-21-mwei |
| 2026-12-21-lj1t | Check a merge approval against the record | Nothing reaches your main branch because one agent claimed that you approved it. | M |  | 0125 |
| 2026-12-22-3iaq | Dropping a never-started item needs GitHub and T3 | You can drop an idea you never started even when offline. | S | yes | 0187 |
| 2026-12-22-9akd | Accept an early PR into main | Part of a large goal can be delivered early with the same checks and record as the final delivery. | S |  | 2026-11-28-l9f6, 2026-12-22-5mdn, 0035 |
| 2026-12-22-fe0b | Second model for a role when usage runs high | Work goes on with another provider when the first one is used up too fast. | M |  | 0135 |
| 2026-12-22-h805 | Usage records stop for Codex and T3 calls | Usage figures can be trusted for every provider, not only Claude. | S |  | 2026-12-05-yt2c, 0135 |
| 2026-12-22-h85f(2) | Projects cap test workers; board shows machine load | You see when agents overload your computer, and a project can limit its own tests. | M |  | 2026-11-25-e80b, 0099, 0135 |
| 2026-12-22-ruls(3) | Scratch test runs shouldn't inherit the thread id | Test runs can't register questions under a real agent's name. | S | yes |  |
