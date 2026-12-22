// Stat hunt tile (ROADMAP D1): the shared multi-stat filter (shared/js/stat-filter-view.mjs) over the hub's scanned listings (GET /api/hunt-stats, the one hunt engine).
// The hub runs the rules; this file only draws the filter, asks, and shows the rows. Saved filters live on the hub (shared/js/saved-filters-hub.mjs) and in localStorage as a fallback.
import { html, draw } from "/shared/js/view.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { tableView } from "/shared/js/table-view.mjs";
import { emptyState, errorBanner } from "/shared/js/data-states.mjs";
import { drawProgress } from "/shared/js/lazy-section.mjs";
import { hub } from "/shared/js/hub.mjs";
import { meso, fmt, bindSort } from "/shared/js/bento.mjs";
import { statFilterView, loadStatFilter, storeStatFilter } from "/shared/js/stat-filter-view.mjs";
import { toHubRules, normalizeFilter, STATS } from "/shared/js/stat-filter.mjs";
import { loadHubFilters, saveHubFilters, mergeSaved } from "/shared/js/saved-filters-hub.mjs";

const KEY = "compass.hunt";
const LABEL = Object.fromEntries(STATS);
const state = { ...loadStatFilter(KEY), rows: /** @type {any[] | null} */ (null), busy: false, t0: 0, frac: 0, note: "", sort: { key: "price", dir: 1 } };

export function huntTile() {
  return tileView("Stat hunt", html`<p class="small muted">Find scanned listings by their stats: several conditions, all or any of them, the cheapest per point first. Scan a category first to have listings to search.</p><div id="hunt-filter"></div><div id="hunt-out" aria-live="polite"></div>`, { id: "sec-hunt" });
}

function columns() {
  const stats = [...new Set(state.filter.rules.map((r) => r.stat))];
  return [
    { key: "name", label: "Item" },
    { key: "price", label: "Price", num: true, cell: (r) => meso(r.price) },
    { key: "slots", label: "Slots", num: true, cell: (r) => (r.slots == null ? "—" : r.slots) },
    ...stats.map((s) => ({ key: "s_" + s, label: LABEL[s] || s, num: true, cell: (r) => (r["s_" + s] == null ? "—" : fmt(r["s_" + s], 0)) })),
    ...(state.perPoint ? [{ key: "pp", label: "Per " + (LABEL[state.perPoint] || state.perPoint) + " point", num: true, cell: (r) => (r.pp == null ? "—" : meso(r.pp)) }] : []),
    { key: "usual", label: "Usual", num: true, cell: (r) => (r.usual ? meso(r.usual) : "—") },
  ];
}
const flat = (r) => {
  const o = { name: r.name, price: r.price, slots: r.slots, usual: r.usual, id: r.id };
  for (const [k, v] of Object.entries(r.stats || {})) o["s_" + k] = /** @type {any} */ (v).value;
  const pv = state.perPoint ? o["s_" + state.perPoint] : null;
  o.pp = pv > 0 && r.price > 0 ? Math.round(r.price / pv) : null;
  return o;
};

function drawOut() {
  const out = document.getElementById("hunt-out"); if (!out) return;
  if (!state.filter.rules.length) { draw(emptyState({ kind: "none", what: "conditions", hint: "Add a condition above to search the scanned listings." }), out); return; }
  if (state.busy) { drawProgress(out, { status: "loading", fraction: state.frac, label: "Asking the hub for matching listings", startedAt: state.t0, data: undefined, error: "" }, Date.now(), run); return; }
  if (state.rows == null) { draw(errorBanner({ message: state.note || "The hub could not answer.", onRetry: run }), out); return; }
  const rows = state.rows.map(flat).sort((a, b) => { const x = a[state.sort.key], y = b[state.sort.key]; if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (typeof x === "string" ? x.localeCompare(y) : x - y) * state.sort.dir; });
  draw(html`<p class="small muted">${fmt(rows.length)} listings shown${state.note ? " · " + state.note : ""}</p>${tableView({ columns: columns(), rows, sort: state.sort, empty: "No scanned listing matches.", fit: true, rowKey: (r) => String(r.id) })}`, out);
}

let seq = 0;
async function run() {
  const my = ++seq;
  if (!state.filter.rules.length) { state.rows = []; drawOut(); return; }
  state.busy = true; state.t0 = Date.now(); state.frac = 0.1; drawOut();
  const tick = setInterval(() => { if (my === seq && state.busy) drawOut(); }, 250);   // time left keeps moving while the hub works
  try {
    const q = toHubRules(state.filter);
    const r = await hub(`/api/hunt-stats?stats=${encodeURIComponent(q.stats)}&match=${q.match}&sort=${state.perPoint ? "price" : "stat"}&limit=100`, { ttl: 0 });
    if (my !== seq) { clearInterval(tick); return; }
    state.frac = 0.9;
    state.rows = r.rows || []; state.note = `${fmt(r.matches)} match in ${fmt(r.items_with_matches)} items (${fmt(r.items_scanned)} items scanned)`;
  } catch (e) { if (my !== seq) { clearInterval(tick); return; } state.rows = null; state.note = "The hub is off: " + /** @type {any} */ (e).message; }
  clearInterval(tick); state.busy = false; drawOut();
}

function drawFilter() {
  const host = document.getElementById("hunt-filter"); if (!host) return;
  draw(statFilterView({
    filter: state.filter, perPoint: state.perPoint, saved: state.saved,
    onFilter: (f) => { state.filter = normalizeFilter(f); storeStatFilter(KEY, state); drawFilter(); run(); },
    onPerPoint: (s) => { state.perPoint = s; storeStatFilter(KEY, state); drawFilter(); run(); },
    onSaved: (list) => { state.saved = list; storeStatFilter(KEY, state); drawFilter(); saveHubFilters(list).then((r) => { if (r.fromHub) { state.saved = r.saved; storeStatFilter(KEY, state); drawFilter(); } }); },
  }), host);
}

/** Bind the tile after the page frame is drawn: show the filter, bring in the hub's saved filters, and run once if a filter was kept. */
export function startHunt() {
  drawFilter(); drawOut();
  { const out = document.getElementById("hunt-out"); if (out) bindSort(out, state.sort, drawOut); }
  loadHubFilters().then((r) => { if (r.fromHub) { state.saved = mergeSaved(r.saved, state.saved); storeStatFilter(KEY, state); drawFilter(); if (state.saved.length > r.saved.length) saveHubFilters(state.saved); } });
  if (state.filter.rules.length) run();
}
