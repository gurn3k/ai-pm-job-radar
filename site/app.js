// Renders site/data.json. Every value from the data goes in through textContent, never innerHTML.
"use strict";

// [label, color group]. Groups: ai = AI roles, other = PM/program not AI, none = not a fit or review.
const BUCKETS = {
  ai_pm_no_ml_required: ["AI PM, no ML background required", "ai"],
  ai_program_or_tpm: ["AI program / TPM", "ai"],
  ai_pm_ml_required: ["AI PM, ML background required", "ai"],
  program_or_tpm_non_ai: ["Program / TPM, not AI", "other"],
  pm_non_ai: ["PM, not AI", "other"],
  not_a_fit: ["Not a PM or program role", "none"],
  review: ["Low confidence, needs review", "none"],
};
const TARGET = new Set(["ai_program_or_tpm", "ai_pm_no_ml_required", "ai_pm_ml_required", "program_or_tpm_non_ai", "pm_non_ai"]);
const FIT = {
  remote_canada: "Remote in Canada",
  toronto_ontario_office: "Toronto / Ontario office",
  canada_other_city: "Other Canadian city",
  canada_unspecified: "Canada",
};
const PAGE = 100;

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "text") n.textContent = v;
    else if (k === "class") n.className = v;
    else n.setAttribute(k, v);
  }
  for (const c of kids) if (c) n.append(typeof c === "string" ? document.createTextNode(c) : c);
  return n;
};
const fmt = (n) => n.toLocaleString("en-US");
const money = (n) => (n >= 1000 ? "$" + Math.round(n / 1000) + "k" : "$" + n);
const level = (s) => (s || "").replace(/\s*\(.*$/, "").replace(/,? (head of a function|principal or group lead).*$/i, "");
const group = (b) => (BUCKETS[b] || ["", "none"])[1];
const hasAiSkills = (r) => typeof r.requires_hands_on_ai === "number";

let roles = [];
let run = null;
let shown = PAGE;

function renderRun(run) {
  const set = (k, v) => document.querySelectorAll(`[data-run="${k}"]`).forEach((n) => (n.textContent = v));
  set("boards", run.boards);
  set("scanned", run.scanned ? fmt(run.scanned) : "—");
  set("labeled", fmt(run.labeled));
  set("seconds", run.seconds ? run.seconds.toFixed(1) + " s" : "—");
  set("cost", "$" + run.cost_usd.toFixed(2));
  const d = new Date(run.date + "T12:00:00");
  set("date", isNaN(d) ? run.date : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }));
  set("model", run.model || "—");
  set("p50", run.p50_ms ? run.p50_ms + " ms" : "—");
}

const SVGNS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs) => {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};
const SHORT = {
  ai_pm_no_ml_required: "AI PM, no ML required", ai_pm_ml_required: "AI PM, ML required",
  ai_program_or_tpm: "AI program / TPM", program_or_tpm_non_ai: "Program / TPM, not AI",
  pm_non_ai: "PM, not AI", review: "Needs review", not_a_fit: "Not PM or program",
};
// Streams left to right in the band. They peel off right to left, so the last one is the top row.
const LANES = ["not_a_fit", "review", "pm_non_ai", "program_or_tpm_non_ai", "ai_program_or_tpm", "ai_pm_ml_required", "ai_pm_no_ml_required"];

function renderHero() {
  const ml = roles.filter((r) => r.bucket === "ai_pm_ml_required").length;
  const noMl = roles.filter((r) => r.bucket === "ai_pm_no_ml_required").length;
  const total = ml + noMl;
  if (!total) return;
  $("headline").replaceChildren(
    "Only ", el("span", { class: "hl", text: `${fmt(ml)} of ${fmt(total)}` }),
    " AI product manager openings require hands-on ML experience.");
  $("flow-note").textContent =
    `The other ${Math.round((noMl / total) * 100)}% of AI PM openings want product judgment about AI, not a model-building background. ` +
    `Jev's ML answer matched my hand labels on 36 of 40 postings.`;
}

