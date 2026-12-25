// Small decisions of the Stat hunt tile, without DOM or hub imports so tests can load them.

/** What to show when the search fails: the hub's own answer when it gave one, "off" only when it could not be reached. */
export function huntError(message) {
  const m = String(message || "");
  return m.startsWith("hub answered HTTP") ? m : "The hub is off: " + m;
}

/**
 * The saved list after the hub's list arrives. Once this browser has been in step with the hub ("synced") the hub's list wins,
 * so a filter deleted elsewhere stays deleted; before that, both lists are merged.
 * A change made here while the list was on its way is kept: it is written back.
 * @param {{ hub: any[], mine: any[], synced: boolean, edited: boolean, merge: (a: any[], b: any[]) => any[] }} o
 * @returns {{ saved: any[], write: boolean }}
 */
export function adoptSaved({ hub, mine, synced, edited, merge }) {
  if (synced) return edited ? { saved: mine, write: true } : { saved: hub, write: false };
  const saved = merge(hub, mine);
  return { saved, write: edited || saved.length > hub.length };
}
