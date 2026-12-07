/** Preserve the current list when no public discovery entries changed. */
export function applyDiscovery(previous, change) {
  if (!change.reset && !change.updated.length && !change.removed.length)
    return previous;
  const entries = new Map(
    change.reset ? [] : previous.map((entry) => [entry.address, entry]),
  );
  for (const address of change.removed) entries.delete(address);
  for (const entry of change.updated) entries.set(entry.address, entry);
  return [...entries.values()].sort((a, b) => b.received - a.received);
}
