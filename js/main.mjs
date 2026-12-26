// Market: one page. Inflation (one table, kinds of rows selectable), crate forecast, what to do with each item, then Math and logic at the bottom.
// Every number comes from the hub (/api/inflation, built in hub/lib/market-inflation.mjs from hub/formulas/inflation.mjs); this file only draws it.
// Drawn with lit-html: the page frame once, then each live part (series chips, inflation table, crate card, item table) in its own container.
import { keepPosition } from "/shared/js/keep-position.mjs";
import { itemLink, itemHref } from "/shared/js/item-link.mjs";
import { mountItemSearch } from "/shared/js/item-search.mjs";
import { appPrefs } from "/shared/js/app-prefs.mjs";
import { priceRangeView, bindPriceRange } from "/shared/js/price-range.mjs";
import { initShell, loading } from "/shared/js/shell.mjs";
import { startLoad } from "/shared/js/loader.mjs";
import { loadInto } from "/shared/js/lazy-section.mjs";
import { cached } from "/shared/js/data-cache.mjs";
import { hub, hubGameItems, hubUrl, GAME_SOURCE } from "/shared/js/hub.mjs";
// the game client's icon for each cash item (by name), shown next to the names in the lists
let GAMEICON = new Map();
let REFILL_PLAYS = () => {};
import { fmt, meso, pct, bindSort } from "/shared/js/bento.mjs";
import { MESOWATCH_CREDIT, sourceCredit } from "/shared/js/source-credit.mjs";
import { html, nothing, live, draw, fresh, sty } from "/shared/js/view.mjs";
import { tableView } from "/shared/js/table-view.mjs";
import { itemIcon } from "/shared/js/item-icon.mjs";
import { emptyState, errorBanner } from "/shared/js/data-states.mjs";
import { tileView as tile, badge as chip } from "/shared/js/parts.mjs";
import { renderSeriesChart } from "/shared/js/chart.mjs";
import { huntTile, startHunt } from "./hunt.mjs";
import { addMathPanel, mathPanelView } from "/shared/js/math-logic.mjs";

/** @param {string} s @param {ParentNode} [r] @returns {any} */
const $ = (s, r = document) => r.querySelector(s);
const status = (t) => { const el = $("#status"); if (el) el.textContent = t; };
const showError = (message, error) => { const host = $("#page"); if (host) draw(errorBanner({ message, error, onRetry: () => location.reload() }), host); };
let INF = null, INS = new Map(), TYPES = null;   // INS: Cash Shop insight per item name (worn, advice); TYPES: market per item type
const nk = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
// every "compass.*" setting is one hub document per profile (lib/prefs-doc.mjs); localStorage stays the instant first paint and the offline copy
const mirror = appPrefs({
  app: "market", onStatus: (_s, t) => { try { status(t); } catch { /* page not ready */ } },
  readLocal: () => { try { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("compass.")) o[k] = JSON.parse(localStorage.getItem(k)); } return Object.keys(o).length ? o : null; } catch { return null; } },
  writeLocal: (doc) => { try { for (const [k, v] of Object.entries(doc)) if (k.startsWith("compass.")) localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } },
});
const store = (k, v) => { try { v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } mirror.save(); };
const load = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const UI = { series: load("compass.series", ["market", "all", "crates"]), price: load("compass.price", { lo: 0, hi: 0 }), fcPrice: load("compass.fcPrice", { lo: 0, hi: 0 }), crate: /** @type {number | "all"} */ ("all"), kinds: load("compass.kinds", ["baskets", "groups", "runs"]), iq: "", minGain: load("compass.minGain", { mesos: 0, pct: 0 }), filter: load("compass.filter", { group: "", play: "", q: "", minSold: 0 }), sort: { items: { key: "score", dir: -1 }, infl: { key: "", dir: 1 }, fc: { key: "edge", dir: -1 } } };
const BASE = new Date(2026, 0, 1).getTime(), DAYMS = 864e5;
const signed = (v, d = 0) => (v == null ? "—" : (v >= 0 ? "+" : "") + pct(v, d));
const tone = (v) => (v == null ? "" : v >= 0 ? "pos" : "neg");
const toned = (v, text) => html`<span class=${tone(v)}>${text}</span>`;
const sub = (text) => html`<br><small class="muted">${text}</small>`;
const dayText = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const ago = (iso) => { const d = Math.round((Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(iso)) / DAYMS); return d === 0 ? "today" : d > 0 ? d + " day" + (d === 1 ? "" : "s") + " ago" : "in " + -d + " day" + (d === -1 ? "" : "s"); };
const shortCrate = (r) => r.crate.replace(" Mystery Fashion Crate", "").replace("Mystery Fashion Crate", "Mystery") + (r.period ? " " + r.period : "");
const statusChip = (s) => chip(s, s === "on sale" ? "good" : s === "grace window" ? "warn" : "muted");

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
const gainFields = (id) => html`<div class="filters"><label class="field"><span class="field__label">Gain at least (mesos)</span><input data-mingain="mesos" id=${`${id}-m`} type="number" min="0" step="1000" .value=${live(String(UI.minGain.mesos))}></label><label class="field"><span class="field__label">Gain at least (%)</span><input data-mingain="pct" id=${`${id}-p`} type="number" min="0" step="1" .value=${live(String(UI.minGain.pct))}></label></div>`;
const f30 = (perDay) => (perDay == null ? null : Math.pow(1 + perDay, 30) - 1);