// Fig. 1: the run drawn to one scale, from every scanned role down to the buckets.
let flowW = 0;
function renderFlow(run, animate) {
  const box = $("flow");
  const W = box.clientWidth;
  if (!W || W === flowW) return;
  flowW = W;
  const narrow = W < 560;
  const scanned = run.scanned || roles.length;
  const k = W / scanned;
  $("flow-scale").textContent = fmt(Math.round(scanned / W));

  const counts = {};
  for (const r of roles) counts[r.bucket] = (counts[r.bucket] || 0) + 1;
  const t = LANES.map((b) => Math.max((counts[b] || 0) * k, 2));
  const band = t.reduce((a, b) => a + b, 0);

  const step = narrow ? 58 : 46;
  const barY = 36, barH = 10;
  const yDrop = barY + barH + 24, yKept = yDrop + step, yCode = yKept + step, yJev = yCode + step;
  // Rows of labels need a 24-26 px gap; across the page a phone can only spare
  // a few px per stream, so there the turns are flattened ellipses.
  const yP = yJev + 72, gap = narrow ? 26 : 24, hgap = narrow ? (W < 320 ? 4 : 8) : gap, R0 = narrow ? 20 : 28;
  const xs = [];
  LANES.forEach((_, i) => xs.push(i ? xs[i - 1] + t[i - 1] + hgap : 0));
  const last = LANES.length - 1;
  const cx = xs[last] + t[last] + R0, cy = yP, xEnd = cx + 20;
  const radius = (i) => cx - (xs[i] + t[i]);
  const rise = (i) => radius(i) + (last - i) * (gap - hgap);
  const H = cy + rise(0) + t[0] + 18;
  box.style.height = H + "px";

  const s = svgEl("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" });
  if (animate) s.classList.add("reveal");
  s.append(svgEl("rect", { class: "s-drop", x: 0, y: barY, width: W, height: barH, rx: 2 }));
  s.append(svgEl("rect", { class: "s-code", x: 0, y: barY, width: band, height: yJev - barY }));
  s.append(svgEl("line", { class: "tick-code", x1: -6, x2: band + 12, y1: yCode, y2: yCode }));
  s.append(svgEl("line", { class: "tick-jev", x1: -6, x2: band + 12, y1: yJev, y2: yJev }));

  const labels = [];
  const label = (y, cls, kids, delay, top) => {
    const n = el("div", { class: `fl ${cls}${top ? " top" : ""}` }, ...kids);
    n.style.top = y + "px";
    n.style.left = (top ? 0 : band + 18) + "px";
    n.style.maxWidth = (W - (top ? 0 : band + 18)) + "px";
    n.style.setProperty("--d", delay + "s");
    labels.push(n);
  };
  const num = (v) => el("span", { class: "num", text: v });
  label(4, "head", [num(fmt(scanned)), ` open roles on ${run.boards} public careers boards`], 0, true);
  label(yDrop, "muted", [`${fmt(scanned - roles.length)} dropped by the title filter in code: not a product, program or TPM title`], 0.2);
  label(yKept, "head", [num(fmt(roles.length)), " product, program and TPM titles kept"], 0.35);
  label(yCode, "station code", [el("b", { text: "CODE" }), "pay range · remote flag · Toronto/Canada fit"], 0.5);
  label(yJev, "station jev", [el("b", { text: "JEV" }), `6 questions per role · ${run.seconds ? run.seconds.toFixed(1) + " s" : "—"} · $${run.cost_usd.toFixed(2)}`], 0.65);

  const ym = (yJev + yP) / 2;
  let c = 0;
  const streams = {};
  LANES.forEach((b, i) => {
    const w = t[i], x = xs[i], R = radius(i), V = rise(i), n = counts[b] || 0;
    const d = `M${c},${yJev} C${c},${ym} ${x},${ym} ${x},${cy} ` +
      `A${R + w},${V + w} 0 0 0 ${cx},${cy + V + w} L${xEnd},${cy + V + w} L${xEnd},${cy + V} L${cx},${cy + V} ` +
      `A${R},${V} 0 0 1 ${x + w},${cy} C${x + w},${ym} ${c + w},${ym} ${c + w},${yJev} Z`;
    c += w;
    const p = svgEl("path", { class: `stream s-${group(b)}`, d });
    p.append(svgEl("title", {}));
    p.firstChild.textContent = `${BUCKETS[b][0]}: ${fmt(n)} roles`;
    s.append(p);
    streams[b] = p;

    const name = narrow || W - xEnd < 330 ? SHORT[b] : BUCKETS[b][0];
    const btn = el("button", { type: "button", class: `fl g-${group(b)}`, title: `Show the ${fmt(n)} roles in this bucket` }, name, num(fmt(n)));
    btn.style.top = cy + V + w / 2 + "px";
    btn.style.left = xEnd + 10 + "px";
    btn.style.setProperty("--d", 0.85 + (last - i) * 0.06 + "s");
    const on = (v) => { box.classList.toggle("hovering", v); p.classList.toggle("on", v); btn.classList.toggle("on", v); };
    const pick = () => { $("bucket").value = b; update(); $("roles").scrollIntoView(); };
    for (const n2 of [btn, p]) {
      n2.addEventListener("mouseenter", () => on(true));
      n2.addEventListener("mouseleave", () => on(false));
      n2.addEventListener("click", pick);
    }
    btn.addEventListener("focus", () => on(true));
    btn.addEventListener("blur", () => on(false));
    labels.push(btn);
  });
  box.replaceChildren(s, ...labels);
}

