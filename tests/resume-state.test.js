import assert from "node:assert/strict";
import test from "node:test";
import { readView, saveView } from "../ui/resume-state.js";

test("Restore a mobile view and clear it after identity logout", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const owner = "a".repeat(32),
    peer = "b".repeat(32);
  saveView(storage, {
    active: { id: owner },
    tab: "contacts",
    conversation: peer,
  });
  assert.deepEqual(readView(storage), { owner, tab: "contacts", peer });
  saveView(storage, { active: null });
  assert.equal(readView(storage), null);
  storage.setItem("cixnet-mobile-view", "broken");
  assert.equal(readView(storage), null);
});