function inflation() {
  const b = INF.best;
  const head = html`<div class="stat-chips">
    <span class="stat-chip"><small>base inflation a day</small>${(b.perDay * 100).toFixed(2)}%</span>
    <span class="stat-chip"><small>a week</small>${signed(b.perWeek, 1)}</span><span class="stat-chip"><small>a month</small>${signed(b.perMonth, 0)}</span>
    <span class=${`stat-chip stat-chip--${b.confidence === "high" ? "good" : b.confidence === "medium" ? "info" : "warn"}`}><small>confidence</small>${b.confidence}</span>
    <span class="stat-chip"><small>total market a day</small>${INF.baskets.all ? (INF.baskets.all.perDay * 100).toFixed(2) + "%" : "n/a"}</span>
    <span class="stat-chip"><small>crate items a day</small>${INF.baskets.crates ? (INF.baskets.crates.perDay * 100).toFixed(2) + "%" : "n/a"}</span></div>
    <p class="small muted">${b.why}${b.contaminated ? " Careful: this basket includes post-sale price recovery." : ""} Base inflation is the deflator for everything below.</p>`;
  const seg = html`<div class="filters"><div class="seg" role="group" aria-label="Show rows" id="infl-modes"></div><label class="field"><span class="field__label">Name</span><input id="f-iq" type="search" placeholder="type, crate or basket"></label><div id="item-find"></div></div>`;
  return tile("Inflation", html`${head}<div id="infl-series" class="series-toggles" role="group" aria-label="Lines in the chart"></div><div id="infl-chart"></div>${seg}<div id="infl-table"></div>`, { id: "sec-inflation" });
}
// every basket and every item type is a line you switch on and off (chips above the chart); the table below has its own filter
const PAL = ["#5aa9ff", "#4cc38a", "#b48cff", "#ff9f43", "#ff7a7a", "#f2c94c", "#2ec4b6", "#e76fda", "#9bc53d", "#ff5c8a", "#7ad3ff", "#c0a36e", "#8d99ae", "#06d6a0", "#ef476f"];
function seriesList() {
  const out = BASKETS.filter(([k]) => INF.baskets[k]?.days?.length).map(([k, name]) => ({ key: k, name, days: INF.baskets[k].days }));
  for (const g of INF.byGroup || []) if (g.days?.length) out.push({ key: "g:" + g.group, name: g.group, days: g.days });
  return out.map((x, i) => ({ ...x, color: PAL[i % PAL.length] }));
}
function drawChart() {
  const all = seriesList(), on = new Set(UI.series);
  draw(html`${all.map((x) => html`<button type="button" class="chip-toggle btn--sm" data-series=${x.key} aria-pressed=${String(on.has(x.key))} ${sty(`--series:${x.color}`)} title=${on.has(x.key) ? "Shown: click to hide" : "Hidden: click to show"}>${x.name}</button>`)}<button type="button" class="btn btn--sm btn--ghost" data-series-all="1">All</button><button type="button" class="btn btn--sm btn--ghost" data-series-none="1">None</button>`, $("#infl-series"));
  const series = all.filter((x) => on.has(x.key)).map((x) => ({ key: x.key, name: x.name, color: x.color, points: x.days.map((d) => ({ t: Date.parse(d.t + "T12:00:00Z"), y: d.index, note: d.n + " items" })) }));
  renderSeriesChart($("#infl-chart"), series, { dense: true, thin: true, unit: "x", digits: 3, empty: "Switch a line on above." });
}
const INFL_COLS = [
  { key: "name", label: "Name", cell: (r) => html`<span class="strong">${r.name}</span>${r.sub ? html`<br><span class="muted small">${r.sub}</span>` : nothing}`, value: (r) => r.name },
  { key: "kind", label: "Kind", cell: (r) => chip(r.kind, r.kind === "Crate" ? "warn" : r.kind === "Item type" ? "info" : "muted"), value: (r) => r.kind },
  { key: "items", label: "Items", num: true, cell: (r) => fmt(r.items), value: (r) => r.items },
  { key: "perDay", label: "A day", num: true, cell: (r) => (r.perDay == null ? "—" : (r.perDay * 100).toFixed(2) + "%"), value: (r) => r.perDay },
  { key: "perWeek", label: "A week", num: true, cell: (r) => signed(r.perWeek, 1), value: (r) => r.perWeek },
  { key: "perMonth", label: "A month", num: true, cell: (r) => signed(r.perMonth, 0), value: (r) => r.perMonth },
  { key: "f30", label: "Next 30 days", num: true, title: "Forecast: the daily rate carried forward 30 days", cell: (r) => (r.f30 == null ? "—" : toned(r.f30, signed(r.f30, 0))), value: (r) => r.f30 },
  { key: "lowDay", label: "Cheapest day", num: true, title: "Crates: median day after release when an item hit its lowest price", cell: (r) => (r.lowDay == null ? "—" : "day " + r.lowDay), value: (r) => r.lowDay },
  { key: "lowVsStart", label: "Low vs opening", num: true, cell: (r) => (r.lowVsStart == null ? "—" : toned(r.lowVsStart, signed(r.lowVsStart))), value: (r) => r.lowVsStart },
  { key: "nowVsLow", label: "Now vs low", num: true, cell: (r) => (r.nowVsLow == null ? "—" : toned(r.nowVsLow, signed(r.nowVsLow))), value: (r) => r.nowVsLow },
];
function drawInflation() {
  drawChart();
  draw(html`${MODES.map(([k, l]) => html`<button type="button" class=${`seg__btn${UI.kinds.includes(k) ? " is-active" : ""}`} data-mode=${k} aria-pressed=${String(UI.kinds.includes(k))}>${l}</button>`)}`, $("#infl-modes"));
  const rows = [];
  if (UI.kinds.includes("baskets")) for (const [k, name, s] of BASKETS) { const x = INF.baskets[k]; if (x) rows.push({ kind: "Whole market", name, sub: s, items: x.items, perDay: x.perDay, perWeek: x.perWeek, perMonth: x.perMonth, f30: f30(x.perDay), days: x.daysUsed }); }
  if (UI.kinds.includes("groups")) for (const g of INF.byGroup || []) rows.push({ kind: "Item type", name: g.group, sub: "", items: g.items, perDay: g.perDay, perWeek: g.perWeek, perMonth: g.perMonth, f30: f30(g.perDay) });
  if (UI.kinds.includes("runs")) for (const c of INF.crates || []) rows.push({ kind: "Crate", name: c.crate, sub: `released ${c.start}${c.period ? ", period " + c.period : ""}`, items: c.items, lowDay: c.lowDay, lowVsStart: c.lowVsStart, nowVsLow: c.nowVsLow });
  const q = UI.iq.toLowerCase(), shown = rows.filter((r) => !q || (r.name + " " + r.kind).toLowerCase().includes(q));
  draw(tableView({ columns: INFL_COLS, rows: shown, sort: UI.sort.infl, empty: "Pick at least one kind of row." }), $("#infl-table"));
}

