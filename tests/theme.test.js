import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
const source = readFileSync(new URL("../ui/theme.js", import.meta.url), "utf8");
function device(saved, { blocked = false, light = false } = {}) {
  const events = {},
    systemEvents = {},
    windowEvents = {},
    writes = [];
  const control = { value: "" };
  const root = { dataset: {} };
  const system = {
    matches: light,
    addEventListener: (name, fn) => (systemEvents[name] = fn),
  };
  const context = {
    document: {
      documentElement: root,
      getElementById: () => control,
      addEventListener: (name, fn) => (events[name] = fn),
    },
    window: {
      matchMedia: () => system,
      addEventListener: (name, fn) => (windowEvents[name] = fn),
    },
    localStorage: {
      getItem() {
        if (blocked) throw Error("disabled");
        return saved;
      },
      setItem(key, value) {
        if (blocked) throw Error("disabled");
        writes.push([key, value]);
      },
    },
  };
  vm.runInNewContext(source, context);
  return { events, systemEvents, windowEvents, control, root, system, writes };
}
test("Day mode restores before startup and changing it does not need the settings API", () => {
  const app = device("light");
  assert.equal(app.root.dataset.theme, "light");
  app.events.change({ target: { id: "theme-mode", value: "dark" } });
  assert.equal(app.root.dataset.theme, "dark");
  assert.deepEqual(app.writes, [["cixnet.theme", "dark"]]);
  assert.equal(app.control.value, "dark");
});
test("Follow device reacts to OS changes, while explicit choices remain fixed", () => {
  const app = device("system", { light: true });
  assert.equal(app.root.dataset.theme, "light");
  app.system.matches = false;
  app.systemEvents.change();
  assert.equal(app.root.dataset.theme, "dark");
  app.events.change({ target: { id: "theme-mode", value: "light" } });
  app.systemEvents.change();
  assert.equal(app.root.dataset.theme, "light");
  app.windowEvents.storage({ key: "cixnet.theme", newValue: "dark" });
  assert.equal(app.root.dataset.theme, "dark");
});
test("Unavailable storage and malformed preferences leave a working theme control", () => {
  const app = device("invalid", { blocked: true });
  assert.equal(app.root.dataset.theme, "dark");
  app.events.change({ target: { id: "theme-mode", value: "light" } });
  assert.equal(app.root.dataset.theme, "light");
  app.events.change({ target: { id: "theme-mode", value: "<script>" } });
  assert.equal(app.root.dataset.theme, "light");
});
