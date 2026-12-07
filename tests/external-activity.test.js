import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

test("external activity follows concurrent requests, failures and navigation", async () => {
  const source = await readFile(
    new URL("../ui/external-activity.js", import.meta.url),
    "utf8",
  );
  const events = {},
    pending = [];
  let bar;
  const on = (name, fn) => {
    events[name] = fn;
  };
  const window = {
    addEventListener: on,
    fetch: () =>
      new Promise((resolve, reject) => pending.push({ resolve, reject })),
  };
  runInNewContext(source, {
    window,
    URL,
    Promise,
    queueMicrotask,
    location: {
      href: "http://site.localhost/page",
      origin: "http://site.localhost",
      pathname: "/page",
      search: "",
    },
    document: {
      addEventListener: on,
      createElement: () => ({ style: {}, setAttribute() {} }),
      body: {
        append(element) {
          bar = element;
        },
      },
    },
  });
  assert.equal(bar.hidden, true);
  const first = window.fetch("/a"),
    second = window.fetch("/b");
  assert.equal(bar.hidden, false);
  pending[0].resolve({});
  await first;
  assert.equal(bar.hidden, false);
  pending[1].reject(new Error("failed"));
  await assert.rejects(second);
  assert.equal(bar.hidden, true);
  events["cixnet-activity"]({ detail: true });
  assert.equal(bar.hidden, false);
  events["cixnet-activity"]({ detail: false });
  assert.equal(bar.hidden, true);
  const click = (href, extra = {}) =>
    events.click({
      button: 0,
      target: {
        closest: () => ({ href, target: "", hasAttribute: () => false }),
      },
      ...extra,
    });
  click("http://site.localhost/next");
  await Promise.resolve();
  assert.equal(bar.hidden, false);
  events.pageshow();
  assert.equal(bar.hidden, true);
  for (const [href, extra] of [
    ["http://site.localhost/page#here", {}],
    ["http://site.localhost/file.zip", {}],
    ["http://site.localhost/next", { ctrlKey: true }],
    ["http://site.localhost/next", { defaultPrevented: true }],
  ]) {
    click(href, extra);
    await Promise.resolve();
    assert.equal(bar.hidden, true);
  }
  events.submit({ target: { method: "post" }, defaultPrevented: false });
  await Promise.resolve();
  assert.equal(bar.hidden, false);
  events.keydown({ key: "Escape" });
  assert.equal(bar.hidden, true);
});