const when = (iso) => html`${dayText(iso)}<br><small class="muted">${ago(iso)}</small>`;
const crateCols = (withCrate) => [
  { key: "name", label: "Item", cell: (i) => html`<span class="strong">${itemLink({ name: i.name })}</span>${withCrate ? html`<br><small class="muted">${i.crate}</small> ${statusChip(i.status)}` : nothing}${i.extreme ? html` ${chip("extreme", "good")}` : nothing}`, value: (i) => i.name },
  { key: "price", label: "Price now", num: true, cell: (i) => meso(i.price), value: (i) => i.price },
  { key: "buyOn", label: "Cheapest", cell: (i) => html`${when(i.buyOn)} ${i.passed ? chip("passed", "muted") : i.buyNow ? chip("now", "good") : chip("ahead", "info")}`, value: (i) => i.buyOn },
  { key: "low", label: "Low expected", num: true, cell: (i) => (i.expectedLow ? html`${meso(i.expectedLow)}${sub(`${signed(i.lowVsNow, 0)} vs now`)}` : html`<small class="muted">already past</small>`), value: (i) => i.expectedLow },
  { key: "sellOn", label: "Sell around", cell: (i) => (i.sellOn ? when(i.sellOn) : "—"), value: (i) => i.sellOn },
  { key: "peak", label: "Peak expected", num: true, title: "From the crate curve; below it the range look-alike items reached in 30 days (bad to extreme case)", cell: (i) => html`${i.expectedPeak ? meso(i.expectedPeak) : "—"}${i.analog ? sub(`look-alikes ${signed(i.analog.q10, 0)} to ${signed(i.analog.q90, 0)}`) : nothing}`, value: (i) => i.expectedPeak },
  { key: "gain", label: "Gain after tax", num: true, title: "Expected peak less 3% tax, less the buy price; the swing is how hard this item followed the crate curve", cell: (i) => html`${i.gain == null ? "—" : toned(i.gain, meso(Math.round(i.gain)))}<br><small class=${tone(i.edge)}>${signed(i.edge, 0)}</small>${i.amp != null ? html` <small class="muted">×${fmt(i.amp, 2)}</small>` : nothing}`, value: (i) => i.gain },
  { key: "sold", label: "Sold / worn", num: true, title: "Sold a day; characters wearing it (ClassicRank); burn = worn ÷ (worn + listed)", cell: (i) => { const x = INS.get(nk(i.name)); return html`${i.perDay == null ? "—" : fmt(i.perDay, 1) + "/d"}${sub(`${x?.worn != null ? fmt(x.worn, 0) + " worn" : "—"}${i.facts?.burn ? " · " + pct(i.facts.burn, 0) + " burn" : ""}`)}`; }, value: (i) => i.perDay },
  { key: "sure", label: "Sure", num: true, title: "Can you sell near the peak (sales a day), and the share of look-alikes that rose", cell: (i) => html`${i.sure == null ? "—" : pct(i.sure, 0)}${i.analog ? sub(`${pct(i.analog.up, 0)} rose`) : nothing}`, value: (i) => i.sure },
];
const keepCrateItem = (i) => bigEnough(i.gain, i.edge) && (!UI.fcPrice.lo || (i.price ?? 0) >= UI.fcPrice.lo) && (!UI.fcPrice.hi || (i.price ?? Infinity) <= UI.fcPrice.hi);
// every crate's items in ONE table you can sort by anything (cheapest day, gain, price, crate...)
function allCrates() {
  const rows = INF.forecast.live.filter((r) => r.learnable).flatMap((r) => r.items.map((i) => ({ ...i, crate: shortCrate(r), status: r.status })));
  return rows.length ? tableView({ columns: crateCols(true), rows: rows.filter(keepCrateItem), sort: UI.sort.fc, empty: "No item gains that much.", fit: true }) : html`<p class="small muted">No prices captured for the running crates yet: scan their items from the Wiki Data page.</p>`;
}
function runCard(r) {
  if (!r) return nothing;
  const all = r.items.filter(keepCrateItem), rows = all.slice(0, 12);
  const body = !r.learnable ? html`<p class="small muted">This crate runs far longer than any finished one, so there is nothing like it to learn timing from. Watch the Per crate table above.</p>`
    : rows.length ? html`${tableView({ columns: crateCols(false), rows, sort: UI.sort.fc, empty: "No prices for this crate's items yet.", fit: true })}${all.length > 12 ? html`<p class="small muted">${all.length - 12} more items.</p>` : nothing}`
    : r.items.length ? html`<p class="small muted">No item of this crate gains that much.</p>` : html`<p class="small muted">No prices captured for this crate yet: scan its items from the Wiki Data page.</p>`;
  return html`<div class="sub-block"><h3>${r.crate}${r.period ? " · period " + r.period : ""} ${statusChip(r.status)}</h3>
    <p class="small">Sale ${dayText(r.start)} to ${dayText(r.end)} (${r.lengthDays} days), grace window until ${dayText(r.graceEnds)}. ${pct(Math.min(1, r.progress), 0)} of the sale has passed${r.progress > 1 ? ", " + Math.max(0, Math.round((r.progress - 1) * r.lengthDays)) + " day(s) into the grace window" : ""}.</p>${body}</div>`;
}
function drawCrates() { return keepPosition(document.body, drawCratesNow); }
function drawCratesNow() {
  const host = $("#crate-card"); if (!host || !INF.forecast) return;
  draw(html`${[{ k: "all", label: "All crates" }, ...INF.forecast.live.map((r, i) => ({ k: i, label: shortCrate(r) }))].map(({ k, label }) => html`<button type="button" role="tab" class=${`seg__btn${k === UI.crate ? " is-active" : ""}`} data-crate=${k} aria-selected=${String(k === UI.crate)}>${label}</button>`)}`, $("#crate-tabs"));
  draw(UI.crate === "all" ? allCrates() : runCard(INF.forecast.live[UI.crate]), host);
}
function forecast() {
  const F = INF.forecast; if (!F) return tile("Crate forecast", emptyState({ kind: "none", what: "forecast" }));
  const t = F.timing.all;
  const lead = t ? html`<div class="stat-chips">
    <span class="stat-chip"><small>cheapest</small>${pct(t.buy.p, 0)} through the sale (about ${pct(t.buy.ratio, 0)} of the opening price)</span>
    ${t.sell ? html`<span class="stat-chip"><small>best to sell</small>${pct(t.sell.p - 1, 0)} of a sale length after it ends</span><span class="stat-chip stat-chip--good"><small>buy low, sell high, after 3% tax</small>${signed(t.edge, 0)}</span>` : nothing}
    <span class="stat-chip"><small>grace window</small>${F.graceDays} days after the sale</span><span class="stat-chip"><small>learned from</small>${F.learnedFrom.length} finished crates</span></div>` : html`<p class="small muted">Not enough finished crates to learn from yet.</p>`;
  return tile("Crate forecast", html`${lead}<div id="chart-phase"></div><p class="small muted">Median price of the crate items against how far through the sale they are (0% = first day, 100% = last sale day), inflation taken out. Each crate counts once per step. Every finished crate of 30 days or less teaches it, the Founder’s included. The cheapest day can be ahead of you or already behind you: each item says which.</p><div class="seg" role="tablist" aria-label="Crate" id="crate-tabs"></div>${gainFields("fc-gain")}${priceRangeView("pr-fc")}<div id="crate-card"></div>`, { id: "sec-forecast" });
}
function drawPhase() {
  const F = INF.forecast; if (!F) return; const curve = F.curves.all || [], x = (p) => BASE + p * 100 * DAYMS;
  renderSeriesChart($("#chart-phase"), [{ key: "mid", name: "Typical item", color: "#4cc38a", points: curve.map((c) => ({ t: x(c.p), y: c.ratio, note: c.runs + " crates" })) }, { key: "lo", name: "Lowest crate", color: "#5aa9ff", cls: "is-dashed", points: curve.map((c) => ({ t: x(c.p), y: c.lo })) }, { key: "hi", name: "Highest crate", color: "#ff7a7a", cls: "is-dashed", points: curve.map((c) => ({ t: x(c.p), y: c.hi })) }], { dense: true, thin: true, unit: "x", digits: 2, xLabel: (tt) => pct((tt - BASE) / DAYMS / 100, 0), empty: "Not enough finished crates yet." });
}

