import test from "node:test";
import assert from "node:assert/strict";
import { freshness } from "../ui/announce-freshness.js";
import { outsideDialog } from "../ui/dialogs.js";
test("freshness has five stages and ignores a future timestamp", () => {
  const now = 100000;
  assert.deepEqual(
    [0, 900, 3600, 21600, 86400].map((age) => freshness(now - age, now)),
    [0, 1, 2, 3, 4],
  );
  assert.equal(freshness(now + 10, now), 0);
});
test("dialog padding stays inside; backdrop coordinates are outside", () => {
  const dialog = {
    getBoundingClientRect: () => ({
      left: 20,
      top: 30,
      right: 120,
      bottom: 130,
    }),
  };
  assert.equal(outsideDialog(dialog, { clientX: 25, clientY: 35 }), false);
  assert.equal(outsideDialog(dialog, { clientX: 5, clientY: 35 }), true);
});
