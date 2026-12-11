// Market: one page. Inflation (one table, kinds of rows selectable), crate forecast, what to do with each item, then Math and logic at the bottom.
// Every number comes from the hub (/api/inflation, built in hub/lib/market-inflation.mjs from hub/formulas/inflation.mjs); this file only draws it.
import "/shared/js/central-store.mjs?app=market-compass&prefix=compass.";
import { initShell, loading } from "/shared/js/shell.mjs";
import { hub } from "/shared/js/hub.mjs";
import { esc, fmt, meso, pct, tile, chip, table, bindSort } from "/shared/js/bento.mjs";
import { renderSeriesChart } from "/shared/js/chart.mjs";
import { addMathPanel } from "/shared/js/math-logic.mjs";
import { compassMath } from "/formulas/math/compass.mjs";

const $ = (s, r = document) => r.querySelector(s);
const status = (t) => { const el = $("#status"); if (el) el.textContent = t; };
let INF = null, INS = new Map(), TYPES = null;   // INS: Cash Shop insight per item name (worn, advice); TYPES: market per item type
const nk = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const store = (k, v) => { try { v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } };
const load = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const UI = { crate: "all", kinds: load("compass.kinds", ["baskets", "groups", "runs"]), iq: "", minGain: load("compass.minGain", { mesos: 0, pct: 0 }), filter: load("compass.filter", { group: "", play: "", q: "", minSold: 0 }), sort: { items: { key: "score", dir: -1 }, infl: { key: "", dir: 1 }, fc: { key: "edge", dir: -1 } } };
const BASE = new Date(2026, 0, 1).getTime(), DAYMS = 864e5;
const dayLabel = (t) => "day " + Math.round((t - BASE) / DAYMS);
const signed = (v, d = 0) => (v == null ? "—" : (v >= 0 ? "+" : "") + pct(v, d));
const tone = (v) => (v == null ? "" : v >= 0 ? "pos" : "neg");
const dayText = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const ago = (iso) => { const d = Math.round((Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(iso)) / DAYMS); return d === 0 ? "today" : d > 0 ? d + " day" + (d === 1 ? "" : "s") + " ago" : "in " + -d + " day" + (d === -1 ? "" : "s"); };

const PLAY = {
  rising: { label: "Rising", tone: "good", how: "Real price up 1%+ a day over 2 weeks and it sells: momentum, size it small and sell into strength." },
  value: { label: "Value", tone: "info", how: "15%+ under its own 30-day level and still sells: a bargain against itself." },
  steady: { label: "Steady", tone: "muted", how: "Moves with inflation: a safe place to park mesos, no extra gain." },
  mature: { label: "Mature", tone: "warn", how: "Old and already far up; little left per day. A slow hold at best." },
  falling: { label: "Falling", tone: "bad", how: "Real price dropping: do not buy; sell if you hold it." },
  thin: { label: "Thin", tone: "muted", how: "Too little data or too few sales to call." },
};
const BASKETS = [["all", "Total market", "Every item with a price history"], ["market", "Base inflation", "Items outside crates: steady supply. The fair measure."], ["scrolls", "Scrolls", "All scrolls"], ["crates", "Crate items", "Fashion from crates"], ["cratesSettled", "Crates after their sale", "7+ days after the sale ended"]];
const MODES = [["baskets", "Whole market"], ["groups", "Item types"], ["runs", "Crates"]];
// one gain filter for every table: hides gains under X mesos or under Y% (both after the 3% tax)
const bigEnough = (mesos, frac) => (!UI.minGain.mesos || (mesos ?? -Infinity) >= UI.minGain.mesos) && (!UI.minGain.pct || (frac ?? -Infinity) * 100 >= UI.minGain.pct);
const gainFields = (id) => `<div class="filters"><label class="field"><span class="field__label">Gain at least (mesos)</span><input data-mingain="mesos" id="${id}-m" type="number" min="0" step="1000" value="${UI.minGain.mesos}"></label><label class="field"><span class="field__label">Gain at least (%)</span><input data-mingain="pct" id="${id}-p" type="number" min="0" step="1" value="${UI.minGain.pct}"></label></div>`;
const f30 = (perDay) => (perDay == null ? null : Math.pow(1 + perDay, 30) - 1);

