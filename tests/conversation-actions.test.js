import assert from "node:assert/strict";
import test from "node:test";
import { chatSearch } from "../ui/chat-search.js";
import { model } from "../ui/core.js";
import {
  sortPinned,
  sendOnEnter,
  actionMenuPlacement,
  deleteHistory,
  forwardMessage,
  reactToMessage,
} from "../ui/conversation-actions.js";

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

function dialogFixture() {
  const node = () => ({
    children: [],
    setAttribute() {},
    append(child) {
      this.children.push(child);
    },
  });
  const choices = node();
  const selectors = {
    blockquote: {},
    ".reaction-choices": choices,
    ".error": {},
  };
  choices.querySelectorAll = () => choices.children;
  const modal = {
    open: false,
    closes: 0,
    querySelector: (selector) => selectors[selector],
    querySelectorAll: () => [],
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
      this.closes++;
    },
  };
  const fields = {
    "compose-dialog": modal,
    "forward-files": {},
    "forward-error": {},
    "forward-form": {},
    "forward-peer": { value: "b".repeat(32) },
  };
  return {
    modal,
    fields,
    selectors,
    choices,
    document: {
      hidden: true,
      getElementById: (id) => fields[id],
      createElement: node,
    },
  };
}

for (const action of ["forward", "reaction"]) {
  for (const failure of [false, true]) {
    test(`${action}: a late ${failure ? "error" : "success"} leaves a newer dialog alone`, async () => {
      const previousDocument = globalThis.document,
        previousFetch = globalThis.fetch;
      const previousModel = { ...model };
      const fixture = dialogFixture();
      let finish, started;
      const submitted = new Promise((resolve) => (started = resolve));
      globalThis.document = fixture.document;
      globalThis.fetch = () => {
        started();
        return new Promise((resolve, reject) => {
          finish = () =>
            failure
              ? reject(new Error("Unavailable"))
              : resolve({ ok: true, json: async () => ({ id: "queued" }) });
        });
      };
      model.active = { id: "owner" };
      model.messages = [];
      let refreshes = 0,
        opens = 0;
      const refreshed = () => refreshes++;
      try {
        let pending;
        const message = {
          id: "c".repeat(64),
          peer: "b".repeat(32),
          content: "Example",
        };
        if (action === "forward") {
          forwardMessage(message, refreshed, () => opens++);
          pending = fixture.fields["forward-form"].onsubmit({
            preventDefault() {},
            submitter: {},
          });
        } else {
          reactToMessage(message, refreshed);
          pending = fixture.choices.children[0].onclick();
        }
        await submitted;
        fixture.fields["forward-form"] = {};
        fixture.selectors[".reaction-choices"] = {};
        finish();
        await pending;
        assert.equal(fixture.modal.closes, 0);
        assert.equal(fixture.modal.open, true);
        assert.equal(refreshes, 0);
        assert.equal(opens, 0);
        assert.equal(fixture.fields["forward-error"].textContent, undefined);
        assert.equal(fixture.selectors[".error"].textContent, undefined);
      } finally {
        globalThis.document = previousDocument;
        globalThis.fetch = previousFetch;
        Object.assign(model, previousModel);
      }
    });
  }
}

test("Delete requires confirmation and a late result leaves a newer dialog alone", async () => {
  const previousDocument = globalThis.document,
    previousFetch = globalThis.fetch;
  const previousModel = { ...model };
  const fixture = dialogFixture();
  fixture.fields["delete-confirm"] = {};
  fixture.fields["delete-cancel"] = {};
  globalThis.document = fixture.document;
  model.active = { id: "owner" };
  let requests = 0,
    finish,
    refreshes = 0;
  globalThis.fetch = (url, options) => {
    requests++;
    assert.equal(JSON.parse(options.body).peer, "b".repeat(32));
    return new Promise((resolve) => {
      finish = () => resolve({ ok: true, json: async () => ({ ok: true }) });
    });
  };
  try {
    deleteHistory("b".repeat(32), null, () => refreshes++);
    assert.equal(requests, 0);
    fixture.fields["delete-cancel"].onclick();
    assert.equal(requests, 0);
    deleteHistory("b".repeat(32), null, () => refreshes++);
    const button = fixture.fields["delete-confirm"];
    const pending = button.onclick();
    assert.equal(requests, 1);
    await button.onclick();
    assert.equal(requests, 1);
    fixture.fields["delete-confirm"] = {};
    finish();
    await pending;
    assert.equal(refreshes, 0);
    assert.equal(fixture.modal.open, true);
  } finally {
    globalThis.document = previousDocument;
    globalThis.fetch = previousFetch;
    Object.assign(model, previousModel);
  }
});

test("Action menus flip below top messages and stay within the pane", () => {
  const bounds = { top: 100, bottom: 700, left: 350, right: 1200 };
  const size = { width: 164, height: 240 };
  const top = actionMenuPlacement(
    { top: 180, bottom: 208, right: 1100 },
    bounds,
    size,
  );
  assert.equal(top.below, true);
  assert.ok(top.maxHeight >= 240);
  const bottom = actionMenuPlacement(
    { top: 650, bottom: 678, right: 1100 },
    bounds,
    size,
  );
  assert.equal(bottom.below, false);
  const left = actionMenuPlacement(
    { top: 300, bottom: 328, right: 420 },
    bounds,
    size,
  );
  assert.ok(420 - left.right - left.width >= 358);
  const short = actionMenuPlacement(
    { top: 150, bottom: 178, right: 500 },
    { ...bounds, bottom: 260 },
    size,
  );
  assert.ok(short.maxHeight < 240);
});

test("Enter sends once; Shift+Enter and composition remain editable", () => {
  let sends = 0,
    prevented = 0;
  const button = { disabled: false };
  const form = {
    hidden: false,
    querySelector: () => button,
    requestSubmit: () => sends++,
  };
  const event = (extra = {}) => ({
    key: "Enter",
    preventDefault() {
      prevented++;
    },
    ...extra,
  });
  sendOnEnter(event(), form);
  assert.equal(sends, 1);
  for (const extra of [
    { shiftKey: true },
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { isComposing: true },
    { keyCode: 229 },
    { key: "a" },
  ])
    sendOnEnter(event(extra), form);
  assert.equal(sends, 1);
  assert.equal(prevented, 1);
  sendOnEnter(event({ repeat: true }), form);
  button.disabled = true;
  sendOnEnter(event(), form);
  assert.equal(sends, 1);
});

test("Enter waits for the selected search result to load", async (t) => {
  const previous = globalThis.document;
  const { active, conversation } = model;
  const controls = {};
  const getElementById = (id) => (controls[id] ??= {});
  globalThis.document = { getElementById };
  model.active = { id: "owner" };
  model.conversation = "peer";
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
    Object.assign(model, { active, conversation });
  });
  const box = getElementById("chat-messages");
  box.querySelectorAll = () => [];
  box.children = [];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ matches: [{ id: "first" }, { id: "second" }] }),
  );
  let search;
  t.mock.method(globalThis, "setTimeout", (callback) => {
    search = callback;
  });
  const loads = [];
  let finish;
  chatSearch("owner", "peer", (id) => {
    loads.push(id);
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  const field = getElementById("chat-search-text");
  field.value = "sample";
  field.oninput();
  await search();
  const enter = () => field.onkeydown({ key: "Enter", preventDefault() {} });
  enter();
  assert.deepEqual(loads, ["first"]);
  finish();
  await Promise.resolve();
  enter();
  assert.deepEqual(loads, ["first", "second"]);
  finish();
});
