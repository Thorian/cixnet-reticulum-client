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

test("joined inbox keeps same-named rooms on different hubs and sorts by activity without moving read rooms", async () => {
  const { joinedRooms } = await import("../ui/group-directory.js");
  const rooms = joinedRooms([
    { address: "a", name: "Alpha", rooms: ["lobby", "lobby"], unread: {} },
    {
      address: "b",
      name: "Beta",
      rooms: ["lobby"],
      unread: { lobby: 2 },
      activity: { lobby: 100 },
    },
    { address: "c", name: "Cached", saved: false, rooms: ["ignored"] },
  ]);
  assert.equal(rooms.length, 2);
  assert.equal(rooms[0].hub.address, "b");
  assert.equal(rooms[0].unread, 2);
  rooms[0].hub.unread = {};
  assert.equal(joinedRooms(rooms.map(({ hub }) => hub))[0].hub.address, "b");
  assert.equal(
    joinedRooms(
      rooms.map(({ hub }) => hub),
      "alpha",
    ).length,
    1,
  );
});
