import assert from "node:assert/strict";
import test from "node:test";
import { dayKey, dayLabel } from "../ui/message-dates.js";

test("dates use local calendar boundaries across months and years", () => {
  const now = new Date(2026, 0, 1, 1);
  assert.equal(
    dayLabel(new Date(2026, 0, 1, 0, 5).getTime() / 1000, now),
    "Today",
  );
  assert.equal(
    dayLabel(new Date(2025, 11, 31, 23, 55).getTime() / 1000, now),
    "Yesterday",
  );
  assert.notEqual(
    dayKey(now.getTime() / 1000),
    dayKey(new Date(2025, 11, 31).getTime() / 1000),
  );
  assert.match(dayLabel(new Date(2024, 0, 2).getTime() / 1000, now), /2024/);
});
