import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { createRequire } from "node:module";
import { codec2Modes, codec2Format, pcmWave } from "../ui/codec2-format.js";
import { decodeCodec2 } from "../ui/codec2-audio.js";
const require = createRequire(import.meta.url);

test("all LXMF Codec2 modes decode through the bundled upstream WebAssembly", async () => {
  const base = new URL("../ui/vendor/codec2/", import.meta.url);
  const source = await readFile(new URL("c2dec.js", base), "utf8");
  const wasmBinary = await readFile(new URL("c2dec.wasm", base));
  for (const [mode, entry] of Object.entries(codec2Modes)) {
    const context = {
      process,
      require,
      console,
      Buffer,
      WebAssembly,
      __dirname: ".",
      __filename: "c2dec.js",
      setTimeout,
      clearTimeout,
      TextDecoder,
      TextEncoder,
    };
    vm.runInNewContext(source, context);
    const format = codec2Format(mode, entry.bytes * 5);
    const pcm = await new Promise((resolve, reject) => {
      let module;
      module = {
        wasmBinary,
        arguments: [format.name, "voice.bit", "voice.raw"],
        print() {},
        printErr() {},
        onAbort: reject,
        preRun: () =>
          module.FS.writeFile("voice.bit", new Uint8Array(entry.bytes * 5)),
        postRun: () => resolve(module.FS.readFile("voice.raw")),
      };
      context.createC2Dec(module).catch(reject);
    });
    assert.equal(pcm.length, format.samples * 2, entry.name);
    const wave = new DataView(await pcmWave(pcm, format.rate).arrayBuffer());
    assert.equal(wave.getUint32(24, true), format.rate);
    assert.equal(wave.getUint32(40, true), pcm.length);
  }
});

test("malformed or oversized Codec2 recordings are rejected before decoding", () => {
  for (const [mode, entry] of Object.entries(codec2Modes)) {
    assert.throws(() => codec2Format(mode, 0), /incomplete/);
    assert.throws(() => codec2Format(mode, entry.bytes - 1), /incomplete/);
    assert.throws(
      () => codec2Format(mode, entry.bytes * 1000000),
      /five minutes/,
    );
  }
  for (const mode of [99, "constructor", "toString"])
    assert.throws(() => codec2Format(mode, 8), /Unknown/);
});

test("cancelling Codec2 decoding terminates its worker", async () => {
  const previous = globalThis.Worker;
  let worker;
  globalThis.Worker = class {
    constructor() {
      worker = this;
    }
    postMessage() {}
    terminate() {
      this.stopped = true;
    }
  };
  try {
    const controller = new AbortController();
    const decoding = decodeCodec2(
      new Blob([new Uint8Array(8)]),
      9,
      controller.signal,
    );
    await new Promise((resolve) => setImmediate(resolve));
    controller.abort();
    await assert.rejects(decoding, /cancelled/);
    assert.equal(worker.stopped, true);
  } finally {
    globalThis.Worker = previous;
  }
});
