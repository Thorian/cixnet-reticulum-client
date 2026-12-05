import assert from "node:assert/strict";
import test from "node:test";
import { model } from "../ui/core.js";
import {
  sortPinned,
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

/** Minimal controls let delayed responses be tested without a browser or a real send. */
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
