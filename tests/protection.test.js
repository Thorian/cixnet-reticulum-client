import test from "node:test";
import assert from "node:assert/strict";
import { model } from "../ui/core.js";
import { refreshProtection } from "../ui/protection-ui.js";

test("a late Windows Hello status cannot replace the paired phone controls", async () => {
  const old = { document: globalThis.document, fetch: globalThis.fetch };
  const active = model.active,
    paired = model.pairedPhone;
  const controls = {};
  globalThis.document = { getElementById: (id) => (controls[id] ??= {}) };
  let finish;
  globalThis.fetch = () =>
    new Promise((resolve) => {
      finish = () =>
        resolve({
          ok: true,
          json: async () => ({ available: true, protected: false }),
        });
    });
  try {
    model.active = { id: "desktop" };
    model.pairedPhone = false;
    const pending = refreshProtection();
    model.pairedPhone = true;
    await refreshProtection();
    finish();
    await pending;
    assert.equal(controls["protection-enable"].hidden, true);
    assert.equal(controls["protection-disable"].hidden, true);
    assert.match(controls["protection-status"].textContent, /phone/);
  } finally {
    Object.assign(globalThis, old);
    model.active = active;
    model.pairedPhone = paired;
  }
});
