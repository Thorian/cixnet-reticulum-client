import assert from "node:assert/strict";
import test from "node:test";
import { applyDiscovery } from "../ui/discovery-updates.js";
test("deltas preserve unchanged lists and apply reset, update and removal", () => {
  const list = [
    { address: "a", received: 1 },
    { address: "b", received: 2 },
  ];
  assert.equal(
    applyDiscovery(list, { reset: false, updated: [], removed: [] }),
    list,
  );
  const result = applyDiscovery(list, {
    reset: false,
    updated: [{ address: "a", received: 3 }],
    removed: ["b"],
  });
  assert.deepEqual(result, [{ address: "a", received: 3 }]);
  assert.deepEqual(
    applyDiscovery(list, { reset: true, updated: [], removed: [] }),
    [],
  );
});
