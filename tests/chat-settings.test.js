import assert from "node:assert/strict";
import test from "node:test";
import {
  chatInfo,
  chatColors,
  muteUntil,
  isMuted,
} from "../ui/chat-settings.js";
import { setupChatScroll, updateChatScroll } from "../ui/chat-scroll.js";
import { model } from "../ui/core.js";

test("Mute durations and next local 8 am include the exact 8 am boundary", () => {
  const before = new Date(2026, 11, 5, 7, 30);
  assert.equal(new Date(muteUntil("morning", before) * 1000).getHours(), 8);
  assert.equal(new Date(muteUntil("morning", before) * 1000).getDate(), 5);
  const at = new Date(2026, 11, 5, 8);
  assert.equal(new Date(muteUntil("morning", at) * 1000).getDate(), 6);
  for (const hours of [1, 6, 24])
    assert.equal(
      muteUntil(String(hours), before),
      before.getTime() / 1000 + hours * 3600,
    );
  assert.equal(muteUntil("forever", before), -1);
  assert.equal(muteUntil("off", before), 0);
  assert.ok(isMuted({ muted_until: -1 }));
  assert.ok(
    !isMuted({ muted_until: before.getTime() / 1000 }, before.getTime()),
  );
});

test("All twelve tints keep normal text readable in day and night mode", () => {
  assert.equal(new Set(chatColors.map(([id]) => id)).size, 12);
  const rgb = (hex) =>
    hex.match(/[a-f0-9]{2}/gi).map((value) => parseInt(value, 16));
  const luminance = (values) =>
    values
      .map((v) => {
        v /= 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      })
      .reduce((total, v, i) => total + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const [, name, color] of chatColors) {
    for (const [panel, text] of [
      ["#17211c", "#edf5ef"],
      ["#f4f6f4", "#202124"],
    ]) {
      for (const intensity of [0.22, 0.32]) {
        const background = rgb(color).map(
          (v, i) => v * intensity + rgb(panel)[i] * (1 - intensity),
        );
        const levels = [luminance(background), luminance(rgb(text))].sort(
          (a, b) => b - a,
        );
        assert.ok((levels[0] + 0.05) / (levels[1] + 0.05) >= 4.5, name);
      }
    }
  }
});

test("Jump down targets the newest unread row and never marks hidden history read", async () => {
  const savedDocument = globalThis.document,
    savedFetch = globalThis.fetch,
    previous = { ...model };
  const button = { setAttribute() {} };
  const newest = {
    dataset: { messageId: "second" },
    scrollIntoView(options) {
      this.scrolled = options;
    },
  };
  const box = {
    children: [newest],
    dataset: {},
    scrollHeight: 1000,
    scrollTop: 0,
    clientHeight: 200,
    scrollTo(options) {
      this.scrolled = options;
    },
  };
  let requests = 0,
    finish;
  globalThis.document = {
    hidden: true,
    getElementById: (id) => (id === "chat-jump" ? button : box),
  };
  globalThis.fetch = (_url, options) => {
    requests++;
    assert.equal(JSON.parse(options.body).id, "second");
    return new Promise((resolve) => {
      finish = () =>
        resolve({
          ok: true,
          json: async () => ({ preferences: { peer: { unread: 0 } } }),
        });
    });
  };
  Object.assign(model, {
    active: { id: "owner" },
    conversation: "peer",
    tab: "contacts",
    chatPreferences: { peer: { unread: 2, latest_unread: "second" } },
  });
  let refreshed = 0;
  try {
    setupChatScroll(box, () => refreshed++);
    assert.equal(button.hidden, false);
    assert.equal(button.textContent, "↓ 2");
    button.onclick();
    assert.equal(newest.scrolled.block, "end");
    box.scrollTop = 800;
    updateChatScroll(box, () => refreshed++);
    assert.equal(requests, 0);
    globalThis.document.hidden = false;
    box.getClientRects = () => [];
    updateChatScroll(box, () => refreshed++);
    assert.equal(requests, 0);
    box.getClientRects = () => [{}];
    updateChatScroll(box, () => refreshed++);
    updateChatScroll(box, () => refreshed++);
    assert.equal(requests, 1);
    model.active = { id: "other" };
    finish();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(refreshed, 0);
    assert.equal(model.chatPreferences.peer.unread, 2);
  } finally {
    globalThis.document = savedDocument;
    globalThis.fetch = savedFetch;
    Object.assign(model, previous);
  }
});

test("Jump can fetch an unread message outside the loaded history", async () => {
  const previous = { ...model },
    savedDocument = globalThis.document;
  const button = { setAttribute() {} };
  let loaded = 0;
  const row = {
    dataset: { messageId: "older" },
    scrollIntoView() {
      this.scrolled = true;
    },
  };
  const box = {
    children: [],
    dataset: {},
    scrollHeight: 1000,
    scrollTop: 0,
    clientHeight: 200,
  };
  globalThis.document = {
    hidden: true,
    getElementById: (id) => (id === "chat-jump" ? button : box),
  };
  Object.assign(model, {
    active: { id: "owner" },
    conversation: "peer",
    tab: "contacts",
    chatPreferences: { peer: { unread: 1, latest_unread: "older" } },
  });
  try {
    setupChatScroll(
      box,
      () => {},
      async (id) => {
        assert.equal(id, "older");
        loaded++;
        box.children.push(row);
      },
    );
    await button.onclick();
    assert.equal(loaded, 1);
    assert.equal(row.scrolled, true);
    assert.equal(button.disabled, false);
  } finally {
    globalThis.document = savedDocument;
    Object.assign(model, previous);
  }
});

test("chat info stays readable if the optional memory check fails", async () => {
  const { document, fetch } = globalThis;
  const active = model.active;
  const panel = { isConnected: true };
  const details = { open: true, querySelector: () => panel };
  const content = { querySelector: () => details, insertAdjacentHTML() {} };
  const dialog = { open: true, querySelector: () => content };
  const calls = [];
  globalThis.document = { getElementById: () => dialog };
  globalThis.fetch = async (path) => {
    calls.push(path);
    if (path.endsWith("debug/memory")) throw new Error("Memory unavailable");
    return { ok: true, json: async () => ({ address: "contact-address" }) };
  };
  model.active = { id: "local" };
  try {
    await chatInfo("peer");
    assert.equal(calls.length, 1);
    assert.match(content.innerHTML, /contact-address/);
    details.ontoggle();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(panel.textContent, "Memory unavailable");
    assert.match(content.innerHTML, /contact-address/);
  } finally {
    model.active = active;
    Object.assign(globalThis, { document, fetch });
  }
});
