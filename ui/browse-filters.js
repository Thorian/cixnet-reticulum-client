/** Browse filters apply to discovered nodes; bookmarks remain visible. */
export const browseKinds = [
  { kind: "lxmf", label: "Stations", icon: "account" },
  { kind: "node", label: "NomadNet", icon: "text-box-outline" },
  { kind: "nomadpl", label: "NomadPL", icon: "web" },
];
const storageKey = "cixnet-browse-kinds";

/** Prefer an announced name when a bookmark only has its address as a label. */
export function bookmarkName(bookmark, announces) {
  if (bookmark.name && bookmark.name !== bookmark.url) return bookmark.name;
  const address = bookmark.url.match(
    /^(?:nomadpl:\/\/|nomadnet:\/\/)?([0-9a-f]{32})(?=[:/]|$)/i,
  )?.[1];
  return (
    announces.find((item) => item.address === address?.toLowerCase())
      ?.display_name ||
    bookmark.name ||
    bookmark.url
  );
}
export function loadBrowseKinds(storage) {
  try {
    const saved = JSON.parse(storage.getItem(storageKey));
    if (Array.isArray(saved))
      return new Set(
        saved.filter((kind) => browseKinds.some((item) => item.kind === kind)),
      );
  } catch {
    /* Use all services if preferences are unavailable. */
  }
  return new Set(browseKinds.map((item) => item.kind));
}
export function saveBrowseKinds(storage, selected) {
  try {
    storage.setItem(storageKey, JSON.stringify([...selected]));
  } catch {
    /* Filtering still works when browser storage is unavailable. */
  }
}
const nodeNames = new Intl.Collator(undefined, {
  sensitivity: "base",
  numeric: true,
});

let discoveryCache;

export function discoveredNodes(announces, selected) {
  const kinds = [...selected].sort().join(",");
  if (discoveryCache?.announces === announces && discoveryCache.kinds === kinds)
    return discoveryCache.nodes;
  const nodes = announces
    .filter((item) => selected.has(item.kind))
    .sort(
      (a, b) =>
        nodeNames.compare(
          a.display_name || "Unnamed station",
          b.display_name || "Unnamed station",
        ) || nodeNames.compare(a.address, b.address),
    );
  // Only retain the current snapshot; polling replaces the previous array.
  discoveryCache = { announces, kinds, nodes };
  return nodes;
}
