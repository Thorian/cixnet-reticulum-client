import assert from "node:assert/strict";
import test from "node:test";
import { TextDrafts } from "../ui/text-drafts.js";

test("saved drafts reload after a new composer instance and locking keeps storage", async () => {
  const saved = new Map();
  const store = {
    load: async (key) => saved.get(key) || "",
    save: async (key, text) => saved.set(key, text),
    error: (error) => {
      throw error;
    },
  };
  const first = new TextDrafts(store),
    input = { value: "" };
  first.select("owner/peer", input);
  await new Promise((resolve) => setImmediate(resolve));
  input.value = "Across a restart";
  await first.flush();
  first.clear();
  const reopened = new TextDrafts(store),
    next = { value: "" };
  reopened.select("owner/peer", next);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(next.value, "Across a restart");
  reopened.sent("owner/peer", next.value);
  await reopened.pending;
  assert.equal(saved.get("owner/peer"), "");
});

test("late draft loads do not replace newly typed text", async () => {
  let complete;
  const drafts = new TextDrafts({
    load: () => new Promise((resolve) => (complete = resolve)),
    save: async () => {},
    error: (error) => {
      throw error;
    },
  });
  const input = { value: "" };
  drafts.select("owner/peer", input);
  input.value = "New typing";
  await Promise.resolve();
  complete("Old draft");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(input.value, "New typing");
  drafts.clear();
});

test("Room changes restore each draft without replacing text during a refresh", () => {
  const drafts = new TextDrafts();
  const input = { value: "" };
  drafts.select("hub-a/lobby", input);
  input.value = "Message for A";
  drafts.select("hub-a/lobby", input);
  assert.equal(input.value, "Message for A");
  drafts.select("hub-b/lobby", input);
  assert.equal(input.value, "");
  input.value = "Message for B";
  drafts.select("hub-a/lobby", input);
  assert.equal(input.value, "Message for A");
  drafts.sent("hub-b/lobby", "Message for B");
  assert.equal(input.value, "Message for A");
  drafts.select("hub-b/lobby", input);
  assert.equal(input.value, "");
});

test("Reopening a composer restores text; a late send leaves newer text alone", () => {
  const drafts = new TextDrafts();
  const old = { value: "" };
  drafts.select("identity/peer", old);
  old.value = "Unsent text";
  const reopened = { value: "" };
  drafts.select("identity/peer", reopened);
  assert.equal(reopened.value, "Unsent text");
  reopened.value = "New text";
  drafts.sent("identity/peer", "Unsent text");
  assert.equal(reopened.value, "New text");
  drafts.sent("identity/peer", "New text");
  assert.equal(reopened.value, "");
});

test("Locking an identity clears its draft references", () => {
  const drafts = new TextDrafts();
  const input = { value: "" };
  drafts.select("private", input);
  input.value = "Private text";
  drafts.select("other", input);
  drafts.clear();
  drafts.select("private", input);
  assert.equal(input.value, "");
  assert.equal(drafts.saved.size, 0);
});

test("flush retries failed saves even after switching chats", async () => {
  const attempts = [];
  const drafts = new TextDrafts({
    load: async () => "",
    save: async (key, text) => {
      attempts.push([key, text]);
      if (attempts.length === 1) throw Error("offline");
    },
    error: () => {},
  });
  const input = {};
  drafts.select("a", input);
  input.value = "keep";
  drafts.select("b", input);
  await drafts.pending;
  await drafts.flush();
  await drafts.flush();
  assert.deepEqual(attempts, [
    ["a", "keep"],
    ["a", "keep"],
  ]);
});

test("deletion invalidates a draft load already in flight", async () => {
  let resolve;
  const drafts = new TextDrafts({
    load: () => new Promise((done) => (resolve = done)),
    save: async () => {},
    error: assert.fail,
  });
  const input = {};
  drafts.select("a", input);
  await Promise.resolve();
  drafts.remove("a");
  await drafts.pending;
  resolve("deleted");
  await new Promise(setImmediate);
  assert.equal(input.value, "");
});
