import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

test("connection polling retains discovery data and refreshes it less often", async () => {
  const source = await readFile(
    new URL("../ui/network-ui.js", import.meta.url),
    "utf8",
  );
  const body = source.match(
    /export async function refreshNetwork\(\) \{([\s\S]*?)\n\}/,
  )[1];
  let now = 100000;
  const calls = [];
  const announces = [{ address: "saved node" }];
  const model = { tab: "contacts", network: {} };
  const context = vm.createContext({
    model,
    Date: { now: () => now },
    api: async (path) => {
      calls.push(path);
      return path === "network" ? { announces, peers: 1 } : { peers: 2 };
    },
    renderNetworkStatus() {},
    renderAutomaticLoRa() {},
    syncRadioLocation() {},
  });
  vm.runInContext(
    `let lastDiscoveryRefresh = 0; async function refreshNetwork() {${body}}`,
    context,
  );
  await context.refreshNetwork();
  now += 2000;
  await context.refreshNetwork();
  assert.deepEqual(calls, ["network", "network/status"]);
  assert.equal(model.network.announces, announces);
  assert.equal(model.network.peers, 2);
  now += 28000;
  await context.refreshNetwork();
  assert.equal(calls.at(-1), "network");
  model.tab = "browse";
  now += 10000;
  await context.refreshNetwork();
  assert.equal(calls.at(-1), "network");
});
