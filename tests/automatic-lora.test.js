import assert from "node:assert/strict";
import test from "node:test";
import { automaticLoRaText } from "../ui/automatic-lora.js";

const state = {
  enabled: true,
  phase: "trying",
  online: true,
  attempt: 1,
  total: 2,
  candidate: {
    name: "Nearby",
    frequency: 915000000,
    bandwidth: 500000,
    sf: 10,
    cr: 5,
  },
};

test("a suggested profile is not reported as a confirmed connection", () => {
  assert.match(automaticLoRaText(state), /Trying 1\/2: Nearby/);
  assert.match(
    automaticLoRaText({ ...state, phase: "waiting" }),
    /No traffic confirmed/,
  );
});

test("confirmed radio reception and offline status remain distinct", () => {
  const heard = { name: "Heard node", received: 1000 };
  assert.match(
    automaticLoRaText({ ...state, heard }),
    /^Traffic heard: Heard node/,
  );
  assert.match(
    automaticLoRaText({ ...state, heard, online: false }),
    /^Radio offline; last heard:/,
  );
  assert.equal(automaticLoRaText({ enabled: false }), "Automatic LoRa is off");
  assert.equal(
    automaticLoRaText({ ...state, error: "USB disconnected" }),
    "USB disconnected",
  );
});
