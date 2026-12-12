# Market

<!-- shared:begin -->
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself. This is stated openly.
<!-- shared:end -->

<!-- credits:begin -->
## Thanks and credits

Open source, and no credit is taken for any dataset. The apps only gather what players can already see, to help players and to learn. Data and art belong to their makers: [cozy.markets](https://cozy.markets/), meso.watch, [meowdb](https://meowdb.com/msclassic), msclassicfashion.com, [maplestory.io](https://maplestory.io/), kerning.gg, henesys.gg, [OSMLib](https://osmlib.com/), and MapleStory by Nexon. Thank you.
<!-- credits:end -->

Served by the hub at `http://127.0.0.1:8770/compass/`. One page, top to bottom:

1. **Inflation**: base inflation per day (items outside crates, steady supply) as the headline, with the total market, crate items and crates after their sale next to it; switch the table between Baskets, By item type and Per crate.
2. **Crate forecast**: price against how far through a sale a crate is, learned from every finished crate (the Founder's included), the 7-day grace window, and per item the cheapest day (ahead of you or already behind you) and the best day to sell.
3. **What to do with each item**: Rising, Value, Steady, Mature, Falling or Thin, decided on the last two weeks with inflation taken out, the item's age and how cheap it is against its own 30-day level. What an item gained since its first price is shown but does not decide the call.
4. **Math and logic** at the bottom: the equations with live values, from `hub/formulas/math/compass.mjs`.

Data: one merged price series per item (`hub/lib/market-inflation.mjs`: cozy.markets and meso.watch for the latest days, then sales, meowdb for the long history; the same day is never counted twice). Maths: `hub/formulas/inflation.mjs` (tests next to it). What the hub holds and the scan tools are on the Wiki's Data page (`/hub/data.html`).

## Run
Part of the MSClassic hub: start it with `apps/hub/Start MSClassic Hub.cmd` (or the MSClassic tray), then open http://127.0.0.1:8770/compass/. There is no server of its own.

## Files
- `index.html`, `js/main.mjs` (the page, drawn with lit-html through `/shared/js/view.mjs`), `css/`.
- Answers come from the hub (`/api/cash-insights`, `/api/inflation`, …). The maths stays on the hub side in `hub/formulas/`.

## Tests
`node scripts/test-all.mjs` from `web-apps` (the inflation and forecast maths are tested next to `hub/formulas/inflation.mjs`).

## Security
Read-only page: it changes nothing on the hub. See `SECURITY.md` in the umbrella repo.
