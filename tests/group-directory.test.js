import test from "node:test";
import assert from "node:assert/strict";
import {
  publicRooms,
  directoryNotice,
  roomMatches,
  hubMatches,
} from "../ui/group-directory.js";
test("public rooms are unique and sorted despite repeated or padded names", () => {
  assert.deepEqual(
    publicRooms([
      { name: "Lobby", topic: "Hello" },
      { name: " lobby " },
      { name: "alpha" },
    ]).map((r) => r.name),
    ["alpha", "lobby"],
  );
});
test("room directory notices stay out of chat without hiding ordinary messages", () => {
  const rooms = [{ name: "lobby", topic: "Main room" }];
  assert.equal(
    directoryNotice(
      { kind: 21, body: "Registered public rooms:\n lobby - Main room" },
      rooms,
    ),
    true,
  );
  assert.equal(
    directoryNotice({ kind: 21, body: "lobby - Main room" }, rooms),
    true,
  );
  assert.equal(
    directoryNotice({ kind: 20, body: "lobby - Main room" }, rooms),
    false,
  );
  assert.equal(
    directoryNotice({ kind: 21, body: "Welcome to the hub" }, rooms),
    false,
  );
});

test("search includes public room names and topics, not only saved membership", () => {
  const hub = {
    name: "Test hub",
    address: "abc",
    rooms: ["joined"],
    availableRooms: [{ name: "radio", topic: "Antenna building" }],
  };
  assert.equal(hubMatches(hub, "antenna"), true);
  assert.equal(hubMatches(hub, "radio"), true);
  assert.equal(hubMatches(hub, "joined"), true);
  assert.equal(hubMatches(hub, "missing"), false);
  assert.equal(roomMatches(hub.availableRooms[0], "ANTENNA"), true);
});
