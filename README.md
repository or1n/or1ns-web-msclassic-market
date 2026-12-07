# Market Compass

> **How this is made:** I am a software developer (or1n). I build and learn in the open, and I use Claude (Anthropic) as a coding assistant: for drafting, reviewing and explaining code. I write, test and decide on every change myself. This is stated openly, not hidden.

Served by the hub at `http://127.0.0.1:8770/compass/`. One page, top to bottom:

1. **Inflation**: base inflation per day (items outside crates, steady supply) as the headline, with the total market, crate items and crates after their sale next to it; switch the table between Baskets, By item type and Per crate.
2. **Crate forecast**: price against how far through a sale a crate is, learned from every finished crate (the Founder's included), the 7-day grace window, and per item the cheapest day (ahead of you or already behind you) and the best day to sell.
3. **What to do with each item**: Rising, Value, Steady, Mature, Falling or Thin, decided on the last two weeks with inflation taken out, the item's age and how cheap it is against its own 30-day level. What an item gained since its first price is shown but does not decide the call.
4. **Math and logic** at the bottom: the equations with live values, from `hub/formulas/math/compass.mjs`.

Data: one merged price series per item (`hub/lib/market-inflation.mjs`: cozy.markets and meso.watch for the latest days, then sales, meowdb for the long history; the same day is never counted twice). Maths: `hub/formulas/inflation.mjs` (tests next to it). What the hub holds and the scan tools are on the Wiki's Data page (`/hub/data.html`).