function inflation() {
  const b = INF.best;
  const head = `<div class="stat-chips">
    <span class="stat-chip"><small>base inflation a day</small>${(b.perDay * 100).toFixed(2)}%</span>
    <span class="stat-chip"><small>a week</small>${signed(b.perWeek, 1)}</span><span class="stat-chip"><small>a month</small>${signed(b.perMonth, 0)}</span>
    <span class="stat-chip stat-chip--${b.confidence === "high" ? "good" : b.confidence === "medium" ? "info" : "warn"}"><small>confidence</small>${esc(b.confidence)}</span>
    <span class="stat-chip"><small>total market a day</small>${INF.baskets.all ? (INF.baskets.all.perDay * 100).toFixed(2) + "%" : "n/a"}</span>
    <span class="stat-chip"><small>crate items a day</small>${INF.baskets.crates ? (INF.baskets.crates.perDay * 100).toFixed(2) + "%" : "n/a"}</span></div>
    <p class="small muted">${esc(b.why)}${b.contaminated ? " Careful: this basket includes post-sale price recovery." : ""} Base inflation is the deflator for everything below.</p>`;
  const seg = `<div class="filters"><div class="seg" role="group" aria-label="Show rows">${MODES.map(([k, l]) => `<button type="button" class="seg__btn${UI.kinds.includes(k) ? " is-active" : ""}" data-mode="${k}" aria-pressed="${UI.kinds.includes(k)}">${l}</button>`).join("")}</div><label class="field"><span class="field__label">Name</span><input id="f-iq" type="search" placeholder="type, crate or basket"></label></div>`;
  return tile("Inflation", head + seg + `<div id="infl-chart"></div><div id="infl-table"></div>`, { id: "sec-inflation" });
}
function drawInflation() {
  const colors = { all: "#5aa9ff", market: "#4cc38a", scrolls: "#b48cff", crates: "#ff9f43", cratesSettled: "#ff7a7a" };
  const series = BASKETS.map(([k, name]) => ({ key: k, name, color: colors[k], points: (INF.baskets[k]?.days || []).map((d) => ({ t: Date.parse(d.t + "T12:00:00Z"), y: d.index, note: d.n + " items" })) })).filter((s) => s.points.length);
  renderSeriesChart($("#infl-chart"), series, { dense: true, thin: true, unit: "x", digits: 3, focus: UI.mode === "baskets" ? null : null, empty: "No price history yet." });
  const rows = [];
  if (UI.kinds.includes("baskets")) for (const [k, name, sub] of BASKETS) { const x = INF.baskets[k]; if (x) rows.push({ kind: "Whole market", name, sub, items: x.items, perDay: x.perDay, perWeek: x.perWeek, perMonth: x.perMonth, f30: f30(x.perDay), days: x.daysUsed }); }
  if (UI.kinds.includes("groups")) for (const g of INF.byGroup || []) rows.push({ kind: "Item type", name: g.group, sub: "", items: g.items, perDay: g.perDay, perWeek: g.perWeek, perMonth: g.perMonth, f30: f30(g.perDay) });
  if (UI.kinds.includes("runs")) for (const c of INF.crates || []) rows.push({ kind: "Crate", name: c.crate, sub: `released ${c.start}${c.period ? ", period " + c.period : ""}`, items: c.items, lowDay: c.lowDay, lowVsStart: c.lowVsStart, nowVsLow: c.nowVsLow });
  const q = UI.iq.toLowerCase(), shown = rows.filter((r) => !q || (r.name + " " + r.kind).toLowerCase().includes(q));
  const html = table({ columns: [
    { key: "name", label: "Name", cell: (r) => `<span class="strong">${esc(r.name)}</span>${r.sub ? `<br><span class="muted small">${esc(r.sub)}</span>` : ""}`, value: (r) => r.name },
    { key: "kind", label: "Kind", cell: (r) => chip(r.kind, r.kind === "Crate" ? "warn" : r.kind === "Item type" ? "info" : "muted"), value: (r) => r.kind },
    { key: "items", label: "Items", num: true, cell: (r) => fmt(r.items), value: (r) => r.items },
    { key: "perDay", label: "A day", num: true, cell: (r) => (r.perDay == null ? "—" : (r.perDay * 100).toFixed(2) + "%"), value: (r) => r.perDay },
    { key: "perWeek", label: "A week", num: true, cell: (r) => signed(r.perWeek, 1), value: (r) => r.perWeek },
    { key: "perMonth", label: "A month", num: true, cell: (r) => signed(r.perMonth, 0), value: (r) => r.perMonth },
    { key: "f30", label: "Next 30 days", num: true, title: "Forecast: the daily rate carried forward 30 days", cell: (r) => (r.f30 == null ? "—" : `<span class="${tone(r.f30)}">${signed(r.f30, 0)}</span>`), value: (r) => r.f30 },
    { key: "lowDay", label: "Cheapest day", num: true, title: "Crates: median day after release when an item hit its lowest price", cell: (r) => (r.lowDay == null ? "—" : "day " + r.lowDay), value: (r) => r.lowDay },
    { key: "lowVsStart", label: "Low vs opening", num: true, cell: (r) => (r.lowVsStart == null ? "—" : `<span class="${tone(r.lowVsStart)}">${signed(r.lowVsStart)}</span>`), value: (r) => r.lowVsStart },
    { key: "nowVsLow", label: "Now vs low", num: true, cell: (r) => (r.nowVsLow == null ? "—" : `<span class="${tone(r.nowVsLow)}">${signed(r.nowVsLow)}</span>`), value: (r) => r.nowVsLow },
  ], rows: shown, sort: UI.sort.infl, empty: "Pick at least one kind of row." });
  $("#infl-table").innerHTML = html;
}

