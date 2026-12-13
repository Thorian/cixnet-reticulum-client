import test from "node:test";
import assert from "node:assert/strict";
import { initUserActivity } from "../ui/user-activity.js";

test("actual interaction renews activity; hidden events and passive time do not", () => {
  const listeners = {};
  const document = {
    hidden: false,
    addEventListener: (name, fn) => {
      listeners[name] = fn;
    },
  };
  let time = 0,
    reports = 0;
  initUserActivity(
    document,
    () => {
      reports++;
    },
    () => time,
  );
  assert.equal(reports, 1);
  listeners.pointerdown();
  assert.equal(reports, 1);
  time = 30000;
  listeners.keydown();
  assert.equal(reports, 2);
  document.hidden = true;
  time = 1200000;
  listeners.visibilitychange();
  listeners.touchstart();
  assert.equal(reports, 2);
  document.hidden = false;
  listeners.visibilitychange();
  assert.equal(reports, 3);
});
