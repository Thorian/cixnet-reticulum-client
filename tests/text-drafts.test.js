import assert from "node:assert/strict";
import test from "node:test";
import { TextDrafts } from "../ui/text-drafts.js";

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