function forecast() {
  const F = INF.forecast; if (!F) return tile("Crate forecast", '<p class="empty">No forecast yet.</p>');
  const t = F.timing.all, curve = F.curves.all || [];
  const lead = t ? `<div class="stat-chips">
    <span class="stat-chip"><small>cheapest</small>${pct(t.buy.p, 0)} through the sale (about ${pct(t.buy.ratio, 0)} of the opening price)</span>
    ${t.sell ? `<span class="stat-chip"><small>best to sell</small>${pct(t.sell.p - 1, 0)} of a sale length after it ends</span><span class="stat-chip stat-chip--good"><small>buy low, sell high, after 3% tax</small>${signed(t.edge, 0)}</span>` : ""}
    <span class="stat-chip"><small>grace window</small>${F.graceDays} days after the sale</span><span class="stat-chip"><small>learned from</small>${F.learnedFrom.length} finished crates</span></div>` : '<p class="small muted">Not enough finished crates to learn from yet.</p>';
  const crateCols = (withCrate) => [
    { key: "name", label: "Item", cell: (i) => esc(i.name), value: (i) => i.name },
    ...(withCrate ? [{ key: "crate", label: "Crate", cell: (i) => esc(i.crate) + " " + chip(i.status, i.status === "on sale" ? "good" : i.status === "grace window" ? "warn" : "muted"), value: (i) => i.crate }] : []),
    { key: "price", label: "Price now", num: true, cell: (i) => meso(i.price), value: (i) => i.price },
    { key: "buyOn", label: "Cheapest", cell: (i) => `${esc(dayText(i.buyOn))} <span class="muted small">${esc(ago(i.buyOn))}</span> ${i.passed ? chip("passed", "muted") : i.buyNow ? chip("now", "good") : chip("ahead", "info")}`, value: (i) => i.buyOn },
    { key: "low", label: "Low expected", num: true, cell: (i) => (i.expectedLow ? meso(i.expectedLow) + ' <span class="muted small">' + signed(i.lowVsNow, 0) + "</span>" : '<span class="muted">already past</span>'), value: (i) => i.expectedLow },
    { key: "sellOn", label: "Sell around", cell: (i) => (i.sellOn ? `${esc(dayText(i.sellOn))} <span class="muted small">${esc(ago(i.sellOn))}</span>` : "—"), value: (i) => i.sellOn },
    { key: "peak", label: "Peak expected", num: true, cell: (i) => (i.expectedPeak ? meso(i.expectedPeak) : "—"), value: (i) => i.expectedPeak },
    { key: "edge", label: "Gain after tax", num: true, title: "This item's own swing: how hard its price followed the crate curve so far (amp), on its own price", cell: (i) => `<span class="${tone(i.edge)}">${signed(i.edge, 0)}</span>${i.amp != null ? `<br><span class="muted small">swing ×${fmt(i.amp, 2)}</span>` : ""}`, value: (i) => i.edge },
    { key: "gain", label: "Gain in mesos", num: true, title: "Expected peak less 3% tax, less the buy price", cell: (i) => (i.gain == null ? "—" : `<span class="${tone(i.gain)}">${meso(Math.round(i.gain))}</span>`), value: (i) => i.gain },
    { key: "sold", label: "Sold a day", num: true, cell: (i) => (i.perDay == null ? "—" : fmt(i.perDay, 1)), value: (i) => i.perDay },
    { key: "worn", label: "Worn", num: true, title: "Characters wearing it (ClassicRank)", cell: (i) => { const x = INS.get(nk(i.name)); return x?.worn != null ? fmt(x.worn, 0) : "—"; }, value: (i) => INS.get(nk(i.name))?.worn ?? -1 },
    { key: "sure", label: "Sure", num: true, title: "How likely you can actually sell it near the peak: more sales a day, more sure", cell: (i) => (i.sure == null ? "—" : pct(i.sure, 0)), value: (i) => i.sure },
  ];
  const keep = (i) => bigEnough(i.gain, i.edge);
  // every crate's items in ONE table you can sort by anything (cheapest day, gain, price, crate...)
  window.__allCrates = () => {
    const rows = F.live.filter((r) => r.learnable).flatMap((r) => r.items.map((i) => ({ ...i, crate: r.crate.replace(" Mystery Fashion Crate", "").replace("Mystery Fashion Crate", "Mystery") + (r.period ? " " + r.period : ""), status: r.status })));
    return rows.length ? table({ columns: crateCols(true), rows: rows.filter(keep), sort: UI.sort.fc, empty: "No item gains that much." }) : '<p class="small muted">No prices captured for the running crates yet: scan their items from the Wiki Data page.</p>';
  };
  const runCard = window.__runCard = (r) => {
    const all = r.items.filter(keep), rows = all.slice(0, 12);
    const tag = chip(r.status, r.status === "on sale" ? "good" : r.status === "grace window" ? "warn" : "muted");
    const body = `<p class="small">Sale ${esc(dayText(r.start))} to ${esc(dayText(r.end))} (${r.lengthDays} days), grace window until ${esc(dayText(r.graceEnds))}. ${pct(Math.min(1, r.progress), 0)} of the sale has passed${r.progress > 1 ? ", " + Math.max(0, Math.round((r.progress - 1) * r.lengthDays)) + " day(s) into the grace window" : ""}.</p>` +
      (!r.learnable ? `<p class="small muted">This crate runs far longer than any finished one, so there is nothing like it to learn timing from. Watch the Per crate table above.</p>` : rows.length ? table({ columns: crateCols(false), rows, sort: UI.sort.fc, empty: "No prices for this crate's items yet." }) + (all.length > 12 ? `<p class="small muted">${all.length - 12} more items.</p>` : "") : r.items.length ? '<p class="small muted">No item of this crate gains that much.</p>' : '<p class="small muted">No prices captured for this crate yet: scan its items from the Wiki Data page.</p>');
    return `<div class="sub-block"><h3>${esc(r.crate)}${r.period ? " · period " + esc(r.period) : ""} ${tag}</h3>${body}</div>`;
  };
  return tile("Crate forecast", lead + '<div id="chart-phase"></div><p class="small muted">Median price of the crate items against how far through the sale they are (0% = first day, 100% = last sale day), inflation taken out. Each crate counts once per step. Every finished crate of 30 days or less teaches it, the Founder’s included. The cheapest day can be ahead of you or already behind you: each item says which.</p>' + `<div class="seg" role="tablist" aria-label="Crate"><button type="button" role="tab" class="seg__btn${UI.crate === "all" ? " is-active" : ""}" data-crate="all" aria-selected="${UI.crate === "all"}">All crates</button>${F.live.map((r, i) => `<button type="button" role="tab" class="seg__btn${i === UI.crate ? " is-active" : ""}" data-crate="${i}" aria-selected="${i === UI.crate}">${esc(r.crate.replace(" Mystery Fashion Crate", "").replace("Mystery Fashion Crate", "Mystery") + (r.period ? " " + r.period : ""))}</button>`).join("")}</div>${gainFields("fc-gain")}<div id="crate-card">${UI.crate === "all" ? window.__allCrates() : F.live[UI.crate] ? runCard(F.live[UI.crate]) : ""}</div>`, { id: "sec-forecast" });
}
function drawPhase() {
  const F = INF.forecast; if (!F) return; const curve = F.curves.all || [], x = (p) => BASE + p * 100 * DAYMS;
  renderSeriesChart($("#chart-phase"), [{ key: "mid", name: "Typical item", color: "#4cc38a", points: curve.map((c) => ({ t: x(c.p), y: c.ratio, note: c.runs + " crates" })) }, { key: "lo", name: "Lowest crate", color: "#5aa9ff", cls: "is-dashed", points: curve.map((c) => ({ t: x(c.p), y: c.lo })) }, { key: "hi", name: "Highest crate", color: "#ff7a7a", cls: "is-dashed", points: curve.map((c) => ({ t: x(c.p), y: c.hi })) }], { dense: true, thin: true, unit: "x", digits: 2, xLabel: (tt) => pct((tt - BASE) / DAYMS / 100, 0), empty: "Not enough finished crates yet." });
}

