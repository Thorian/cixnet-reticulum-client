import assert from "node:assert/strict";
import test from "node:test";
import { automaticLocation } from "../ui/automatic-location.js";

test("location refresh is scheduled once and paused when hidden or native", async () => {
  let callback,
    hidden = false,
    count = 0,
    sent = 0;
  const sync = automaticLocation({
    locate: () => ({
      promise: Promise.resolve({ latitude: 44, longitude: -66 }),
      cancel() {},
    }),
    send: async () => sent++,
    hidden: () => hidden,
    schedule: (fn, delay) => {
      callback = fn;
      count++;
      assert.ok(delay <= 60000);
      return count;
    },
    cancel: () => {},
  });
  sync({ enabled: true });
  sync({ enabled: true });
  assert.equal(count, 1);
  await callback();
  assert.equal(sent, 1);
  assert.equal(count, 2);
  hidden = true;
  sync({ enabled: true });
  await callback();
  assert.equal(sent, 1);
  hidden = false;
  sync({ enabled: true, nativeLocation: true });
  assert.equal(count, 2);
});
