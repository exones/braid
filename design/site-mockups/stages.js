// Draws one key frame of each animation, for page.html and frames.html. Mockup code, not the site's.
// All names and numbers are made up (0089/A skeleton.md).
(() => {
  const icon = (d, size = 16) => `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const mark = {
    done: `<span style="color:var(--ok)">${icon('<path d="M3 8.5l3.2 3L13 4.5"/>')}</span>`,
    work: `<span style="color:var(--accent)">${icon('<circle cx="8" cy="8" r="5"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/>')}</span>`,
    todo: `<span style="color:var(--muted)">${icon('<circle cx="8" cy="8" r="5"/>')}</span>`,
    held: `<span style="color:var(--needs)">${icon('<path d="M6 6a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6 1V10"/><path d="M8 13h.01"/>')}</span>`,
    pause: icon('<path d="M6 4v8M10 4v8"/>', 13),
  };
  const phone = (hot) => `<span class="phone-icon${hot ? ' hot' : ''}">${icon('<rect x="4" y="1.5" width="8" height="13" rx="2"/><path d="M7 12h2"/>', 22)}</span>`;
  const file = icon('<path d="M4 1.5h5l3 3v10H4z"/><path d="M9 1.5v3h3"/>', 14);
  const n = (numbered, i) => (numbered ? `<span class="marker">${i}</span>` : '');

  /* ---- Main animation: the living schema ---- */

  const lateFee = (picked, num = '') => `<div class="question"><b>Charge a late fee on overdue invoices?</b><div class="opts"><span class="${picked ? 'picked tap' : ''}">${num}A. Not yet (recommended)</span><span>B. Yes, 2%</span></div><span class="mono">green-otter-4m2p</span> · blocks 0043/B</div>`;

  const strand = (name, state, agents = '') => `<div class="strand">${mark[state]}<span>${name}</span>${agents ? `<span class="agents">${agents}</span>` : ''}</div>`;
  const worker = '<span class="pill agent">worker</span>';
  const reviewer = '<span class="pill agent">reviewer</span>';

  // f is the row of the storyboard, 1 to 7. numbered: the reduced-motion still.
  function schema(f, numbered = false) {
    const s = (from) => f >= from;
    const braid = (id, title, cls, strands) => `<div class="braid-col"><div class="node ${cls}"><b class="mono">${id}</b> ${title}</div>${strands ? `<div class="strands">${strands}</div>` : ''}</div>`;

    const s42 = s(3) && f < 7 ? [
      strand('A Store the invoice choice', s(4) ? 'done' : 'todo', f === 4 ? worker + reviewer : ''),
      strand('B Checkout option', s(5) ? 'done' : 'todo'),
      strand('C Email the invoice', s(6) ? 'done' : f === 5 ? 'work' : 'todo', f === 5 ? worker : ''),
    ].join('') : f === 7 ? `${strand('A, B and C done', 'done')}<span class="pill ok">merged into main</span>` : '';
    const s43 = s(3) ? [
      strand(`A Find overdue invoices${numbered ? n(true, 4) : ''}`, s(4) ? 'done' : 'todo', f === 4 ? worker + reviewer : ''),
      strand('B Send the reminder', f === 7 ? 'work' : s(5) ? 'held' : 'todo', f === 7 ? worker : ''),
    ].join('') : '';

    const braids = s(2) ? [
      braid('0042', 'Pay by invoice', f === 7 ? '' : 'on', s42),
      braid('0043', 'Overdue reminders', f === 5 || f === 6 ? 'amber' : 'on', s43),
      braid('0044', 'Accounting export', f === 7 ? 'on' : 'grey', '') .replace('</div></div>', `</div><p class="small">${f === 7 ? 'can start' : 'after 0042'}</p></div>`),
    ].join('') : '<p class="small" style="grid-column:1/-1;text-align:center">No braids yet</p>';

    const travelling = {
      1: '<span class="pill go">“Get paid by invoice, on time”</span>',
      5: '<span class="pill needs">? Late fee: yours, goes on to the board</span>',
      6: '<span class="pill go">Answer A on its way</span>',
      7: '<span class="pill go">A: not yet</span>',
    }[f] || '';

    const pmNote = f === 5 ? '<br><span class="pill ok">“Date format in the reminder email?” Answered: the customer’s locale</span>'
      : f === 7 ? '<br><span class="pill ok">Live check ✓ 0042</span>' : '';

    const card = (id, title) => `<div class="node"><b class="mono">${id}</b> ${title}</div>`;
    const needs = f === 5 || f === 6
      ? `<div class="node amber"><b class="mono">0043</b> Overdue reminders${n(numbered, 5)}${lateFee(f === 6, n(numbered, 6))}${f === 6 ? '<span class="pill ok">sent</span>' : ''}</div>`
      : '<p class="small">Nothing needs you</p>';
    const working = !s(2) ? '<p class="small">—</p>' : f === 7 ? card('0043', 'Overdue reminders') + card('0044', 'Accounting export') : f >= 5 ? card('0042', 'Pay by invoice') : card('0042', 'Pay by invoice') + card('0043', 'Overdue reminders');

    return `<div class="schema">
  <div class="you">${n(numbered, 1)}<div class="node on"><b>You</b></div>${travelling ? `<div class="travel">${travelling}</div>` : '<div class="link"></div>'}</div>
  <div class="pm">${n(numbered, 7)}<div class="node ${f === 1 || f === 7 ? 'on' : ''}"><b>Programme manager</b>${pmNote}</div><div class="link"></div></div>
  <div class="braids">${numbered ? `<p style="grid-column:1/-1">${n(true, 2)}<span class="small">braids</span> ${n(true, 3)}<span class="small">strands</span></p>` : ''}${braids}</div>
  <div class="board ${f === 5 || f === 6 ? 'amber' : ''}">
    <div class="board-head"><h4>braid board</h4>${phone(f === 5)}</div>
    <div class="lane ${f === 5 || f === 6 ? 'hot' : ''}"><p>Needs you</p>${needs}</div>
    <div class="lane"><p>Working</p>${working}</div>
    <div class="lane"><p>Done</p>${f === 7 ? card('0042', 'Pay by invoice') : '<p class="small">—</p>'}</div>
  </div>
</div>`;
  }

  /* ---- Scenes ---- */

  const scene = (without, body) => `<div class="scene"><span class="tag ${without ? 'without' : 'with'}">${without ? 'Without braid' : 'With braid'}</span><div class="stack${without ? ' without-body' : ''}">${body}</div></div>`;
  const bubble = (text, cls = '') => `<div class="bubble ${cls}">${text}</div>`;

  const cards42 = (files) => `<div class="three">${[['A', 'Store the invoice choice'], ['B', 'Checkout option'], ['C', 'Email the invoice']]
    .map(([k, t]) => `<div><div class="node on"><b class="mono">0042/${k}</b><br>${t}</div>${files ? `<div class="files">${file}<span class="mono">${k}-…/brief.md</span></div>` : ''}</div>`).join('')}</div>`;
  const split = '<svg class="git" viewBox="0 0 520 44" fill="none" stroke="var(--accent)" stroke-linecap="round"><path d="M260 2v12" stroke-width="9"/><path d="M260 14C260 30 85 24 85 42M260 14v28M260 14c0 16 175 10 175 28" stroke-width="3"/></svg>';
  const plan = '<div class="node"><b class="mono">0042</b> Pay by invoice · three strands, in order</div>';

  function one(f) {
    if (f === 1) return scene(true, `<div>${bubble('add invoices to checkout', 'faded')}${bubble('Sure! First, a few questions…', 'right faded')}${bubble('and the email too', '')}${bubble('I changed 14 files.', 'right')}${bubble('wait, which database field?', '')}${bubble('As mentioned earlier above…', 'right')}${bubble('where were we?', '')}</div>`);
    if (f === 2) return scene(false, '<div class="node on"><p class="small">New thread</p><span class="mono">braid: Let customers pay by invoice▌</span></div>');
    if (f === 3) return scene(false, `<div>${plan}${split}${cards42(false)}</div>`);
    if (f === 4) return scene(false, `${plan}${cards42(false)}<div class="question"><b>Store the payment choice per customer?</b>The plan waits for you. <span class="pill go tap">Go</span></div>`);
    return scene(false, `${plan}${cards42(true)}<div class="files">${file}<span class="mono">braids/0042-pay-by-invoice/brief.md</span></div>`);
  }

  // The branch drawing of scene 2: main on top, the braid branch, the strand below.
  function branches(f) {
    const ring = (x, y, colour = 'var(--accent)') => `<circle cx="${x}" cy="${y}" r="6" fill="var(--bg)" stroke="${colour}" stroke-width="3"/>`;
    const main = '<path d="M12 18H508" stroke="var(--text)" stroke-width="3"/><text x="60" y="10">main</text>' + ring(40, 18, 'var(--text)');
    if (f === 1) return `<svg class="git" viewBox="0 0 520 60" fill="none">${main}<circle cx="300" cy="18" r="9" fill="var(--bad)"/><text x="262" y="48">committed to main</text></svg>`;
    const rings = [150, 210, 270].concat(f >= 4 ? [350] : []);
    return `<svg class="git" viewBox="0 0 520 118" fill="none">${main}
<path d="M12 52H508" stroke="var(--muted)" stroke-width="3"/><text x="12" y="44">braid/0042-…</text>
<path d="M100 52C130 52 120 90 150 90H${f === 2 ? 270 : 380}${f === 5 ? 'C420 90 410 52 450 52' : ''}" stroke="var(--accent)" stroke-width="4"/>
${rings.map((x) => ring(x, 90)).join('')}<text x="130" y="112">braid/0042/B-checkout-option</text></svg>`;
  }
  const tick = (label, done) => `<span class="pill ${done ? 'ok' : ''}">${done ? '✓ ' : ''}${label}</span>`;

  function two(f) {
    if (f === 1) return scene(true, `${branches(1)}${bubble('did anyone test this?')}`);
    if (f === 2) return scene(false, `<div class="row"><span class="mono">0042/B Checkout option</span><span class="pill agent">worker</span></div>${branches(2)}`);
    const checks = `<div class="row">${tick('Gate', true)}${tick('PR #128', true)}${tick('CI', true)}</div>`;
    if (f === 3) return scene(false, `${branches(3)}${checks}`);
    if (f === 4) return scene(false, `${branches(4)}${checks}<div class="node"><b>PR #128</b> · <span class="pill agent">reviewer</span> <span class="pill needs">No test for a declined invoice</span> then <span class="pill ok">✓ fixed</span></div>`);
    return scene(false, `${branches(5)}${checks}<div class="lane"><p>To Review</p><div class="node on"><b class="mono">0042/B</b> Checkout option · PR #128 <span class="pill go tap">Merge</span></div></div>`);
  }

  const meter = (pct, bad) => `<div class="meter-box"><p class="small">Claude · Session <b>${pct}%</b></p><div class="meter"><i class="${bad ? 'bad' : ''}" style="width:${pct}%"></i></div><span class="mark" style="top:auto;bottom:15px"></span><small>threshold 90%</small></div>`;
  const agents = (state, cls) => `<div class="three">${[['0042/B', 'worker'], ['0043/A', 'worker'], ['0042/B', 'reviewer']]
    .map(([id, role]) => `<div class="node"><b class="mono">${id}</b> ${role}<br><span class="pill ${cls}">${state}</span></div>`).join('')}</div>`;

  function three(f) {
    if (f === 1) return scene(true, `${meter(100, true)}${agents('✕ failed mid-edit', 'bad')}`);
    if (f === 2) return scene(false, `${meter(92, true)}${agents('working', 'agent')}`);
    if (f === 3) return scene(false, `${meter(92, true)}${agents('○ “Paused”', 'agent')}<p class="small">Committed and pushed · 3 of 3 answered</p>`);
    if (f === 4) return scene(false, `${meter(92, true)}<div class="node amber"><b>Paused: Claude Session 92%, resumes 14:05</b></div>${agents(`${mark.pause} paused`, '')}<p class="small">You are away · 12:50 to 14:05</p>`);
    return scene(false, `${meter(4, false)}${agents('● working again', 'agent')}<p class="small">14:05 · resumed without you (the limit reset at 14:00)</p>`);
  }

  // [time, what the frame shows, what moves]
  window.ANIMS = {
    main: { draw: schema, rest: 3, still: 5, frames: [
      ['0 to 2 s', 'You give the goal.', 'The sentence travels from You down to the PM.'],
      ['2 to 4 s', 'The PM breaks it into three braids; 0044 waits for 0042.', 'Three strands fan out from the PM; 0044 stays grey.'],
      ['4 to 6 s', 'The braids break into strands.', '0042 and 0043 unfold into their strands, in order; 0044 stays one grey card.'],
      ['6 to 9 s', 'Workers build, reviewers check: two braids at once, one strand at a time in each.', 'Pulses run down to a worker and across to a reviewer; 0042/A and 0043/A tick done.'],
      ['9 to 11 s', 'Questions go up. The PM answers a small one; the late fee is yours.', 'Two question marks rise; one turns teal at the PM and clears; the other turns the board amber: Needs you. Meanwhile 0042/B ticks done and C starts.'],
      ['11 to 13 s', 'You tap A on the board.', 'A tap ripple; “sent”. 0042 doesn’t wait: its last strand, C, ticks done.'],
      ['13 to 15 s', 'The work goes on. The PM checks 0042 live and merges it.', 'The answer runs down to 0043/B and its worker starts; a check mark at the PM, Live check; 0042 loops into main; 0044 turns violet.'],
    ] },
    one: { draw: one, rest: 2, still: 5, frames: [
      ['0 to 2 s', 'Without braid: one chat, a wall of messages, “where were we?”', 'Grey bubbles pile up; the first ones scroll out of sight.'],
      ['2 to 3.5 s', 'With braid: you type the goal in one line.', 'The sentence types itself into a thread box.'],
      ['3.5 to 6 s', 'The plan: braid 0042 and its three strands, in order.', 'One thick strand splits into three; three cards slide in.'],
      ['6 to 8.5 s', 'A question, “Store the payment choice per customer?”, and your Go.', 'The question card appears; the Go button presses.'],
      ['8.5 to 10 s', 'The files: a brief for the braid and each strand in braids/.', 'Small file icons drop under the cards.'],
    ] },
    two: { draw: two, rest: 2, still: 5, frames: [
      ['0 to 2 s', 'Without braid: an agent commits straight to main; “did anyone test this?”', 'A red commit dot lands on the main line.'],
      ['2 to 4.5 s', 'A worker takes a branch of its own.', 'A violet strand leaves the braid branch; commit rings appear along it.'],
      ['4.5 to 7 s', 'The gate passes, PR #128 opens, CI turns green.', 'Three ticks fill one by one: gate, PR, CI.'],
      ['7 to 9.5 s', 'The reviewer finds one thing; the worker fixes it.', 'A note pins to the PR, a new ring is added, the note turns into a tick.'],
      ['9.5 to 12 s', 'The card sits in To Review with Merge. You press it.', 'The card slides into the lane; the violet strand loops back.'],
    ] },
    three: { draw: three, rest: 2, still: 4, frames: [
      ['0 to 2 s', 'Without braid: the limit hits mid-edit; three agents fail.', 'The meter fills to 100%; three cards turn red.'],
      ['2 to 3.5 s', 'With braid: the meter passes 90%.', 'The meter fills past the threshold tick and turns red.'],
      ['3.5 to 5.5 s', 'The workers commit and push; every agent, the reviewer too, answers “Paused”.', 'A ring lands on each worker’s strand; “1 of 3 … 3 of 3 answered”.'],
      ['5.5 to 8 s', '“Paused: Claude Session 92%, resumes 14:05”. You are away.', 'The cards get a pause mark; a clock runs from 12:50 to 14:05.'],
      ['8 to 10 s', 'The agents resume without you.', 'The meter empties; pause marks go; the strands grow again.'],
    ] },
  };

  const seconds = (time) => { const [a, b] = time.replace(' s', '').split(' to ').map(Number); return b - a; };

  // page.html: stack every frame (so the height never jumps) and step through them.
  // ?still pins the representative frame, as do reduced motion and print.
  window.mountAnims = () => {
    const still = new URLSearchParams(location.search).has('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const box of document.querySelectorAll('[data-anim]')) {
      const a = window.ANIMS[box.dataset.anim];
      const stage = box.querySelector('.stage');
      stage.innerHTML = a.frames.map((_, i) => `<div class="frame">${a.draw(i + 1)}</div>`).join('');
      const dots = box.querySelector('.dots');
      dots.innerHTML = a.frames.map(() => '<span></span>').join('');
      let now = still ? a.still - 1 : 0;
      let timer;
      const show = () => {
        [...stage.children].forEach((c, i) => c.classList.toggle('on', i === now));
        [...dots.children].forEach((c, i) => c.classList.toggle('on', i === now));
      };
      const run = () => {
        const wait = seconds(a.frames[now][0]) + (now === a.frames.length - 1 ? a.rest : 0);
        timer = setTimeout(() => { now = (now + 1) % a.frames.length; show(); run(); }, wait * 1000);
      };
      show();
      if (still) continue;
      const button = box.querySelector('.pause');
      button.addEventListener('click', () => {
        if (timer) { clearTimeout(timer); timer = undefined; button.textContent = 'Play'; } else { button.textContent = 'Pause'; run(); }
      });
      run();
    }
  };
})();