const filtered = () => INF.items.filter((r) => { const f = UI.filter; return bigEnough(r.gain30, r.gain30Pct) && (!f.group || r.group === f.group) && (!f.play || r.play === f.play) && (!f.q || r.name.toLowerCase().includes(f.q.toLowerCase())) && (!f.minSold || (r.perDay ?? 0) >= f.minSold); });
function holdings() {
  const groups = [...new Set(INF.items.map((r) => r.group))].sort(), counts = Object.fromEntries(Object.keys(PLAY).map((k) => [k, INF.items.filter((r) => r.play === k).length]));
  const top = (k, n = 5) => INF.items.filter((r) => r.play === k).sort((a, b) => (b.score ?? -9) - (a.score ?? -9)).slice(0, n);
  const li = (rows, f) => `<ul class="small">${rows.map((r) => `<li>${esc(r.name)} <span class="muted">${f(r)}</span></li>`).join("") || '<li class="muted">none right now</li>'}</ul>`;
  const rec = (r) => (r.recent?.perDay == null ? "" : signed(r.recent.perDay, 1) + " a day");
  const cards = `<div class="plays">
    <div class="play-card" data-play="rising" tabindex="0" role="button" title="Show these in the table below"><h3>${chip("Rising", "good")} ${counts.rising}</h3><p class="small muted">${esc(PLAY.rising.how)}</p>${li(top("rising"), rec)}</div>
    <div class="play-card" data-play="value" tabindex="0" role="button" title="Show these in the table below"><h3>${chip("Value", "info")} ${counts.value}</h3><p class="small muted">${esc(PLAY.value.how)}</p>${li(top("value"), (r) => signed(r.recent?.vsBase, 0) + " vs 30 days")}</div>
    <div class="play-card" data-play="steady" tabindex="0" role="button" title="Show these in the table below"><h3>${chip("Steady", "muted")} ${counts.steady}</h3><p class="small muted">${esc(PLAY.steady.how)}</p>${li(top("steady", 4), (r) => (r.perDay != null ? fmt(r.perDay, 0) + "/day sold" : ""))}</div>
    <div class="play-card" data-play="mature" tabindex="0" role="button" title="Show these in the table below"><h3>${chip("Mature", "warn")} ${counts.mature}</h3><p class="small muted">${esc(PLAY.mature.how)}</p>${li(top("mature", 4), (r) => signed(r.nominal, 0) + " since first price, " + rec(r))}</div></div>`;
  const cols = [
    { key: "name", label: "Item", cell: (r) => `<span class="strong">${esc(r.name)}</span><br><span class="muted small">${esc(r.group)}${r.from?.length ? " · " + esc(r.from.join(", ")) : ""}</span>`, value: (r) => r.name },
    { key: "play", label: "Call", cell: (r) => chip(PLAY[r.play].label, PLAY[r.play].tone) + `<br><span class="muted small">${esc(r.why || "")}</span>`, value: (r) => r.play },
    { key: "price", label: "Price", num: true, cell: (r) => meso(r.price), value: (r) => r.price },
    { key: "recent", label: "Real growth a day (2 weeks)", num: true, title: "Inflation taken out; robust trend of the last 14 days", cell: (r) => (r.recent?.perDay == null ? "—" : `<span class="${tone(r.recent.perDay)}">${signed(r.recent.perDay, 1)}</span>`), value: (r) => r.recent?.perDay },
    { key: "long", label: "30 days", num: true, cell: (r) => (r.recent?.perDayLong == null ? "—" : signed(r.recent.perDayLong, 1) + " a day"), value: (r) => r.recent?.perDayLong },
    { key: "vs", label: "vs own 30-day level", num: true, cell: (r) => (r.recent?.vsBase == null ? "—" : `<span class="${tone(r.recent.vsBase)}">${signed(r.recent.vsBase, 0)}</span>`), value: (r) => r.recent?.vsBase },
    { key: "f7", label: "In 7 days", num: true, title: "Forecast: base inflation plus this item's own trend, shrunk when it rests on few prices and kept inside the market's range", cell: (r) => (r.f7 == null ? "—" : meso(Math.round(r.f7))), value: (r) => r.f7 },
    { key: "f30", label: "In 30 days", num: true, cell: (r) => (r.f30 == null ? "—" : meso(Math.round(r.f30))), value: (r) => r.f30 },
    { key: "gain30", label: "Gain in 30 days after tax", num: true, cell: (r) => (r.gain30 == null ? "—" : `<span class="${tone(r.gain30)}">${meso(Math.round(r.gain30))}</span><br><span class="muted small">${signed(r.gain30Pct, 0)}</span>`), value: (r) => r.gain30 },
    { key: "age", label: "Age", num: true, cell: (r) => (r.recent ? r.recent.ageDays + " d" : "—"), value: (r) => r.recent?.ageDays },
    { key: "perDay", label: "Sold a day", num: true, cell: (r) => (r.perDay == null ? "—" : fmt(r.perDay, 0)), value: (r) => r.perDay },
    { key: "nominal", label: "Since first price", num: true, title: "Shown for context only: it does not decide the call", cell: (r) => `<span class="muted">${signed(r.nominal, 0)}</span>`, value: (r) => r.nominal },
    { key: "worn", label: "Worn", num: true, title: "Characters wearing it (ClassicRank): a worn copy can never be traded again", cell: (r) => { const x = INS.get(nk(r.name)); return x?.worn != null ? fmt(x.worn, 0) : "—"; }, value: (r) => INS.get(nk(r.name))?.worn ?? -1 },
    { key: "advice", label: "Cash advice", title: "The hub's buy / hold / sell for Cash Shop items (30-day forecast in brackets)", cell: (r) => { const x = INS.get(nk(r.name)); return x ? `${esc(x.action)}<br><span class="muted small">${x.predict_pct == null ? "" : (x.predict_pct > 0 ? "+" : "") + x.predict_pct + "% in 30 d"}</span>` : "—"; }, value: (r) => INS.get(nk(r.name))?.score ?? -1 },
    { key: "score", label: "Score", num: true, cell: (r) => (r.score == null ? "—" : (r.score * 100).toFixed(2)), value: (r) => r.score },
  ];
  window.__cols = cols;
  return tile("What to do with each item", cards + `<p class="small muted">The call looks at the last two weeks with inflation taken out, how old the item is, and how cheap it is against its own recent level. What an item gained since its first price does not decide it: an item already up 1200% and creeping 0.3% a day is Mature, not a buy. New, cheap or sought-after items that are climbing now come first.</p>
    <div class="filters">
      <label class="field"><span class="field__label">Type</span><select id="f-group"><option value="">All</option>${groups.map((g) => `<option${UI.filter.group === g ? " selected" : ""}>${esc(g)}</option>`).join("")}</select></label>
      <label class="field"><span class="field__label">Call</span><select id="f-play"><option value="">All</option>${Object.entries(PLAY).map(([k, v]) => `<option value="${k}"${UI.filter.play === k ? " selected" : ""}>${esc(v.label)}</option>`).join("")}</select></label>
      <label class="field"><span class="field__label">Name</span><input id="f-q" type="search" value="${esc(UI.filter.q)}" placeholder="search"></label>
      <label class="field"><span class="field__label">Sold a day at least</span><input id="f-sold" type="number" min="0" step="1" value="${UI.filter.minSold}"></label></div>${gainFields("it-gain")}<div id="item-table"></div>`, { id: "sec-items" });
}
function drawItems() { const rows = filtered(); $("#item-table").innerHTML = `<p class="small muted">${fmt(rows.length)} of ${fmt(INF.items.length)} items (${fmt(INF.items.filter((r) => r.sources?.includes("listed")).length)} with current cozy.markets or meso.watch prices)</p>` + table({ columns: window.__cols, rows, sort: UI.sort.items, empty: "No item matches." }); }