const filtered = () => INF.items.filter((r) => { const f = UI.filter; return bigEnough(r.gain30, r.gain30Pct) && (!UI.price.lo || r.price >= UI.price.lo) && (!UI.price.hi || r.price <= UI.price.hi) && (!f.call || r.call30?.call === f.call) && (!f.group || r.group === f.group) && (!f.play || r.play === f.play) && (!f.q || r.name.toLowerCase().includes(f.q.toLowerCase())) && (!f.minSold || (r.perDay ?? 0) >= f.minSold)
  && (f.minGrow == null || f.minGrow === "" || (r.rate?.day ?? -Infinity) * 100 >= Number(f.minGrow)) && (f.minG30 == null || f.minG30 === "" || (r.gain30Pct ?? -Infinity) * 100 >= Number(f.minG30))
  && (f.minUp == null || f.minUp === "" || (r.analog?.up ?? -1) * 100 >= Number(f.minUp)) && (!f.live || r.sources?.includes("listed")); });
const CALLTONE = { buy: "good", hold: "info", sell: "bad", unknown: "muted" };
const rateTxt = (r) => (r.rate ? `${signed(r.rate.day, 2)}/day · ${signed(r.rate.hour, 3)}/h` : "");
const statesView = (r) => r.states.slice(0, 3).map((s, i) => html`${i ? html`<br>` : nothing}${s.clean ? "clean " : ""}${s.slots}/${r.maxSlots} slots: ${pct(s.share, 0)} of sales, ${meso(s.median)}`);
const ITEM_COLS = [
  { key: "name", label: "Item", cell: (r) => html`<span class="strong">${itemLink({ name: r.name })}</span>${r.extreme ? html` ${chip("extreme", "good")}` : nothing}${sub(`${r.group}${r.from?.length ? " · " + r.from.join(", ") : ""}`)}${r.states?.length ? html`<br><small class="muted" title="Which state sells: sales of the last 60 days by slots left">${statesView(r)}</small>` : nothing}`, value: (r) => r.name },
  { key: "play", label: "Call", title: "Now: the last two weeks. 30 days: what look-alike items did next", cell: (r) => html`${chip(PLAY[r.play].label, PLAY[r.play].tone)} ${r.call30 ? chip(r.call30.call, CALLTONE[r.call30.call] || "muted") : nothing}${sub(r.call30?.why || r.why || "")}`, value: (r) => r.call30?.call || r.play },
  { key: "price", label: "Price", num: true, cell: (r) => meso(r.price), value: (r) => r.price },
  { key: "recent", label: "Real trend a day", num: true, title: "Inflation taken out: 14 days, below it 30 days", cell: (r) => html`${r.recent?.perDay == null ? "—" : toned(r.recent.perDay, signed(r.recent.perDay, 1))}${r.recent?.perDayLong == null ? nothing : sub(`${signed(r.recent.perDayLong, 1)} (30 d)`)}`, value: (r) => r.recent?.perDay },
  { key: "vs", label: "vs 30-day level", num: true, cell: (r) => (r.recent?.vsBase == null ? "—" : toned(r.recent.vsBase, signed(r.recent.vsBase, 0))), value: (r) => r.recent?.vsBase },
  { key: "f30", label: "In 30 days", num: true, title: "Median of look-alike items (inflation added); below it the bad to extreme case (10th to 90th percentile)", cell: (r) => html`${r.f30 == null ? "—" : meso(Math.round(r.f30))}${r.f30lo != null ? sub(`${meso(Math.round(r.f30lo))} – ${meso(Math.round(r.f30hi))}`) : nothing}`, value: (r) => r.f30 },
  { key: "gain30", label: "Gain after tax", num: true, title: "Price in 30 days less 3% tax, less the price now; below it the rate a day and an hour", cell: (r) => (r.gain30 == null ? "—" : html`${toned(r.gain30, meso(Math.round(r.gain30)))}${sub(`${signed(r.gain30Pct, 0)}${r.rate ? " · " + rateTxt(r) : ""}`)}`), value: (r) => r.gain30 },
  { key: "perDay", label: "Sold / worn", num: true, title: "Sold a day; characters wearing it; burn = worn ÷ (worn + listed), turnover = sold ÷ (sold + listed)", cell: (r) => html`${r.perDay == null ? "—" : fmt(r.perDay, 0) + "/d"}${sub(`${r.facts?.worn != null ? fmt(r.facts.worn, 0) + " worn" : ""}${r.facts?.burn ? " · " + pct(r.facts.burn, 0) + " burn" : ""}${r.facts?.turn != null && r.facts?.soldTotal != null ? " · " + pct(r.facts.turn, 0) + " turnover" : ""}`)}`, value: (r) => r.perDay },
  { key: "score", label: "Score", num: true, cell: (r) => html`${r.score == null ? "—" : (r.score * 100).toFixed(2)}${r.analog ? sub(`${r.analog.n} look-alikes`) : nothing}`, value: (r) => r.score },
];
function holdings() {
  const groups = [...new Set(INF.items.map((r) => r.group))].sort(), counts = Object.fromEntries(Object.keys(PLAY).map((k) => [k, INF.items.filter((r) => r.play === k).length]));
  const top = (k, n = 5) => INF.items.filter((r) => r.play === k).sort((a, b) => (b.score ?? -9) - (a.score ?? -9)).slice(0, n);
  const items = (rows, f) => (rows.length ? rows.map((r) => html`<li>${itemIcon({ icon: GAMEICON.get(nk(r.name)), name: r.name }, { size: 20 })} ${r.name} <span class="muted">${f(r)}</span></li>`) : html`<li class="muted">none right now</li>`);
  const li = (rows, f) => html`<ul class="small">${items(rows, f)}</ul>`;
  const rec = (r) => (r.recent?.perDay == null ? "" : signed(r.recent.perDay, 1) + " a day");
  const card = (k, n, f) => html`<div class="play-card" data-play=${k} tabindex="0" role="button" title="Show these in the table below"><h3>${chip(PLAY[k].label, PLAY[k].tone)} ${counts[k]}</h3><p class="small muted">${PLAY[k].how}</p>${li(top(k, n), f)}</div>`;
  /** @type {[string, number, (r: any) => string][]} */
  const CARDS = [["rising", 5, rec], ["value", 5, (r) => signed(r.recent?.vsBase, 0) + " vs 30 days"], ["steady", 4, (r) => (r.perDay != null ? fmt(r.perDay, 0) + "/day sold" : "")], ["mature", 4, (r) => signed(r.nominal, 0) + " since first price, " + rec(r)]];
  // the icons arrive after the first screen: redraw only the four lists
  REFILL_PLAYS = () => { for (const [k, n, f] of CARDS) { const ul = /** @type {HTMLElement | null} */ (document.querySelector(`.play-card[data-play="${k}"] ul`)); if (ul) fresh(items(top(k, n), f), ul); } };
  const cards = html`<div class="plays">
    ${card("rising", 5, rec)}
    ${card("value", 5, (r) => signed(r.recent?.vsBase, 0) + " vs 30 days")}
    ${card("steady", 4, (r) => (r.perDay != null ? fmt(r.perDay, 0) + "/day sold" : ""))}
    ${card("mature", 4, (r) => signed(r.nominal, 0) + " since first price, " + rec(r))}</div>`;
  const f = UI.filter;
  return tile("What to do with each item", html`${cards}<p class="small muted">The call looks at the last two weeks with inflation taken out, how old the item is, and how cheap it is against its own recent level. What an item gained since its first price does not decide it: an item already up 1200% and creeping 0.3% a day is Mature, not a buy. New, cheap or sought-after items that are climbing now come first.</p>
    <div class="filters">
      <label class="field"><span class="field__label">Type</span><select id="f-group"><option value="">All</option>${groups.map((g) => html`<option ?selected=${f.group === g}>${g}</option>`)}</select></label>
      <label class="field"><span class="field__label">Call</span><select id="f-play"><option value="">All</option>${Object.entries(PLAY).map(([k, v]) => html`<option value=${k} ?selected=${f.play === k}>${v.label}</option>`)}</select></label>
      <label class="field"><span class="field__label">Name</span><input id="f-q" type="search" .value=${f.q || ""} placeholder="search"></label>
      <label class="field"><span class="field__label">30-day call</span><select id="f-call"><option value="">All</option>${["buy", "hold", "sell"].map((k) => html`<option ?selected=${f.call === k}>${k}</option>`)}</select></label>
      <label class="field"><span class="field__label">Sold a day at least</span><input id="f-sold" type="number" min="0" step="1" .value=${String(f.minSold || 0)}></label></div>
      <div class="filters"><label class="field"><span class="field__label">Growth a day at least (%)</span><input id="f-grow" type="number" step="0.1" .value=${String(f.minGrow ?? "")} placeholder="any"></label>
      <label class="field"><span class="field__label">30-day gain at least (%)</span><input id="f-g30" type="number" step="1" .value=${String(f.minG30 ?? "")} placeholder="any"></label>
      <label class="field"><span class="field__label">Look-alikes that rose at least (%)</span><input id="f-up" type="number" min="0" max="100" step="5" .value=${String(f.minUp ?? "")} placeholder="any"></label>
      <label class="field field--check"><input id="f-live" type="checkbox" .checked=${!!f.live}> Only items with a current price</label></div>
    ${priceRangeView("pr-items")}
    ${gainFields("it-gain")}<div id="item-table"></div>`, { id: "sec-items" });
}
function drawItems() { return keepPosition(document.body, drawItemsNow); }
// how far the forecasts can be trusted: the hub's own walk-forward test against "price stays flat" (GET /api/forecast-check)
let CHECK = null;
function checkNote() {
  const h = CHECK?.backtest?.horizons;
  if (!h) return html`<p class="small muted">Buy, hold and sell calls and forecast prices have not been tested against past prices yet: treat them as guesses.</p>`;
  const part = (d) => { const m = h[d]?.models; if (!m) return null; const beat = Object.entries(m).filter(([, x]) => x.pass).map(([k]) => k);
    return `${d} day${d === "1" ? "" : "s"} ahead: half of past prices moved less than ${(m.naive.mdae * 100).toFixed(0)}% (one in ten fell more than ${((1 - Math.exp(m.naive.lo)) * 100).toFixed(0)}%, one in ten rose more than ${((Math.exp(m.naive.hi) - 1) * 100).toFixed(0)}%); ${beat.length ? beat.join(", ") + " did better than assuming no change" : "no forecast did better than assuming no change"}`; };
  return html`<p class="small muted">${[part("1"), part("7")].filter(Boolean).join(". ")}. 30 days cannot be tested yet, so buy, hold and sell calls are unproven.</p>`;
}
function drawItemsNow() {
  const rows = filtered();
  draw(html`<p class="small muted">${fmt(rows.length)} of ${fmt(INF.items.length)} items (${fmt(INF.items.filter((r) => r.sources?.includes("listed")).length)} with current cozy.markets or meso.watch prices)</p><p>${sourceCredit(MESOWATCH_CREDIT, " prices are part of these figures")}</p>${checkNote()}${tableView({ columns: ITEM_COLS, rows, sort: UI.sort.items, empty: "No item matches.", fit: true, rowKey: (r) => r.name })}`, $("#item-table"));
}
function bindPrice() {
  bindPriceRange($("#pr-items"), UI.price, null, (v) => { UI.price = v; store("compass.price", UI.price); drawItems(); });
  bindPriceRange($("#pr-fc"), UI.fcPrice, null, (v) => { UI.fcPrice = v; store("compass.fcPrice", UI.fcPrice); drawCrates(); });
  for (const [id, k] of [["f-grow", "minGrow"], ["f-g30", "minG30"], ["f-up", "minUp"]]) $("#" + id)?.addEventListener("change", (e) => { UI.filter[k] = /** @type {any} */ (e.target).value === "" ? "" : Number(/** @type {any} */ (e.target).value); store("compass.filter", UI.filter); drawItems(); });
  $("#f-live")?.addEventListener("change", (e) => { UI.filter.live = /** @type {any} */ (e.target).checked; store("compass.filter", UI.filter); drawItems(); });
}

