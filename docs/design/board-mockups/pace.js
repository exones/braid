// 0135/B mockups: shared drawing. Made-up data. The bar counts usage up to the aim (93% used: the 2% left threshold minus 5).
const AIM = 93, THRESHOLD = 98;
const BAND = { under: "under pace", on: "on pace", over: "over pace", far: "far over pace", pause: "paused" };
const toneOf = (gap) => (gap > 5 ? "under" : gap >= -5 ? "on" : gap >= -15 ? "over" : "far");
// used, elapsed: percent of the window, as T3 shows them. The gap is in points: time passed minus usage spent of the aim.
function paceOf(used, elapsed) {
  // The printed gap is the difference of the two printed numbers, so the line adds up after rounding.
  const budget = (100 * used) / AIM, spent = Math.round(budget), gone = Math.round(elapsed), gap = gone - spent;
  return { left: Math.round(100 - used), budgetLeft: Math.max(0, 100 - budget), timeLeft: 100 - elapsed, spent, gone, gap, tone: toneOf(gap) };
}
function bar(used, elapsed, o = {}) {
  const p = paceOf(used, elapsed), tone = o.tone ?? p.tone;
  const cushion = Math.min(1, Math.max(0, (THRESHOLD - used) / (THRESHOLD - AIM)));
  return `<span class="bar ${o.cls ?? ""}"><span class="res"><i style="width:${100 * cushion}%"></i></span><span class="trk"><span class="fill ${tone}" style="width:${p.budgetLeft}%"></span><span class="now" style="left:${p.timeLeft}%"></span></span></span>`;
}
const points = (g) => `${Math.abs(g)} point${Math.abs(g) === 1 ? "" : "s"} ${g > 0 ? "under" : "over"}`;
const gapText = (g) => (g === 0 ? "on pace, exactly on the clock" : Math.abs(g) <= 5 ? `on pace (${points(g)})` : points(g));
// A header chip: the provider's windows as small bars, and its slots.
function chip(name, wins, o = {}) {
  const tight = wins.map((w) => paceOf(w.used, w.elapsed)).sort((a, b) => a.gap - b.gap)[0];
  const tone = o.tone ?? tight.tone;
  const minis = wins.map((w) => `<span class="mini" style="width:100px"><span>${w.k} ${paceOf(w.used, w.elapsed).left}% left</span>${bar(w.used, w.elapsed, { tone: o.tone })}</span>`).join("");
  return `<span class="chip ${tone} ${o.cls ?? ""}"><b>${name}</b>${minis}${o.slots ? `<span>${o.slots}</span>` : ""}<span class="pill ${tone}">${o.note ?? BAND[tone]}</span></span>`;
}
function slots(total, used, o = {}) {
  let s = "";
  for (let i = 0; i < Math.max(total, used); i++) s += `<span class="sl ${i >= total ? "extra" : i < used ? "used" : ""}"></span>`;
  return `<div class="slots"><b>Slots</b> ${s} <span>${o.text ?? `${used} of ${total} in use`}</span></div>`;
}
function windowRow(label, used, elapsed, resets, o = {}) {
  const p = paceOf(used, elapsed);
  if (label === "Session") o = { span: "session", ...o };
  return `<div class="win"><span><b>${label}</b>${o.sets ? '<br><span class="pill">sets the pace</span>' : ""}</span>${bar(used, elapsed, { cls: "big " + (o.cls ?? ""), tone: o.tone })}<span>${p.left}% left · used ${p.spent}% of the ${o.span ?? "week"}'s budget (up to ${AIM}%), ${p.gone}% of the ${o.span ?? "week"} gone · <b>${gapText(p.gap)}</b><br><span class="mut">${resets}</span></span></div>`;
}
const card = (cls, id, title, lines) => `<div class="card ${cls}"><span class="id">${id}</span> <b>${title}</b>${lines.map((l) => `<div class="ln">${l}</div>`).join("")}</div>`;
const lane = (name, body, count) => `<div class="lane"><h3><span>${name}</span><span>${count ?? ""}</span></h3>${body}</div>`;
