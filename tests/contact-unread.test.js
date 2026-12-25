import assert from "node:assert/strict";
import test from "node:test";
import { model } from "../ui/core.js";
import {
  showContactUnread,
  refreshContactUnread,
} from "../ui/contact-unread.js";

test("Contacts badges show totals, clear after reading, and cover both navigation bars", () => {
  const saved = globalThis.document;
  const buttons = [null, null].map(() => ({
    badge: null,
    querySelector() {
      return this.badge;
    },
    append(badge) {
      this.badge = badge;
      badge.remove = () => {
        this.badge = null;
      };
    },
  }));
  globalThis.document = {
    querySelectorAll: () => buttons,
    createElement: () => ({
      setAttribute(name, value) {
        this[name] = value;
      },
    }),
  };
  try {
    model.chatPreferences = { a: { unread: 3 }, b: { unread: 2 } };
    showContactUnread();
    assert.ok(buttons.every((button) => button.badge.textContent === "5"));
    model.chatPreferences.a.unread = 100;
    showContactUnread();
    assert.equal(buttons[0].badge.textContent, "99+");
    model.chatPreferences = {};
    showContactUnread();
    assert.ok(buttons.every((button) => button.badge === null));
  } finally {
    globalThis.document = saved;
    model.chatPreferences = {};
  }
});

test("Unread response from a previous identity is discarded", async () => {
  const savedFetch = globalThis.fetch;
  let finish;
  globalThis.fetch = async () => ({
    ok: true,
    json: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  model.active = { id: "first" };
  model.chatPreferences = {};
  try {
    const pending = refreshContactUnread();
    await new Promise((resolve) => setImmediate(resolve));
    model.active = { id: "second" };
    finish({ preferences: { old: { unread: 8 } } });
    await pending;
    assert.deepEqual(model.chatPreferences, {});
  } finally {
    globalThis.fetch = savedFetch;
    model.active = null;
  }
});