const TYPE_COLS = [{ key: "type", label: "Type" }, { key: "items", label: "Items", num: true }, { key: "sold", label: "Sold ever", num: true, cell: (r) => fmt(r.sold, 0) }, { key: "sell_through", label: "Sell-through", num: true, cell: (r) => (r.sell_through == null ? "—" : r.sell_through + "%") }, { key: "volume", label: "Volume", num: true, cell: (r) => meso(r.volume) }, { key: "volume_share", label: "Share", num: true, cell: (r) => r.volume_share + "%" }];
function page() {
  const p = $("#page"), typeSort = { key: "", dir: 1 };
  const types = () => (TYPES?.length ? tile("Market by item type", html`<p class="small muted">Every listing and sale cozy.markets has seen. Volume = sold × usual price.</p><div id="type-table">${tableView({ columns: TYPE_COLS, rows: TYPES, sort: typeSort })}</div>`, { id: "sec-types" }) : nothing);
  const frame = () => html`${inflation()}${types()}${forecast()}${huntTile()}${holdings()}${tile("Data coverage and scanning", html`<p>What the hub holds for every item (icons, current prices, listings, price history, when it was last checked) and the tools to scan more live in the Wiki: <a href="/wiki/data.html">open the Data page</a>.</p>`, { id: "sec-data" })}`;
  // the frame is drawn once (its blocks can be dragged and resized afterwards); only the live parts inside redraw
  draw(frame(), p);
  drawInflation(); drawPhase(); drawCrates(); drawItems(); startHunt();
  p.addEventListener("click", (e) => {
    const c = /** @type {any} */ (e.target).closest("[data-crate]");
    if (c) { UI.crate = c.dataset.crate === "all" ? "all" : Number(c.dataset.crate); drawCrates(); return; }
    const m = /** @type {any} */ (e.target).closest("[data-mode]");
    if (m) { const k = m.dataset.mode; UI.kinds = UI.kinds.includes(k) ? UI.kinds.filter((x) => x !== k) : [...UI.kinds, k]; store("compass.kinds", UI.kinds); drawInflation(); return; }
    const pl = /** @type {any} */ (e.target).closest("[data-play]");
    if (pl) { UI.filter.play = pl.dataset.play; store("compass.filter", UI.filter); $("#f-play").value = UI.filter.play; drawItems(); $("#sec-items").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    const t = /** @type {any} */ (e.target).closest("[data-series], [data-series-all], [data-series-none]");
    if (t && !t.closest("#infl-chart")) { if (t.dataset.seriesAll) UI.series = seriesList().map((x) => x.key); else if (t.dataset.seriesNone) UI.series = []; else { const k = t.dataset.series; UI.series = UI.series.includes(k) ? UI.series.filter((x) => x !== k) : [...UI.series, k]; } store("compass.series", UI.series); drawChart(); }
  });
  p.addEventListener("keydown", (e) => { const pl = /** @type {any} */ (e.target).closest?.("[data-play]"); if (pl && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pl.click(); } });
  bindSort($("#crate-card"), UI.sort.fc, drawCrates);
  mountItemSearch($("#item-find"), { label: "Open an item page", onPick: (h) => { location.href = itemHref(h); } });   // T8: the compact search index (/api/items/search)
  $("#f-iq").oninput = (e) => { UI.iq = /** @type {any} */ (e.target).value; drawInflation(); };
  p.addEventListener("change", (e) => { const g = /** @type {any} */ (e.target).closest("[data-mingain]"); if (!g) return; UI.minGain[g.dataset.mingain] = Math.max(0, Number(g.value) || 0); store("compass.minGain", UI.minGain); p.querySelectorAll(`[data-mingain="${g.dataset.mingain}"]`).forEach((x) => { if (x !== g) x.value = g.value; }); drawItems(); drawCrates(); });
  bindSort($("#infl-table"), UI.sort.infl, drawInflation);
  bindSort($("#item-table"), UI.sort.items, drawItems);
  if ($("#type-table")) bindSort($("#type-table"), typeSort, () => draw(tableView({ columns: TYPE_COLS, rows: TYPES, sort: typeSort }), $("#type-table")));
  const set = (k, v) => { UI.filter[k] = v; store("compass.filter", UI.filter); drawItems(); };
  $("#f-group").onchange = (e) => set("group", /** @type {any} */ (e.target).value); $("#f-play").onchange = (e) => set("play", /** @type {any} */ (e.target).value);
  $("#f-call").onchange = (e) => set("call", /** @type {any} */ (e.target).value); bindPrice();
  $("#f-q").oninput = (e) => set("q", /** @type {any} */ (e.target).value); $("#f-sold").onchange = (e) => set("minSold", Number(/** @type {any} */ (e.target).value) || 0);
}

async function main() {
  /** @type {any} */ (window).__appLoading = true;
  await initShell({ appId: "market-compass", defaultNav: "left", defaultShape: "soft", arrange: ["#page"], footer: { about: "Inflation, crate timing and what to do with each item. Your data stays on your computer.", sources: [{ name: "meowdb.com", url: "https://meowdb.com/msclassic/", used: "Price history" }, { name: "cozy.markets", url: "https://cozy.markets/", used: "Prices and sales" }, { ...MESOWATCH_CREDIT, used: "Prices" }, { ...GAME_SOURCE, used: "Cash item icons. " + GAME_SOURCE.used }] } });
  loading.step("Reading the market", 0.4);
  // first paint needs the inflation table and the market-by-type tile; cash insights and game icons arrive after it
  const load = startLoad({ label: "Starting Market" });
  let got = 0; const need = 2;
  const seen = (what) => { got++; load.step("Read " + what + " (" + got + " of " + need + " requests)", got, need); };
  load.step("Asking the hub for inflation and market types", 0, need);
  const pInf = hub("/api/inflation", { ttl: 0 }).then((v) => { seen("inflation"); return v; });
  const pTypes = hub("/api/market-by-type", { ttl: 0 }).then((v) => { seen("market by type"); return v; }).catch(() => null);
  const pIns = hub("/api/cash-insights", { ttl: 0 }).catch(() => null);
  // game icons and names are static data: stale-while-revalidate cache with a version (a prices read is never cached)
  const pIcons = cached("market:game-items-cash", () => hubGameItems({ cash: 1, full: 0 }), { version: "game-1", ttl: 24 * 3600e3 }).catch(() => null);
  const pNames = cached("market:item-icons-3", () => hub("/api/item-icons", { ttl: 600000 }).then((r) => r.icons), { version: "game-1", ttl: 24 * 3600e3 }).catch(() => null);
  try { INF = await pInf; } catch (e) { load.fail(e); status("The hub is off: " + e.message); showError("The hub is off", e); loading.done(); return; }
  { const t = await pTypes; if (t) TYPES = t.types; }
  if (!INF || INF.error) { load.done(); status(INF?.error || "No data yet."); showError(INF?.error || "No data yet."); loading.done(); return; }
  status(`Prices up to ${INF.lastDay}; ${INF.items.length} items.`);
  page();
  // settings: the page already painted from localStorage; when another browser saved newer ones to the hub they are in localStorage now, so open again once
  mirror.reconcile().then((r) => { if (r.source === "hub") location.reload(); }).catch(() => {});
  addEventListener("pagehide", () => { mirror.flush(); });
  addMathPanel({ render: () => mathPanelView("compass") });
  hub("/api/forecast-check", { ttl: 0 }).then((c) => { CHECK = c; drawItems(); }).catch(() => {});
  setTimeout(() => loading.done(), 80);
  load.done();
  // not needed for the first screen: fill in worn counts and icons when they arrive, then redraw only the tables that use them
  status("Loading worn counts and icons…");
  const bg = Object.assign(document.createElement("div"), { className: "ui-lazy-status" }); $("#status")?.closest(".infobar")?.after(bg);
  loadInto(bg, { label: "Loading worn counts and icons", load: async ({ progress }) => {
    let n = 0; const step = (what) => (v) => { progress(++n / 3, "Read " + what + " (" + n + " of 3)"); return v; };
    progress(0.02, "Asking the hub for worn counts and icons");
    return Promise.all([pIns.then(step("worn counts")), pIcons.then(step("icons")), pNames.then(step("item names"))]);
  }, render: ([ci, gi, ni], el) => {
    draw(nothing, el); el.hidden = true;
    if (ci?.items) INS = new Map(ci.items.map((x) => [nk(x.name), x]));
    if (gi) GAMEICON = new Map(gi.filter((g) => g.name && g.icon).map((g) => [nk(g.name), hubUrl(g.icon)]));
    for (const [name, url] of Object.entries(ni || {})) if (!GAMEICON.has(nk(name))) GAMEICON.set(nk(name), hubUrl(url));
    drawInflation(); drawCrates(); drawItems(); REFILL_PLAYS();
    status(`Prices up to ${INF.lastDay}; ${INF.items.length} items.`);
  } });
}
main().catch((e) => { loading.done(); console.error(e); status("Error: " + e.message); });
