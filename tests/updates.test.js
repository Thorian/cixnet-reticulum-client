import assert from "node:assert/strict";
import test from "node:test";
import { initUpdates, renderUpdate } from "../ui/updates-ui.js";

test("automatic prompts respect opt-out and open dialogs; manual checks can show an update from Settings", () => {
  const original = globalThis.document;
  const controls = new Map([
    ["updates-check", {}],
    ["updates-status", {}],
  ]);
  const children = new Map();
  const dialog = {
    open: false,
    addEventListener() {},
    querySelectorAll: () => [],
    querySelector(selector) {
      if (!children.has(selector)) children.set(selector, {});
      return children.get(selector);
    },
    showModal() {
      this.open = true;
    },
  };
  let settingsOpen = true;
  globalThis.document = {
    createElement: () => dialog,
    getElementById: (id) =>
      id === "update-dialog" ? dialog : controls.get(id),
    querySelector: () => (settingsOpen ? {} : null),
    body: { append() {} },
  };
  const status = {
    current: "0.1.8",
    available: true,
    enabled: false,
    phase: "idle",
    checked: 1,
    dismissed: "",
    downloaded: 0,
    canInstall: true,
    platform: "android",
    release: {
      version: "0.1.9",
      url: "https://github.com/Thorian/cixnet-reticulum-client/releases/tag/v0.1.9",
      asset: { size: 100 },
    },
  };
  try {
    initUpdates();
    renderUpdate(status);
    assert.equal(dialog.open, false);
    renderUpdate({ ...status, enabled: true });
    assert.equal(dialog.open, false);
    renderUpdate(status, true);
    assert.equal(dialog.open, true);
    renderUpdate({ ...status, phase: "downloading", downloaded: 50 });
    assert.equal(children.get(".update-progress").value, 50);
    assert.equal(children.get(".update-action").disabled, true);
    renderUpdate({ ...status, phase: "ready" });
    assert.equal(children.get(".update-action").textContent, "Install update");
    assert.equal(children.get(".update-action").disabled, false);
    dialog.open = false;
    settingsOpen = false;
    renderUpdate({
      ...status,
      enabled: true,
      release: { ...status.release, version: "0.1.10" },
    });
    assert.equal(dialog.open, true);
  } finally {
    globalThis.document = original;
  }
});
