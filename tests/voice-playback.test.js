import assert from "node:assert/strict";
import test from "node:test";
import {
  attachmentView,
  clearAttachmentPreviews,
} from "../ui/attachments-ui.js";

function element(tag) {
  return {
    tag,
    children: [],
    isConnected: true,
    pauses: 0,
    append(...children) {
      this.children.push(...children);
    },
    setAttribute() {},
    removeAttribute() {},
    load() {},
    remove() {
      this.isConnected = false;
    },
    pause() {
      this.pauses++;
    },
  };
}

test("Voice loading rejects duplicate taps, pauses other players and releases previews", async () => {
  const savedDocument = globalThis.document;
  const savedFetch = globalThis.fetch;
  let complete,
    requests = 0;
  globalThis.document = { hidden: true, createElement: element };
  globalThis.fetch = () => {
    requests++;
    return new Promise((resolve) => {
      complete = resolve;
    });
  };
  const voice = { name: "voice.opus", size: 128, audio: 16, position: 0 };
  try {
    const row = attachmentView("owner", "message", voice);
    const button = row.children.find(
      (child) => child.textContent === "Load voice message",
    );
    const pending = button.onclick();
    assert.equal(button.textContent, "Loading voice message…");
    await button.onclick();
    assert.equal(requests, 1);
    complete({ ok: true, blob: async () => new Blob(["audio"]) });
    await pending;
    const first = row.children.find((child) => child.tag === "audio");
    assert.ok(first.src.startsWith("blob:"));
    const other = attachmentView("owner", "another", voice);
    const loading = other.children
      .find((child) => child.textContent === "Load voice message")
      .onclick();
    complete({ ok: true, blob: async () => new Blob(["other audio"]) });
    await loading;
    other.children.find((child) => child.tag === "audio").onplay();
    assert.equal(first.pauses, 1);
    first.onerror();
    assert.match(
      row.children.find((child) => child.className === "error").textContent,
      /could not play/,
    );
    clearAttachmentPreviews();
    assert.equal(first.pauses, 2);
  } finally {
    clearAttachmentPreviews();
    globalThis.document = savedDocument;
    globalThis.fetch = savedFetch;
  }
});

test("A failed voice load can be retried", async () => {
  const savedDocument = globalThis.document;
  const savedFetch = globalThis.fetch;
  globalThis.document = { hidden: true, createElement: element };
  globalThis.fetch = async () => {
    throw new Error("Receiver unavailable");
  };
  try {
    const row = attachmentView("owner", "message", {
      name: "voice.opus",
      size: 128,
      audio: 16,
    });
    const button = row.children.find(
      (child) => child.textContent === "Load voice message",
    );
    await button.onclick();
    assert.equal(button.disabled, false);
    assert.equal(button.textContent, "Load voice message");
    assert.match(
      row.children.find((child) => child.className === "error").textContent,
      /Receiver unavailable/,
    );
  } finally {
    globalThis.document = savedDocument;
    globalThis.fetch = savedFetch;
  }
});
