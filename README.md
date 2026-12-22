# MSClassic Market (or1ns-web-msclassic-market)

**Reads the MapleStory Classic player market: inflation, timing and history**

<!-- shared:begin -->
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself. This is stated openly.
<!-- shared:end -->

<!-- showcase:begin -->

[![Open repo](https://img.shields.io/badge/Open%20repo-or1ns--web--msclassic--market-2ea043?style=for-the-badge&logo=github)](https://github.com/or1n/or1ns-web-msclassic-market)

**MSClassic:** [Hub (Wiki)](https://github.com/or1n/or1ns-web-msclassic-hub) · [Sin Builder](https://github.com/or1n/or1ns-web-msclassic-sin-builder) · [Scroll Lab](https://github.com/or1n/or1ns-web-msclassic-scroll-lab) · [Market](https://github.com/or1n/or1ns-web-msclassic-market) · [NX Portfolio](https://github.com/or1n/or1ns-web-msclassic-nx-portfolio) · [Chrome extension](https://github.com/or1n/or1ns-web-msclassic-market-chromium-extension) · [Tray](https://github.com/or1n/or1ns-web-msclassic-tray)  
**Personal:** [Planner](https://github.com/or1n/or1ns-web-personal-planner) · [Resume Builder](https://github.com/or1n/or1ns-web-personal-resume) · [Invoices](https://github.com/or1n/or1ns-web-personal-invoices) · [Expense Splitter](https://github.com/or1n/or1ns-web-personal-splitter) · [App Inventory](https://github.com/or1n/or1ns-web-personal-app-inventory) · [Tray](https://github.com/or1n/or1ns-web-personal-tray)  
**Monoframe:** [Monoframe site](https://github.com/or1n/or1ns-web-monoframe)  
**Shared base:** [Shared UI/UX library](https://github.com/or1n/or1ns-web-shared)

**Theme.** The pixel-art MapleStory style, used only by the MapleStory Classic web apps, MWatch and the Chrome extension. It has a pixel loading bar with percent and time left.

### How Market works

- **Start-up and loading.** Every wait shows what is read, the percent and the time left. Static game data (names, icons, lists) is kept in the shared cache with a version and refreshed in the background; prices, listings and your own data are never cached. A failed start shows an error banner with Retry. The worn counts and icons arrive after the first paint with their own progress line; the stat hunt shows progress with time left.

![How Market works](docs/diagrams/how-it-works.svg)

![MSClassic Market](docs/screenshots/00-app.png)

**Stack.** Front end: plain ES modules drawn with lit-html (Trusted Types and a strict CSP). Back end: the MSClassic hub (Node 26, `node:http`, `node:sqlite`) on port 8770, which owns the data and the maths; the page only sorts, filters and draws.

**Coding methods.** Inflation and calibration are built by the hub in workers and served as memoised, ETag-checked answers; the page only draws them. Item names link to the hub item page.

<!-- showcase:end -->

<!-- credits:begin -->

## Thanks and credits

MapleStory and all its art, sprites, icons and game data are by Nexon (originally Wizet). The game art and data used here were extracted from the MapleStory Classic client at `C:/Nexon/Library/maplestorycw` (client version 779, extracted 13 Dec 2026), with our own extractor, `msclassic/apps/hub/tools/wz` (a PKG1 `.wz` reader and an encrypted `.ms` pack reader; `ms-file.mjs` is ported from [WzComparerR2](https://github.com/Kagamia/WzComparerR2), MIT), by or1n. Used non-commercially; all rights belong to Nexon.

Open source, and no credit is taken for any dataset. What the game client does not hold comes from players' sites, which belong to their makers. The prices, listings and sold lists shown here come from [cozy.markets](https://cozy.markets/), [meso.watch](https://meso.watch/) and [meowdb](https://meowdb.com/msclassic), and the worn counts from [ClassicRank](https://classicrank.com/), through the hub. Thank you.
<!-- credits:end -->

Where the MSClassic market is heading: inflation per day and week, crate price forecasts, and a call for every item (rising, value, steady, mature, falling or thin). Public market data only.

## Screenshots

Dark theme, menu on the left, 1440 x 900. Personal data is covered with black boxes.

Market: inflation lines per kind of item, with the item search below.

<img src="docs/screenshots/market.png" width="900" alt="Market">

Wide screens: the same page at 2560 and 3840 wide.

<img src="docs/screenshots/market-2560.png" width="900" alt="Market at 2560 wide">

<img src="docs/screenshots/market-3840.png" width="900" alt="Market at 3840 wide">

## Features

### Inflation
Base inflation a day, week and month, with the total market, crate items and confidence beside it.

<img src="docs/screenshots/f1-inflation.png" width="900" alt="Inflation">

### Market by item type
Inflation and volume per item type, switchable between baskets, item types and crates.

<img src="docs/screenshots/f2-by-type.png" width="900" alt="Market by item type">

### Crate forecast
Price against how far through its sale a crate is, with the cheapest and best day per item.

<img src="docs/screenshots/f3-crate-forecast.png" width="900" alt="Crate forecast">

### What to do with each item
Every item gets a call decided on the last two weeks with inflation taken out.

<img src="docs/screenshots/f4-what-to-do.png" width="900" alt="What to do with each item">

### Data coverage and scanning
What the hub holds and how fresh it is, so you can see what to scan next.

<img src="docs/screenshots/f5-data-coverage.png" width="900" alt="Data coverage">

## Architecture and data flow

- **Stack**: vanilla JavaScript drawn with lit-html, the shared design system, and the MSClassic hub (Node 26, built-ins only, `node:sqlite`) for data and maths.
- **Data flow**: the extension and the game extract feed the hub; the app only asks and draws.

```mermaid
flowchart LR
  X[Chrome extension] -->|captures| H[(Hub: node:sqlite)]
  G[Game extract] --> H
  H -->|memoised JSON, ETag| A[Market]
  A -->|lit-html + shared design| U[You]
```

- **Security**: answers only on this PC and to its own pages; the shared guard adds rate limits and blocking, a strict Content-Security-Policy with Trusted Types (pages draw only through lit-html), and no secrets in code. Personal data stays in the user's data folder and is never committed.
- **Caching and speed**: app files are fingerprinted (`?v=`) and cached for a year, pages revalidate with ETag and answer 304; responses are gzip/brotli compressed; the hub memoises heavy endpoints.
- **Testing**: unit tests sit next to the code; `node scripts/check.mjs` runs tests, types, lint, raw-HTML, secret and docs checks.

## How it works with the rest

- **Hub** (`msclassic/apps/hub`, port 8770): owns the database, the API and all game maths. Market only asks for field groups, paged and capped, and draws the answers.
- **Chrome extension** (`msclassic-market`): reads market pages in the user's own browser and posts what it saw to the hub; the apps then show the fresh data.
- **Shared** (`shared/`): one design system (tokens, tables, charts, steppers, loader, menu), the lit-html view helper and the server guard, imported by path so every app changes together.

Served by the hub at `http://127.0.0.1:8770/compass/`. One page, top to bottom:

1. **Inflation**: base inflation per day (items outside crates, steady supply) as the headline, with the total market, crate items and crates after their sale next to it; switch the table between Baskets, By item type and Per crate.
2. **Crate forecast**: price against how far through a sale a crate is, learned from every finished crate (the Founder's included), the 7-day grace window, and per item the cheapest day (ahead of you or already behind you) and the best day to sell.
3. **What to do with each item**: Rising, Value, Steady, Mature, Falling or Thin, decided on the last two weeks with inflation taken out, the item's age and how cheap it is against its own 30-day level. What an item gained since its first price is shown but does not decide the call.
4. **Math and logic** at the bottom: the equations with live values, from `hub/formulas/math/compass.mjs`.

Data: one merged price series per item (`hub/lib/market-inflation.mjs`: cozy.markets and meso.watch for the latest days, then sales, meowdb for the long history; the same day is never counted twice). Maths: `hub/formulas/inflation.mjs` (tests next to it). What the hub holds and the scan tools are on the Wiki's Data page (`/hub/data.html`).

## Run
Part of the MSClassic hub: start it with `apps/hub/Start MSClassic Hub.cmd` (or the MSClassic tray), then open http://127.0.0.1:8770/compass/. There is no server of its own.

## How it is built
No server and no maths of its own: one lit-html page (`js/main.mjs`) that reads finished answers from the hub (`/api/cash-insights`, `/api/inflation`), which memoises them with an ETag. Read-only, so it needs no write guard path. The loader overlay and early layout script come from the shared repo.

## Files
- `index.html`, `js/main.mjs` (the page, drawn with lit-html through `/shared/js/view.mjs`), `css/`.
- Answers come from the hub (`/api/cash-insights`, `/api/inflation`, …). The maths stays on the hub side in `hub/formulas/`.

## Tests
`node scripts/check.mjs` from `web-apps` (the inflation and forecast maths are tested next to `hub/formulas/inflation.mjs`).

## Security
Read-only page: it changes nothing on the hub. See `SECURITY.md` in the umbrella repo.

## Staying in place

Edits (add, change, remove, reload) are wrapped in `keepPosition` from `shared/js/keep-position.mjs`, so the row or box you worked on stays at the same spot in the window: no scroll jump, focus and caret kept. See `shared/UI-DATABASE.md`.

## Rules for changes
Sections, front end, back end, database and safety follow [`shared/UI-RULES.md`](../../../shared/UI-RULES.md); this app's own rules are in its `AGENTS.md`.
