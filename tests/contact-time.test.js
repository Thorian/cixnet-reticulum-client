import assert from "node:assert/strict";
import test from "node:test";
import { conversationTime, shortTime } from "../ui/core.js";

test("Conversation dates distinguish today, yesterday, weekdays and older dates", () => {
  const now = new Date(2026, 11, 5, 12);
  const label = (date) => conversationTime(date.getTime() / 1000, now);
  const today = new Date(2026, 11, 5, 9, 30);
  assert.equal(label(today), shortTime(today.getTime() / 1000));
  assert.equal(label(new Date(2026, 11, 4, 23, 59)), "Yesterday");
  const recent = new Date(2026, 11, 2);
  assert.equal(
    label(recent),
    recent.toLocaleDateString([], { weekday: "short" }),
  );
  const older = new Date(2026, 10, 28);
  assert.equal(
    label(older),
    older.toLocaleDateString([], { day: "numeric", month: "short" }),
  );
  assert.match(label(new Date(2025, 11, 5)), /2025/);
  assert.match(label(new Date(2027, 0, 1)), /2027/);
});

test("Calendar boundaries and missing dates have useful labels", () => {
  const now = new Date(2026, 2, 9, 0, 5);
  assert.equal(
    conversationTime(new Date(2026, 2, 8, 23, 55).getTime() / 1000, now),
    "Yesterday",
  );
  assert.equal(conversationTime(0, now), "");
  assert.equal(conversationTime(Number.NaN, now), "");
});
