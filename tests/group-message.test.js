import test from "node:test";
import assert from "node:assert/strict";
import { groupMessage, latestNotices } from "../ui/group-message.js";
const base = {
  sender: "abcdef123456",
  nick: "Alice",
  received: 1,
  body: "Welcome",
};
test("RRC notices are status notes rather than chat entries", () => {
  const html = groupMessage({
    ...base,
    kind: 21,
    body: "<script>bad</script>",
  });
  assert.match(html, /role="note"/);
  assert.doesNotMatch(html, /class="group-message"|<strong>|Alice|<script>/);
  assert.match(html, /&lt;script&gt;/);
});
test("chat and actions retain their distinct types", () => {
  assert.match(
    groupMessage({
      ...base,
      kind: 20,
      body: "server says hello",
      confirmed: 0,
    }),
    /class="group-message"/,
  );
  assert.match(
    groupMessage({ ...base, kind: 20, confirmed: 0 }),
    /Awaiting hub confirmation/,
  );
  assert.match(groupMessage({ ...base, kind: 22 }), /class="group-action"/);
});

test("only exact repeated notices collapse and the newest keeps its position", () => {
  const notice = { ...base, kind: 21, room: "lobby" };
  const chat = { ...base, kind: 20, room: "lobby" };
  const newest = { ...notice, received: 3 };
  const other = { ...notice, room: "other" };
  assert.deepEqual(latestNotices([notice, chat, chat, newest, other]), [
    chat,
    chat,
    newest,
    other,
  ]);
  assert.equal(
    latestNotices([notice, { ...notice, sender: "another" }]).length,
    2,
  );
  assert.equal(
    latestNotices([notice, { ...notice, body: "Different" }]).length,
    2,
  );
});

test("Group refreshes preserve unchanged history and scrolling above the latest messages", async () => {
  const { renderGroupHistory } = await import("../ui/group-message.js");
  let writes = 0;
  const log = {
    dataset: {},
    scrollTop: 0,
    scrollHeight: 1000,
    clientHeight: 100,
    set innerHTML(value) {
      writes++;
      this.html = value;
    },
  };
  renderGroupHistory(log, "hub/room", "messages");
  assert.equal(log.scrollTop, 1000);
  log.scrollTop = 120;
  renderGroupHistory(log, "hub/room", "messages");
  assert.equal(writes, 1);
  assert.equal(log.scrollTop, 120);
  renderGroupHistory(log, "hub/room", "more messages");
  assert.equal(log.scrollTop, 120);
  renderGroupHistory(log, "other/room", "different history");
  assert.equal(log.scrollTop, 1000);
});

test("outgoing actions and notices show pending confirmation", () => {
  for (const kind of [21, 22]) {
    assert.match(
      groupMessage({ ...base, kind, confirmed: 0 }),
      /Awaiting hub confirmation/,
    );
    assert.doesNotMatch(
      groupMessage({ ...base, kind, confirmed: 1 }),
      /Awaiting hub confirmation/,
    );
  }
});