function renderToronto() {
  const tor = roles.filter((r) => FIT[r.location_fit]);
  const torTarget = tor.filter((r) => TARGET.has(r.bucket)).length;
  $("toronto-note").replaceChildren(
    el("strong", { text: "From Toronto: " }),
    `${fmt(tor.length)} roles can be done from Toronto or elsewhere in Canada, and ${fmt(torTarget)} of those are PM or program roles. ` +
    `Most of these companies hire in the US.`);
}

// Fig. 2: one row per run from data.history, newest first. A Monday 6+ days
// after the previous run with no run of its own gets a "no run" row (the
// workflow skips a Monday within 6 days of a run, so that's not a miss). A run
// dated the next day covers that Monday: GitHub can start the job hours late,
// past midnight UTC.
const AI = ["ai_program_or_tpm", "ai_pm_no_ml_required", "ai_pm_ml_required"];
const day = (iso) => new Date(iso + "T12:00:00");
const short = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
function missedMondays(older, newer) {
  const out = [];
  const d = day(older);
  d.setDate(d.getDate() + 6);
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
  const end = day(newer);
  end.setDate(end.getDate() - 1);
  for (; d < end; d.setDate(d.getDate() + 7)) out.push(short(d));
  return out;
}
function renderLedger(history) {
  if (!history || !history.length) return;
  const runs = [...history].sort((a, b) => (a.date < b.date ? 1 : -1));
  const cell = (text, cls = "r") => el("td", { class: cls, text });
  const rows = [];
  runs.forEach((h, i) => {
    const b = h.buckets || {};
    const ml = b.ai_pm_ml_required || 0, aiPm = ml + (b.ai_pm_no_ml_required || 0);
    rows.push(el("tr", { class: i === 0 ? "latest" : "" },
      el("td", {}, el("span", { class: "when", text: short(day(h.date)) }), el("span", { class: "sub", text: h.trigger === "scheduled" ? "Scheduled" : "By hand" })),
      cell(h.scanned ? fmt(h.scanned) : "—", "r wide"),
      cell(fmt(h.labeled), "r wide"),
      cell(fmt(AI.reduce((n, k) => n + (b[k] || 0), 0))),
      cell(`${fmt(ml)} of ${fmt(aiPm)}`),
      cell(`${fmt(h.toronto_pm)} of ${fmt(h.toronto)}`),
      cell(h.seconds ? h.seconds.toFixed(1) + " s" : "—", "r wide"),
      cell("$" + h.cost_usd.toFixed(2), "r wide")));
    const older = runs[i + 1];
    const missed = older ? missedMondays(older.date, h.date) : [];
    if (missed.length) {
      rows.push(el("tr", { class: "gap" }, el("td", { colspan: "8", text: `No run on ${missed.join(", ").replace(/, ([^,]*)$/, " or $1")}` })));
    }
  });
  $("ledger-rows").replaceChildren(...rows);
  renderWeeks(runs.slice().reverse());
  $("runs").hidden = false;
  renderTrend(runs.slice().reverse());
}

