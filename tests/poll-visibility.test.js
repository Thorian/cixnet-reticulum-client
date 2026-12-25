import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

test("hidden UI makes no requests and unrelated tabs do not reload history", async () => {
  const source = await readFile(
    new URL("../ui/app.js", import.meta.url),
    "utf8",
  );
  const body = source.match(/async function poll\(\) \{([\s\S]*?)\n\}/)[1];
  const calls = [];
  const dialog = { open: false };
  const messagesPanel = { hidden: true };
  const document = { hidden: true };
  const model = { active: { id: "one" }, tab: "browse", network: {} };
  const noop = () => {};
  const context = vm.createContext({
    document,
    model,
    lastPollError: "",
    pollRunning: false,
    pollTimer: null,
    clearTimeout: () => {},
    $: (id) => (id === "settings-dialog" ? dialog : messagesPanel),
    api: async () => ({ locked: false }),
    refreshNetwork: async () => calls.push("network"),
    refreshHistory: async () => calls.push("history"),
    refreshContactUnread: async () => calls.push("contacts-unread"),
    refreshGroupUnread: async () => calls.push("unread"),
    renderUpdate: noop,
    renderConversations: noop,
    renderMessages: noop,
    updateWelcomeStatus: noop,
    renderAnnounces: noop,
    renderBrowseNodes: noop,
    renderGroups: noop,
    showToast: noop,
    setTimeout: () => calls.push("schedule"),
  });
  vm.runInContext(`async function poll() {${body}}`, context);
  await context.poll();
  assert.deepEqual(calls, []);
  document.hidden = false;
  calls.length = 0;
  await context.poll();
  assert.ok(calls.includes("network"));
  assert.ok(!calls.includes("history"));
  assert.ok(calls.includes("contacts-unread"));
  model.tab = "contacts";
  calls.length = 0;
  await context.poll();
  assert.ok(calls.includes("history"));
  dialog.open = true;
  calls.length = 0;
  await context.poll();
  assert.ok(!calls.includes("history"));
  messagesPanel.hidden = false;
  calls.length = 0;
  await context.poll();
  assert.ok(calls.includes("history"));
  calls.length = 0;
  context.pollRunning = true;
  await context.poll();
  assert.deepEqual(calls, []);
  context.pollRunning = false;
  context.refreshNetwork = async () => {
    document.hidden = true;
  };
  await context.poll();
  assert.ok(!calls.includes("schedule"));
});