function page() {
  const types = TYPES?.length ? tile("Market by item type", `<p class="small muted">Every listing and sale cozy.markets has seen. Volume = sold × usual price.</p>` + table({ columns: [{ key: "type", label: "Type" }, { key: "items", label: "Items", num: true }, { key: "sold", label: "Sold ever", num: true, cell: (r) => fmt(r.sold, 0) }, { key: "sell_through", label: "Sell-through", num: true, cell: (r) => (r.sell_through == null ? "—" : r.sell_through + "%") }, { key: "volume", label: "Volume", num: true, cell: (r) => meso(r.volume) }, { key: "volume_share", label: "Share", num: true, cell: (r) => r.volume_share + "%" }], rows: TYPES }), { id: "sec-types" }) : "";
  $("#page").innerHTML = `${inflation()}${types}${forecast()}${holdings()}${tile("Data coverage and scanning", `<p>What the hub holds for every item (icons, current prices, listings, price history, when it was last checked) and the tools to scan more live in the Wiki: <a href="/hub/data.html">open the Data page</a>.</p>`, { id: "sec-data" })}`;
  drawInflation(); drawPhase(); drawItems();
  const p = $("#page");
  p.addEventListener("click", (e) => { const c = e.target.closest("[data-crate]"); if (!c) return; UI.crate = c.dataset.crate === "all" ? "all" : Number(c.dataset.crate); const run = INF.forecast.live[UI.crate]; p.querySelectorAll("[data-crate]").forEach((b) => { const on = (b.dataset.crate === "all" ? "all" : Number(b.dataset.crate)) === UI.crate; b.classList.toggle("is-active", on); b.setAttribute("aria-selected", String(on)); }); $("#crate-card").innerHTML = UI.crate === "all" ? window.__allCrates() : window.__runCard(run); });
  bindSort($("#crate-card"), UI.sort.fc, () => { $("#crate-card").innerHTML = UI.crate === "all" ? window.__allCrates() : window.__runCard(INF.forecast.live[UI.crate]); });
  p.addEventListener("click", (e) => { const m = e.target.closest("[data-mode]"); if (!m) return; const k = m.dataset.mode; UI.kinds = UI.kinds.includes(k) ? UI.kinds.filter((x) => x !== k) : [...UI.kinds, k]; store("compass.kinds", UI.kinds); const on = UI.kinds.includes(k); m.classList.toggle("is-active", on); m.setAttribute("aria-pressed", String(on)); drawInflation(); });
  $("#f-iq").oninput = (e) => { UI.iq = e.target.value; drawInflation(); };
  p.addEventListener("change", (e) => { const g = e.target.closest("[data-mingain]"); if (!g) return; UI.minGain[g.dataset.mingain] = Math.max(0, Number(g.value) || 0); store("compass.minGain", UI.minGain); p.querySelectorAll(`[data-mingain="${g.dataset.mingain}"]`).forEach((x) => { if (x !== g) x.value = g.value; }); drawItems(); $("#crate-card").innerHTML = UI.crate === "all" ? window.__allCrates() : window.__runCard(INF.forecast.live[UI.crate]); });
  bindSort($("#infl-table"), UI.sort.infl, drawInflation);
  bindSort($("#item-table"), UI.sort.items, drawItems);
  p.addEventListener("click", (e) => { const c = e.target.closest("[data-play]"); if (!c) return; UI.filter.play = c.dataset.play; store("compass.filter", UI.filter); $("#f-play").value = UI.filter.play; drawItems(); $("#sec-items").scrollIntoView({ behavior: "smooth", block: "start" }); });
  const set = (k, v) => { UI.filter[k] = v; store("compass.filter", UI.filter); drawItems(); };
  $("#f-group").onchange = (e) => set("group", e.target.value); $("#f-play").onchange = (e) => set("play", e.target.value);
  $("#f-q").oninput = (e) => set("q", e.target.value); $("#f-sold").onchange = (e) => set("minSold", Number(e.target.value) || 0);
}

