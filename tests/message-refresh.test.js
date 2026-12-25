import assert from "node:assert/strict";
import test from "node:test";
import { model } from "../ui/core.js";
import { renderMessages, renderConversations } from "../ui/messaging-ui.js";
import { clearAttachmentPreviews } from "../ui/attachments-ui.js";

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.className = "";
    this.scrollTop = 0;
    this.clientHeight = 100;
    this.pauses = 0;
    this.classList = {
      contains: (name) => this.className.split(" ").includes(name),
      toggle: (name, enabled) => {
        const classes = new Set(this.className.split(" ").filter(Boolean));
        if (enabled) classes.add(name);
        else classes.delete(name);
        this.className = [...classes].join(" ");
      },
    };
  }
  get isConnected() {
    return this.connected || !!this.parentElement?.isConnected;
  }
  get firstElementChild() {
    return this.children[0];
  }
  get scrollHeight() {
    return 500 + this.children.length * 100;
  }
  append(...items) {
    items.forEach((item) => this.insertBefore(item, null));
  }
  insertBefore(item, before) {
    item.remove();
    this.children.splice(
      before ? this.children.indexOf(before) : this.children.length,
      0,
      item,
    );
    item.parentElement = this;
  }
  remove() {
    if (this.parentElement) {
      const items = this.parentElement.children;
      items.splice(items.indexOf(this), 1);
      this.parentElement = null;
    }
  }
  replaceWith(item) {
    this.parentElement.insertBefore(item, this);
    this.remove();
  }
  replaceChildren(...items) {
    [...this.children].forEach((item) => item.remove());
    this.append(...items);
  }
  contains(item) {
    return this === item || this.children.some((child) => child.contains(item));
  }
  querySelectorAll(selector) {
    if (selector === ".message-date")
      return this.children.filter((child) =>
        child.classList.contains("message-date"),
      );
    return this.children.filter((child) =>
      child.classList.contains("attachment"),
    );
  }
  setAttribute() {}
  removeAttribute() {}
  addEventListener() {}
  pause() {
    this.pauses++;
  }
  load() {}
}

test("Message updates retain loaded audio, unchanged rows and a reader's scroll position", async () => {
  const savedDocument = globalThis.document,
    savedFetch = globalThis.fetch;
  const previous = { ...model };
  const fields = Object.fromEntries(
    [
      "chat-messages",
      "chat-peer-avatar",
      "chat-peer-name",
      "list-content",
      "search",
    ].map((id) => [id, new Element("div")]),
  );
  Object.values(fields).forEach((item) => (item.connected = true));
  fields.search.value = "";
  globalThis.document = {
    hidden: true,
    getElementById: (id) => fields[id],
    createElement: (tag) => new Element(tag),
  };
  globalThis.fetch = async () => ({
    ok: true,
    blob: async () => new Blob(["audio"]),
  });
  Object.assign(model, {
    active: { id: "owner" },
    conversation: "peer",
    tab: "contacts",
    appearances: {},
    peerNames: {},
    pinnedContacts: [],
    network: { announces: [] },
  });
  const voice = {
    id: "a".repeat(64),
    peer: "peer",
    content: "Voice",
    direction: "in",
    timestamp: 1,
    status: "received",
    attachments: [{ name: "voice.opus", audio: 16, size: 32, position: 0 }],
  };
  model.messages = [voice];
  try {
    renderMessages();
    const log = fields["chat-messages"],
      first = log.children.find((row) => row.dataset.messageId === voice.id);
    const attachment = first.querySelectorAll()[0];
    await attachment.children
      .find((child) => child.textContent === "Load voice message")
      .onclick();
    const player = attachment.children.find(
      (child) => child.tagName === "AUDIO",
    );
    log.scrollTop = 25;
    model.messages = [
      voice,
      { ...voice, id: "b".repeat(64), content: "New message", attachments: [] },
    ];
    renderMessages();
    assert.equal(
      log.children.find((row) => row.dataset.messageId === voice.id),
      first,
    );
    assert.equal(player.pauses, 0);
    assert.equal(log.scrollTop, 25);
    model.messages = [
      { ...voice, reactions: [{ author: "self", content: "👍" }] },
      model.messages[1],
    ];
    renderMessages();
    assert.equal(
      log.children.find((row) => row.dataset.messageId === voice.id),
      first,
    );
    assert.equal(first.querySelectorAll()[0], attachment);
    assert.equal(player.pauses, 0);
    model.messages = model.messages.slice(1);
    renderMessages();
    assert.equal(player.pauses, 1);
  } finally {
    clearAttachmentPreviews();
    Object.assign(model, previous);
    globalThis.document = savedDocument;
    globalThis.fetch = savedFetch;
  }
});

test("Unrelated announces and delivery progress leave conversation rows in place", () => {
  const savedDocument = globalThis.document,
    previous = { ...model };
  const list = new Element("div");
  const search = { value: "" };
  globalThis.document = {
    getElementById: (id) => (id === "list-content" ? list : search),
    createElement: (tag) => new Element(tag),
    querySelectorAll: () => [],
  };
  Object.assign(model, {
    active: { id: "owner" },
    conversation: "peer",
    draftPeer: null,
    tab: "contacts",
    messages: [{ id: "message", peer: "peer", content: "Hello", timestamp: 1 }],
    pinnedContacts: [],
    appearances: {},
    peerNames: {},
    network: { announces: [] },
  });
  try {
    renderConversations();
    const row = list.children[0];
    list.scrollTop = 40;
    model.messages[0].send_progress = { percent: 50 };
    model.network.announces = [
      { address: "unrelated", display_name: "Another node" },
    ];
    renderConversations();
    assert.equal(list.children[0], row);
    assert.equal(list.scrollTop, 40);
    model.network.announces.push({ address: "peer", display_name: "Friend" });
    renderConversations();
    assert.notEqual(list.children[0], row);
    assert.equal(list.scrollTop, 40);
  } finally {
    Object.assign(model, previous);
    globalThis.document = savedDocument;
  }
});

test("a slower history refresh cannot roll back newer messages", async (t) => {
  const previous = { ...model };
  const original = globalThis.fetch;
  const savedDocument = globalThis.document;
  globalThis.document = { querySelectorAll: () => [] };
  t.after(() => {
    globalThis.fetch = original;
    globalThis.document = savedDocument;
    Object.assign(model, previous);
  });
  const requests = [];
  globalThis.fetch = () => new Promise((resolve) => requests.push(resolve));
  const { refreshHistory } = await import("../ui/messaging-ui.js");
  model.active = { id: "owner" };
  const first = refreshHistory();
  const second = refreshHistory();
  const response = (id) => ({
    ok: true,
    json: async () => ({ messages: [{ id }] }),
  });
  requests[1](response("new"));
  await second;
  requests[0](response("old"));
  await first;
  assert.equal(model.messages[0].id, "new");
});
