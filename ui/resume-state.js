const key = "cixnet-mobile-view";
const tabs = new Set(["contacts", "browse", "announces", "groups"]);

function isAddress(value) {
  return typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
}

export function readView(storage) {
  try {
    const value = JSON.parse(storage.getItem(key));
    if (!value || !isAddress(value.owner) || !tabs.has(value.tab)) return null;
    return {
      owner: value.owner,
      tab: value.tab,
      peer: isAddress(value.peer) ? value.peer : null,
    };
  } catch {
    return null;
  }
}

export function saveView(storage, model) {
  try {
    if (!model.active) storage.removeItem(key);
    else
      storage.setItem(
        key,
        JSON.stringify({
          owner: model.active.id,
          tab: model.tab,
          peer: model.conversation,
        }),
      );
  } catch {
    /* Storage may be unavailable; the live view still stays open. */
  }
}