async function main() {
  window.__appLoading = true;
  await initShell({ appId: "market-compass", defaultNav: "left", defaultShape: "soft", arrange: ["#page"], footer: { about: "Inflation, crate timing and what to do with each item. Your data stays on your computer.", sources: [{ name: "meowdb.com", url: "https://meowdb.com/msclassic/", used: "Price history" }, { name: "cozy.markets", url: "https://cozy.markets/", used: "Prices and sales" }, { name: "meso.watch", url: "https://meso.watch/", used: "Prices" }] } });
  loading.step("Reading the market", 0.4);
  try { const ci = await hub("/api/cash-insights", { ttl: 0 }); INS = new Map(ci.items.map((x) => [nk(x.name), x])); } catch { /* optional */ }
  try { TYPES = (await hub("/api/market-by-type", { ttl: 0 })).types; } catch { /* optional */ }
  try { INF = await hub("/api/inflation", { ttl: 0 }); } catch (e) { status("The hub is off: " + e.message); loading.done(); return; }
  if (!INF || INF.error) { status(INF?.error || "No data yet."); loading.done(); return; }
  status(`Prices up to ${INF.lastDay}; ${INF.items.length} items.`);
  page();
  addMathPanel({ render: () => compassMath(INF) });
  setTimeout(() => loading.done(), 80);
}
main().catch((e) => { loading.done(); console.error(e); status("Error: " + e.message); });
