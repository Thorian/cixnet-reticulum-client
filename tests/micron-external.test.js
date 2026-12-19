import test from "node:test";
import assert from "node:assert/strict";

test("an empty file still triggers a download", async (t) => {
  const status = {};
  const link = { click: t.mock.fn() };
  const globals = {
    window: { addEventListener() {} },
    document: {
      getElementById: () => status,
      dispatchEvent() {},
      createElement: () => link,
    },
    location: { pathname: "/file/blank.txt", search: "", hash: "" },
    fetch: async () => ({
      ok: true,
      json: async () => ({ name: "blank.txt", bytes: "" }),
    }),
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
    globalThis[key] = value;
  }
  t.mock.method(globalThis, "setTimeout", (fn) => fn());
  await import("../ui/micron-external.js");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(link.click.mock.callCount(), 1);
  assert.equal(link.download, "blank.txt");
  assert.equal(status.textContent, "Download ready");
});
