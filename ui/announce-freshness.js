/** Five background levels; protocol colours and text contrast stay intact. */
export function freshness(received, now = Date.now() / 1000) {
  const age = Math.max(0, now - Number(received));
  if (!Number.isFinite(age)) return 4;
  return [15 * 60, 60 * 60, 6 * 60 * 60, 24 * 60 * 60].filter(
    (limit) => age >= limit,
  ).length;
}
export function applyFreshness(element, received) {
  element.dataset.freshness = String(freshness(received));
  if (received)
    element.title = `Last heard ${new Date(received * 1000).toLocaleString()} · ${element.title}`;
}
