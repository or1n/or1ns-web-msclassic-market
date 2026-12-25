import test from "node:test";
import assert from "node:assert/strict";
import { huntError, adoptSaved } from "../js/hunt-logic.mjs";

const merge = (a, b) => [...a, ...b.filter((x) => !a.some((y) => y.name === x.name))];
const A = { name: "a" }, B = { name: "b" };

test("a hub answer is shown as it is; only a failed connection says off", () => {
  assert.equal(huntError("hub answered HTTP 400 for /api/hunt-stats: bad rule"), "hub answered HTTP 400 for /api/hunt-stats: bad rule");
  assert.equal(huntError("Failed to fetch"), "The hub is off: Failed to fetch");
});

test("a synced browser takes the hub's list, so a filter deleted elsewhere stays deleted", () => {
  assert.deepEqual(adoptSaved({ hub: [A], mine: [A, B], synced: true, edited: false, merge }), { saved: [A], write: false });
});

test("the first sync merges, and writes only what the hub lacks", () => {
  assert.deepEqual(adoptSaved({ hub: [A], mine: [B], synced: false, edited: false, merge }), { saved: [A, B], write: true });
  assert.deepEqual(adoptSaved({ hub: [A], mine: [], synced: false, edited: false, merge }), { saved: [A], write: false });
});

test("a change made while the hub list was on its way is kept", () => {
  assert.deepEqual(adoptSaved({ hub: [A], mine: [B], synced: true, edited: true, merge }), { saved: [B], write: true });
});
