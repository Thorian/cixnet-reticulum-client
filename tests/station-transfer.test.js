import test from "node:test";
import assert from "node:assert/strict";
import { stationTransfer } from "../ui/station-transfer.js";
const options = {
  owner: "owner",
  url: "node:/file/stations-v1.json",
  onProgress() {},
  wait: async () => {},
};
test("Station updates import only a complete download and report progress", async () => {
  const calls = [],
    progress = [];
  const api = async (path, body) => {
    calls.push([path, body]);
    if (path === "browser/open")
      return { id: "job", phase: "receiving", progress: 0.2 };
    if (path === "browser/status")
      return { id: "job", phase: "done", progress: 1 };
    if (path === "stations/from-download") return { imported: 145 };
    throw Error(path);
  };
  const transfer = stationTransfer(api, {
    ...options,
    onProgress: (job) => progress.push(job.phase),
  });
  assert.deepEqual(await transfer.done, { cancelled: false, imported: 145 });
  assert.deepEqual(progress, ["finding_path", "receiving", "importing"]);
  assert.equal(calls[0][1].max_bytes, 4 * 1024 * 1024);
  assert.equal(
    calls.filter(([path]) => path === "stations/from-download").length,
    1,
  );
});
test("Closing while job creation is pending cancels the returned job without importing", async () => {
  let resolve;
  const calls = [];
  const api = async (path) => {
    calls.push(path);
    if (path === "browser/open") return new Promise((done) => (resolve = done));
    if (path === "browser/cancel") return {};
    throw Error(path);
  };
  const transfer = stationTransfer(api, options);
  transfer.cancel();
  resolve({ id: "job", phase: "done" });
  assert.deepEqual(await transfer.done, { cancelled: true });
  assert.deepEqual(calls, ["browser/open", "browser/cancel"]);
});
test("An identity switch cancels a transfer before polling or import", async () => {
  const calls = [];
  let current = true;
  const api = async (path) => {
    calls.push(path);
    if (path === "browser/open") return { id: "job", phase: "receiving" };
    if (path === "browser/cancel") return {};
    throw Error(path);
  };
  const transfer = stationTransfer(api, {
    ...options,
    isCurrent: () => current,
    wait: async () => {
      current = false;
    },
  });
  assert.deepEqual(await transfer.done, { cancelled: true });
  assert.deepEqual(calls, ["browser/open", "browser/cancel"]);
});
test("Failed downloads never reach the station importer", async () => {
  const calls = [];
  const transfer = stationTransfer(async (path) => {
    calls.push(path);
    return { id: "job", phase: "error", error: "Link lost" };
  }, options);
  await assert.rejects(transfer.done, /Link lost/);
  assert.deepEqual(calls, ["browser/open"]);
});
