export const services = ["Gateway", "Payments", "Database", "Workers", "Cache"];
export const missions = [
  {
    title: "Checkout failure",
    down: [1, 0],
    alert: "Customers cannot complete purchases.",
    clues: [
      "Upstream payments returned 500.",
      "Errors began with release v2.8. Previous release v2.7 was healthy.",
      "Queries complete in 8 ms.",
      "Queue depth normal.",
      "Hit rate stable at 97%.",
    ],
    solution: 0,
  },
  {
    title: "Orders stalled",
    down: [3, 2],
    alert: "Paid orders are stuck in processing.",
    clues: [
      "API requests accepted.",
      "All charges confirmed.",
      "Connection limit reached. Workers hold 100 idle sessions.",
      "Workers stopped returning connections. Restart releases idle sessions.",
      "Cache reads are healthy.",
    ],
    solution: 2,
  },
  {
    title: "Empty storefront",
    down: [0, 4],
    alert: "The store shows zero items in stock.",
    clues: [
      "Catalog returned a cached empty response.",
      "No payment errors.",
      "12,402 products in stock.",
      "Inventory sync completed.",
      "Stale catalog snapshot. Next refresh in 4 hours.",
    ],
    solution: 1,
  },
];
export const actions = [
  "Roll back payments",
  "Purge catalog cache",
  "Restart workers",
];
export function initial(n, now) {
  if (!missions[n] || !Number.isInteger(n)) throw Error("Unknown incident");
  return {
    n,
    start: now,
    end: null,
    penalty: 0,
    log: [{ t: 0, msg: missions[n].alert }],
  };
}
export const elapsed = (s, now) =>
  Math.min(300, Math.floor(((s.end ?? now) - s.start) / 1000) + s.penalty);
export function step(s, a, now) {
  if (
    s.end !== null ||
    elapsed(s, now) >= 300 ||
    !Number.isInteger(a) ||
    !actions[a]
  )
    return s;
  const win = a === missions[s.n].solution;
  const msg =
    actions[a] + (win ? " · Health checks passed" : " · No improvement (+30s)");
  return {
    ...s,
    end: win ? now : null,
    penalty: s.penalty + (win ? 0 : 30),
    log: [...s.log, { t: elapsed(s, now), msg }],
  };
}
