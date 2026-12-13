import { api, showToast } from "./core.js";
import { TextDrafts } from "./text-drafts.js";

const composers = new Set();

export function savedDrafts() {
  const drafts = new TextDrafts({
    load: async (key) =>
      (await api("messaging/draft/get", { owner: JSON.parse(key)[0], key }))
        .text,
    save: (key, text) =>
      api("messaging/draft/save", { owner: JSON.parse(key)[0], key, text }),
    error: (error) =>
      showToast(`Could not save or restore draft: ${error.message}`),
  });
  composers.add(drafts);
  return drafts;
}

export function flushDrafts() {
  return Promise.all([...composers].map((drafts) => drafts.flush()));
}

globalThis.document?.addEventListener("visibilitychange", () => {
  if (document.hidden) flushDrafts();
});
globalThis.window?.addEventListener("pagehide", flushDrafts);