// Fig. 2 strip: oldest to newest, one column per run, a dashed slot per missed Monday.
const runStats = (h) => {
  const b = h.buckets || {};
  const sum = (ks) => ks.reduce((n, k) => n + (b[k] || 0), 0);
  const ml = b.ai_pm_ml_required || 0;
  return { ai: sum(AI), other: sum(["pm_non_ai", "program_or_tpm_non_ai"]), none: sum(["not_a_fit", "review"]), ml, aiPm: ml + (b.ai_pm_no_ml_required || 0) };
};
function renderWeeks(runs) {
  const max = Math.max(...runs.map((h) => h.labeled || 0)) || 1;
  const buttons = [], views = [];
  const select = (i) => {
    buttons.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    views[i]();
  };
  const add = (btn, view) => {
    const idx = buttons.length;
    btn.addEventListener("click", () => select(idx));
    btn.addEventListener("mouseenter", () => select(idx));
    btn.addEventListener("keydown", (e) => {
      const k = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (k && buttons[idx + k]) { e.preventDefault(); buttons[idx + k].focus(); select(idx + k); }
    });
    buttons.push(btn); views.push(view);
  };
  runs.forEach((h, i) => {
    if (i) for (const m of missedMondays(runs[i - 1].date, h.date)) {
      add(el("button", { type: "button", class: "wk gap", "aria-pressed": "false", "aria-label": `${m}: no run` },
        el("span", { class: "n", text: " " }), el("div", { class: "col" }, el("span", { text: "No run" })),
        el("span", { class: "when", text: m }), el("span", { class: "sub", text: "Missed" })), () => showGap(m));
    }
    const s = runStats(h);
    const seg = (n, g) => { const d = el("span", { class: `seg g-${g}` }); d.style.height = (n / max) * 100 + "%"; return d; };
    const btn = el("button", { type: "button", class: "wk", "aria-pressed": "false", "aria-label": `Run of ${short(day(h.date))}: ${fmt(s.ai)} AI roles of ${fmt(h.labeled)} kept` },
      el("span", { class: "n", text: fmt(s.ai) }),
      el("div", { class: "col" }, seg(s.none, "none"), seg(s.other, "other"), seg(s.ai, "ai")),
      el("span", { class: "when", text: short(day(h.date)) }),
      el("span", { class: "sub", text: h.trigger === "scheduled" ? "Scheduled" : "By hand" }));
    add(btn, () => showWeek(h, runs[i - 1]));
  });
  $("weeks").replaceChildren(...buttons);
  select(buttons.length - 1);
  const wrap = $("weeks").parentElement;
  wrap.scrollLeft = wrap.scrollWidth;
}
// Fig. 3: one row per measure on a shared timeline, each row on its own scale (the
// measures run from about 20 to 8,000). Hover or focus previews a run; click pins it.
const TRENDS = [
  ["Roles scanned", "code", (h) => h.scanned],
  ["Kept by title filter", "code", (h) => h.labeled],
  ["AI roles", "jev", (h) => runStats(h).ai],
  ["AI PM roles requiring ML", "jev", (h) => runStats(h).ml],
  ["Toronto PM or program roles", "jev", (h) => h.toronto_pm],
];
const change = (now, then) => {
  if (now == null || then == null) return el("span", { class: "dl flat", text: "—" });
  const d = now - then;
  return el("span", { class: "dl " + (d ? (d > 0 ? "up" : "down") : "flat"), text: d ? (d > 0 ? "▲ " : "▼ ") + fmt(Math.abs(d)) : "no change" });
};
const trigger = (h) => (h.trigger === "scheduled" ? "scheduled" : "run by hand");
let trendWidth = 0;
function renderTrend(runs) {
  if (runs.length < 2) return;
  $("trend-fig").hidden = false;
  let pinned = runs.length - 1;
  const draw = () => {
    const width = $("trend").clientWidth;
    if (!width || width === trendWidth) return;
    trendWidth = width;
    const narrow = width < 560;
    const left = narrow ? 24 : 260, right = width - 28;
    const rowH = narrow ? 84 : 70, padTop = narrow ? 42 : 26, padBottom = 12;
    const height = rowH * TRENDS.length, total = height + 28;
    const t0 = +day(runs[0].date), t1 = +day(runs[runs.length - 1].date);
    const xs = runs.map((h) => left + ((+day(h.date) - t0) / (t1 - t0)) * (right - left));
    // Each run owns the strip halfway to its neighbours, so the target is wider than the dot.
    const edge = (i) => (i <= 0 ? left - 24 : i >= runs.length ? width : (xs[i - 1] + xs[i]) / 2);

    const svg = svgEl("svg", { width, height: total, "aria-hidden": "true" });
    const band = svgEl("rect", { class: "t-band", y: 0, height, rx: 4 });
    const cross = svgEl("line", { class: "t-cross", y1: 0, y2: height });
    svg.append(band, cross);
    const dots = runs.map(() => []);
    const labels = [];
    TRENDS.forEach(([name, tone, get], r) => {
      const top = r * rowH, vals = runs.map(get);
      const known = vals.filter((v) => v != null);
      if (r) svg.append(svgEl("line", { class: "t-rule", x1: 0, x2: width, y1: top, y2: top }));
      const title = svgEl("text", { class: "t-name", x: 0, y: top + (narrow ? 18 : rowH / 2 + 5) });
      title.textContent = name;
      svg.append(title);
      if (!known.length) return;
      const lo = Math.min(...known), hi = Math.max(...known);
      const y = (v) => (hi === lo ? top + (padTop + rowH - padBottom) / 2 : top + padTop + ((hi - v) / (hi - lo)) * (rowH - padTop - padBottom));
      let d = "", pen = false;
      vals.forEach((v, i) => {
        if (v == null) { pen = false; return; }
        d += `${pen ? "L" : "M"}${xs[i].toFixed(1)} ${y(v).toFixed(1)}`;
        pen = true;
      });
      svg.append(svgEl("path", { class: `t-line t-${tone}`, d }));
      vals.forEach((v, i) => {
        if (v == null) return;
        const dot = svgEl("circle", { class: `t-dot t-${tone}`, cx: xs[i], cy: y(v), r: 4 });
        dots[i].push(dot);
        svg.append(dot);
      });
      const first = svgEl("text", { class: "t-val muted", "text-anchor": "middle" });
      const value = svgEl("text", { class: "t-val", "text-anchor": "middle" });
      svg.append(first, value);
      labels.push((i) => {
        const put = (node, j, show) => {
          node.textContent = show && vals[j] != null ? fmt(vals[j]) : "";
          if (vals[j] != null) { node.setAttribute("x", xs[j]); node.setAttribute("y", y(vals[j]) - 10); }
        };
        put(first, 0, xs[i] - xs[0] > 48);
        put(value, i, true);
      });
    });
    // Date ticks: always the first and last, then whichever others have room.
    let lastTick = -Infinity;
    const endX = xs[xs.length - 1];
    runs.forEach((h, i) => {
      const isEnd = i === runs.length - 1;
      if (!isEnd && (xs[i] - lastTick < 56 || endX - xs[i] < 56)) return;
      lastTick = xs[i];
      const tick = svgEl("text", { class: "t-date", x: xs[i], y: height + 20, "text-anchor": "middle" });
      tick.textContent = short(day(h.date));
      svg.append(tick);
    });

    const tip = el("div", { class: "t-tip", "aria-hidden": "true" });
    tip.hidden = true;
    const hits = runs.map((h, i) => {
      const prev = runs[i - 1];
      const summary = TRENDS.map(([name, , get]) => `${name} ${get(h) == null ? "unknown" : fmt(get(h))}`).join(", ");
      const b = el("button", { type: "button", class: "t-hit", "aria-label": `Run of ${short(day(h.date))}. ${summary}` });
      b.style.left = edge(i) + "px";
      b.style.width = edge(i + 1) - edge(i) + "px";
      b.style.height = total + "px";
      const preview = () => {
        if (i === pinned) return; // its breakdown is already open below
        cross.setAttribute("x1", xs[i]); cross.setAttribute("x2", xs[i]);
        svg.classList.add("previewing");
        dots.forEach((ds, j) => ds.forEach((c) => c.classList.toggle("near", j === i)));
        tip.replaceChildren(
          el("p", { class: "t-tip-head" }, el("strong", { text: short(day(h.date)) }), ` · ${trigger(h)}`),
          el("dl", {}, ...TRENDS.flatMap(([name, , get]) => [
            el("dt", { text: name }),
            el("dd", {}, get(h) == null ? "—" : fmt(get(h))),
            el("dd", {}, prev ? change(get(h), get(prev)) : null)])),
          el("p", { class: "t-tip-foot", text: (prev ? `Change vs ${short(day(prev.date))}. ` : "First run. ") + "Click for the full breakdown." }));
        tip.hidden = false;
        // Beside the crosshair, on whichever side has room.
        const w = tip.offsetWidth;
        const x = xs[i] + 14 + w <= width ? xs[i] + 14 : xs[i] - 14 - w;
        tip.style.left = Math.max(0, Math.min(x, width - w)) + "px";
      };
      const leave = () => {
        svg.classList.remove("previewing");
        dots[i].forEach((c) => c.classList.remove("near"));
        tip.hidden = true;
      };
      // Touch goes straight to the pinned breakdown; a tooltip would sit under the finger.
      b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") preview(); });
      b.addEventListener("pointerleave", leave);
      b.addEventListener("focus", () => { if (b.matches(":focus-visible")) preview(); });
      b.addEventListener("blur", leave);
      b.addEventListener("click", () => pin(i));
      b.addEventListener("keydown", (e) => {
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: runs.length - 1 }[e.key];
        if (e.key === "Escape") leave();
        if (to != null && hits[to]) { e.preventDefault(); hits[to].focus(); }
      });
      return b;
    });
    const pin = (i) => {
      pinned = i;
      tip.hidden = true;
      svg.classList.remove("previewing");
      dots.forEach((ds) => ds.forEach((c) => c.classList.remove("near")));
      hits.forEach((b, j) => { b.setAttribute("aria-pressed", String(j === i)); b.tabIndex = j === i ? 0 : -1; });
      dots.forEach((ds, j) => ds.forEach((c) => c.classList.toggle("on", j === i)));
      const x = Math.max(edge(i), xs[i] - 24), x2 = Math.min(edge(i + 1), xs[i] + 24);
      band.setAttribute("x", x); band.setAttribute("width", x2 - x);
      labels.forEach((f) => f(i));
      showTrendRun(runs, i);
    };
    $("trend").style.height = total + "px";
    $("trend").replaceChildren(svg, ...hits, tip);
    pin(pinned);
  };
  draw();
  new ResizeObserver(draw).observe($("trend"));
}
// The pinned run in full: every bucket, its share, and the change from the run before and the first run.
function showTrendRun(runs, i) {
  const h = runs[i], prev = runs[i - 1], first = runs[0];
  const b = (run, k) => (run.buckets || {})[k] || 0;
  const long = day(h.date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const facts = [trigger(h), h.model, h.seconds ? h.seconds.toFixed(1) + " s" : null, "$" + h.cost_usd.toFixed(2)].filter(Boolean).join(" · ");
  const pct = (n) => (h.labeled ? ((n / h.labeled) * 100).toFixed(1) + "%" : "—");
  const ai = runStats(h).ai;
  const td = (kid) => el("td", { class: "r" }, kid);
  const head = (text, cls = "r") => el("th", { scope: "col", class: cls, text });
  $("trend-detail").replaceChildren(
    el("p", { class: "wd-head" }, el("strong", { text: long }), ` · ${facts}`),
    el("p", { class: "wd-why", text: `${fmt(ai)} of ${fmt(h.labeled)} kept roles (${pct(ai)}) were AI roles. ${fmt(h.toronto)} roles could be done from Canada, ${fmt(h.toronto_pm)} of them PM or program roles.` }),
    prev && prev.model !== h.model
      ? el("p", { class: "t-model", text: `The model changed from ${prev.model} to ${h.model} before this run, so some of the change may come from the model, not the job market.` }) : "",
    el("table", { class: "ledger" },
      el("thead", {}, el("tr", {}, head("Bucket", ""), head("Roles"), head("Share", "r wide"),
        prev ? head(`vs ${short(day(prev.date))}`) : null, i > 1 ? head(`vs ${short(day(first.date))}`) : null)),
      el("tbody", {}, ...Object.entries(BUCKETS).map(([k, [name, g]]) => el("tr", {},
        el("td", {}, el("span", { class: "chip" }, el("span", { class: `dot g-${g}` }), name)),
        td(fmt(b(h, k))), el("td", { class: "r wide", text: pct(b(h, k)) }),
        prev ? td(change(b(h, k), b(prev, k))) : null, i > 1 ? td(change(b(h, k), b(first, k))) : null)))));
}
// Why a scheduled Monday has no run, keyed by the label missedMondays() returns.
const MISSED_WHY = {
  "Oct 12": "The weekly job ran on my own PC, which was off. Moved to GitHub Actions on Oct 24; no misses since.",
  "Oct 19": "After Oct 12, I adjusted the job on my PC to fix the miss, but the fix didn't work and this run failed too. So I moved it to GitHub Actions on Oct 24; no misses since.",
};
function showGap(m) {
  $("week-detail").replaceChildren(
    el("p", { class: "wd-head" }, el("strong", { text: `${m} · no run` })),
    el("p", { class: "wd-why", text: MISSED_WHY[m] || "The scheduled run didn't happen this week." }));
}
function showWeek(h, prev) {
  const s = runStats(h), p = prev && runStats(prev);
  const delta = (now, then, cents) => {
    if (then == null || now == null) return null;
    const d = cents ? Math.round((now - then) * 100) / 100 : now - then;
    if (!d) return el("span", { class: "dl flat", text: "no change" });
    const amt = cents ? "$" + Math.abs(d).toFixed(2) : fmt(Math.abs(d));
    return el("span", { class: "dl " + (d > 0 ? "up" : "down"), text: (d > 0 ? "▲ " : "▼ ") + amt });
  };
  const stat = (label, val, now, then, cents) => el("div", {}, el("dt", { text: label }), el("dd", {}, val, delta(now, then, cents)));
  const long = day(h.date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  $("week-detail").replaceChildren(
    el("p", { class: "wd-head" }, el("strong", { text: long }),
      ` · ${h.trigger === "scheduled" ? "scheduled" : "run by hand"} · ${h.model}` + (prev ? ` · change vs ${short(day(prev.date))}` : " · first run")),
    el("dl", {},
      stat("Scanned", h.scanned ? fmt(h.scanned) : "—", h.scanned, prev && prev.scanned),
      stat("Kept", fmt(h.labeled), h.labeled, prev && prev.labeled),
      stat("AI roles", fmt(s.ai), s.ai, p && p.ai),
      stat("ML required", `${fmt(s.ml)} of ${fmt(s.aiPm)}`, s.ml, p && p.ml),
      stat("Toronto PM", `${fmt(h.toronto_pm)} of ${fmt(h.toronto)}`, h.toronto_pm, prev && prev.toronto_pm),
      stat("Cost", "$" + h.cost_usd.toFixed(2), h.cost_usd, prev && prev.cost_usd, true)));
}

function renderEval() {
  document.querySelectorAll(".erow .fill").forEach((f) => (f.style.width = f.dataset.v + "%"));
}

function fillSelects() {
  const b = $("bucket");
  for (const [key, [label]] of Object.entries(BUCKETS)) b.append(el("option", { value: key, text: label }));
  const c = $("company");
  for (const name of [...new Set(roles.map((r) => r.company))].sort()) c.append(el("option", { value: name, text: name }));
}

function filtered() {
  const q = $("q").value.trim().toLowerCase();
  const bucket = $("bucket").value;
  const company = $("company").value;
  const toronto = $("toronto").checked;
  const aiSkills = $("aiskills").checked;
  const list = roles.filter((r) => {
    if (bucket === "" && !TARGET.has(r.bucket)) return false;
    if (bucket && bucket !== "*" && r.bucket !== bucket) return false;
    if (company && r.company !== company) return false;
    if (toronto && !FIT[r.location_fit]) return false;
    if (aiSkills && !(r.requires_hands_on_ai > 0.5 && r.requires_ml_background <= 0.5)) return false;
    if (q && !`${r.title} ${r.company} ${r.location} ${r.department}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const sort = $("sort").value;
  if (sort === "pay") list.sort((a, b) => (b.pay_high || b.pay_low || 0) - (a.pay_high || a.pay_low || 0));
  else if (sort === "company") list.sort((a, b) => a.company.localeCompare(b.company) || a.title.localeCompare(b.title));
  return list;
}

function row(r) {
  const title = r.url
    ? el("a", { class: "ttl", href: r.url, target: "_blank", rel: "noopener noreferrer", text: r.title })
    : el("span", { class: "ttl", text: r.title });
  const loc = el("td", {}, el("span", { text: r.location || "—" }));
  if (FIT[r.location_fit]) loc.append(el("span", { class: "sub can", text: FIT[r.location_fit] }));
  else if (r.remote_listed) loc.append(el("span", { class: "sub", text: "Remote listed" }));
  const pay = r.pay_low && r.pay_high ? `${money(r.pay_low)}–${money(r.pay_high)}` : r.pay_low ? money(r.pay_low) : "—";
  const pctOf = (v) => (typeof v === "number" ? Math.round(v * 100) + "%" : "—");
  const lvl = level(r.seniority);
  return el("tr", {},
    el("td", {}, el("span", { class: "co", text: r.company }), title, r.department ? el("span", { class: "sub", text: r.department }) : null),
    el("td", {}, el("span", { class: "chip" }, el("span", { class: `dot g-${group(r.bucket)}` }), (BUCKETS[r.bucket] || [r.bucket])[0])),
    el("td", { class: lvl ? "" : "empty-sm", text: lvl || "—" }),
    loc,
    el("td", { class: "r" + (pay === "—" ? " empty-sm" : ""), "data-label": "Pay", text: pay }),
    el("td", { class: "r", "data-label": "ML required", text: pctOf(r.requires_ml_background) }),
    el("td", { class: "r col-ai", "data-label": "AI skills required", text: pctOf(r.requires_hands_on_ai) }));
}

function update(resetPage = true) {
  if (resetPage) shown = PAGE;
  const list = filtered();
  const body = $("rows");
  body.replaceChildren(...list.slice(0, shown).map(row));
  if (!list.length) body.append(el("tr", {}, el("td", { colspan: "7", text: "No roles match these filters." })));
  $("count").textContent = `${fmt(list.length)} role${list.length === 1 ? "" : "s"}` + (list.length > shown ? `, showing ${fmt(shown)}` : "");
  $("more").hidden = list.length <= shown;
}

async function main() {
  renderEval();
  try {
    const res = await fetch("data.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    roles = data.roles;
    run = data.run;
    renderRun(run);
    renderLedger(data.history);
  } catch (e) {
    $("count").textContent = "Could not load the latest run.";
    $("flow").textContent = "Could not load the latest run.";
    return;
  }
  renderHero();
  renderFlow(run, true);
  new ResizeObserver(() => renderFlow(run, false)).observe($("flow"));
  renderToronto();
  fillSelects();
  // The AI-skills question was added after the first runs; hide its filter and column until the data has it.
  if (!roles.some(hasAiSkills)) {
    $("aiskills").closest("label").hidden = true;
    $("table").classList.add("no-ai");
  }
  for (const id of ["q", "bucket", "company", "sort", "toronto", "aiskills"]) $(id).addEventListener("input", () => update());
  $("filters").addEventListener("submit", (e) => e.preventDefault());
  $("more").addEventListener("click", () => { shown += PAGE; update(false); });
  update();
}

main();
