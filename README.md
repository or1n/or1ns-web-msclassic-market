# Market

**Reads the MapleStory Classic player market: inflation, timing and history**

![Node 26](https://img.shields.io/badge/Node_26-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white) ![lit-html](https://img.shields.io/badge/lit--html-324FFF?style=flat-square&logo=lit&logoColor=white) ![no build step](https://img.shields.io/badge/no_build_step-555555?style=flat-square) [![Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-blue?style=flat-square)](LICENSE)

[What it does](#what-it-does) · [Features](#features) · [How it is built](#how-it-is-built) · [Run](#run) · [Security](#security) · [Credits](#credits-and-licence)

<img src="docs/screenshots/market.png" width="900" alt="Market">

## What it does

- Shows inflation per day and week, per kind of item.
- Forecasts crate prices from every finished crate.
- Calls every item: rising, value, steady, mature, falling or thin.

Screenshots use public market data only; dark theme.

<details>
<summary><b>More screenshots (2)</b></summary>
<br>

Wide screens: the same page at 2560 and 3840 wide.

<img src="docs/screenshots/market-2560.png" width="900" alt="Market">

<img src="docs/screenshots/market-3840.png" width="900" alt="Market">

</details>

## Features

| Feature | What you get |
| --- | --- |
| **Inflation** | Base inflation a day, week and month, with the total market, crate items and confidence beside it. |
| **Market by item type** | Inflation and volume per item type, switchable between baskets, item types and crates. |
| **Crate forecast** | Price against how far through its sale a crate is, with the cheapest and best day per item. |
| **What to do with each item** | Every item gets a call decided on the last two weeks with inflation taken out. |
| **Stat hunt** | Search the scanned listings by their stats: several conditions, cheapest per point ranked over every match, saved filters kept on the hub. |
| **Data coverage and scanning** | A link to the hub's Data page, which shows what the hub holds, how fresh it is and what to scan next. |

<details>
<summary><b>Feature screenshots (5)</b></summary>
<br>

**Inflation**

<img src="docs/screenshots/f1-inflation.png" width="900" alt="Inflation">

**Market by item type**

<img src="docs/screenshots/f2-by-type.png" width="900" alt="Market by item type">

**Crate forecast**

<img src="docs/screenshots/f3-crate-forecast.png" width="900" alt="Crate forecast">

**What to do with each item**

<img src="docs/screenshots/f4-what-to-do.png" width="900" alt="What to do with each item">

**Data coverage and scanning**

<img src="docs/screenshots/f5-data-coverage.png" width="900" alt="Data coverage and scanning">

</details>

## How it is built

<img src="docs/diagrams/how-it-works.svg" width="900" alt="How Market works">

| Layer | How |
| --- | --- |
| **Front end** | Plain ES modules drawn with lit-html; Trusted Types and a strict Content-Security-Policy; styling from the shared library only; pixel theme |
| **Back end** | MSClassic hub on port 8770 (`node:http`), which owns the data and all maths; the page asks, then sorts and draws |
| **Data** | SQLite through `node:sqlite` on the hub (WAL mode, bound parameters, declared fields only, paged and capped) |
| **Speed** | Fingerprinted files cached for a year, ETag revalidation (304), gzip and brotli; heavy answers are memoised on the hub |
| **Safety** | Shared server guard: security headers, cross-site write check, rate limit with timed blocks; read-only page: it changes nothing on the hub |
| **Quality** | `node:test` files next to the code; type check, lint, raw-HTML and secret scan before every release |

<details>
<summary><b>Coding notes</b></summary>
<br>

- One merged price series per item: the same day is never counted twice.
- Inflation is built by the hub in workers and served as memoised, ETag-checked answers.
- The equations are shown on the page with their live values.

</details>

## Run

Needs **Node 26** and the [web apps checkout](https://github.com/or1n/or1ns-web-apps) with its submodules.

Start the hub, then open `http://127.0.0.1:8770/compass/`:

```powershell
node msclassic/apps/hub/server.mjs
```

## Security

Read-only and local: public market data, no accounts and no secrets.

Report a problem privately through this repository's GitHub security advisories.

## Related

**MSClassic suite:** [Hub](https://github.com/or1n/or1ns-web-msclassic-hub) · [Sin Builder](https://github.com/or1n/or1ns-web-msclassic-sin-builder) · [Scroll Lab](https://github.com/or1n/or1ns-web-msclassic-scroll-lab) · [NX Portfolio](https://github.com/or1n/or1ns-web-msclassic-nx-portfolio) · [Maple Watch](https://github.com/or1n/or1ns-web-msclassic-maple-watch) · [MWatch](https://github.com/or1n/or1ns-web-msclassic-mwatch) · [Chrome extension](https://github.com/or1n/or1ns-web-msclassic-market-chromium-extension) · [Tray](https://github.com/or1n/or1ns-web-msclassic-tray)

[All repositories](https://github.com/or1n/or1ns-web-apps) · [Shared UI library](https://github.com/or1n/or1ns-web-shared)

## Credits and licence

MapleStory and its art, sprites, icons and game data are by **Nexon** (originally Wizet). Used non-commercially, as a fan project not affiliated with or endorsed by Nexon.

Community data comes from [cozy.markets](https://cozy.markets/), [meso.watch](https://meso.watch/), [meowdb](https://meowdb.com/msclassic), [ClassicRank](https://classicrank.com/), [nexon.com](https://www.nexon.com/maplestory/) and belongs to its makers. Thank you.

Code and design by or1n, under the [Apache License 2.0](LICENSE) ([NOTICE](NOTICE)). Third-party material is listed in [CREDITS.md](CREDITS.md) and keeps its own terms.

<!-- shared:begin -->
> [!NOTE]
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself.
<!-- shared:end -->
