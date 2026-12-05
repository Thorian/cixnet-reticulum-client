import assert from "node:assert/strict";
import test from "node:test";
import { sortPinned } from "../ui/conversation-actions.js";

test("pin sorting preserves recency within each section without mutating history", () => {
  const messages = [{ peer: "a" }, { peer: "b" }, { peer: "c" }, { peer: "d" }];
  assert.deepEqual(
    sortPinned(messages, ["b", "d"]).map((m) => m.peer),
    ["b", "d", "a", "c"],
  );
  assert.deepEqual(
    messages.map((m) => m.peer),
    ["a", "b", "c", "d"],
  );
  assert.deepEqual(sortPinned(messages), messages);
});
