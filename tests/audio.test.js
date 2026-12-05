import { test } from "node:test";
import assert from "node:assert/strict";
import { oggCRC, opusOgg } from "../ui/opus-audio.js";
test("Ogg pages carry correct CRC, sequence, flags, and final sample count", async () => {
  const header = new Uint8Array(19);
  header.set(new TextEncoder().encode("OpusHead"));
  header[8] = 1;
  header[9] = 1;
  header[10] = 56;
  header[11] = 1;
  const blob = opusOgg(
    header,
    [
      { bytes: new Uint8Array(255), samples: 960 },
      { bytes: new Uint8Array(20), samples: 960 },
    ],
    1000,
    42,
  );
  const data = new Uint8Array(await blob.arrayBuffer());
  let offset = 0,
    index = 0;
  while (offset < data.length) {
    const count = data[offset + 26];
    let payload = 0;
    for (let i = 0; i < count; i++) payload += data[offset + 27 + i];
    const page = data.slice(offset, offset + 27 + count + payload);
    const view = new DataView(page.buffer);
    const crc = view.getUint32(22, true);
    view.setUint32(22, 0, true);
    assert.equal(oggCRC(page), crc);
    assert.equal(view.getUint32(18, true), index);
    assert.equal(view.getUint32(14, true), 42);
    if (index === 0) assert.equal(page[5], 2);
    if (index === 3) {
      assert.equal(page[5], 4);
      assert.equal(view.getBigUint64(6, true), 1312n);
    }
    offset += page.length;
    index++;
  }
  assert.equal(index, 4);
});
test("Incomplete encoder output cannot be packaged as a complete voice note", () => {
  const header = new Uint8Array(19);
  header.set(new TextEncoder().encode("OpusHead"));
  header[10] = 56;
  header[11] = 1;
  assert.throws(
    () =>
      opusOgg(header, [{ bytes: new Uint8Array(2), samples: 960 }], 1000, 42),
    /ended early/,
  );
});
import { openVoiceRecorder, stopVoiceCapture } from "../ui/audio-ui.js";
test("Closing a recorder releases a microphone granted after the dialog closed", async () => {
  const oldDocument = globalThis.document;
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const oldRecorder = globalThis.MediaRecorder;
  const controls = new Map();
  const control = (key) => {
    if (!controls.has(key))
      controls.set(key, { pause() {}, removeAttribute() {} });
    return controls.get(key);
  };
  let removed = 0,
    stopped = 0,
    grant;
  const dialog = {
    querySelector: control,
    showModal() {},
    close() {
      this.onclose();
    },
    remove() {
      removed++;
    },
  };
  globalThis.document = {
    body: { append() {} },
    createElement: () => dialog,
    addEventListener() {},
    removeEventListener() {},
  };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        getUserMedia: () => new Promise((resolve) => (grant = resolve)),
      },
    },
  });
  globalThis.MediaRecorder = class {
    static isTypeSupported(type) {
      return type.startsWith("audio/ogg");
    }
  };
  try {
    openVoiceRecorder(() => assert.fail("Closed recorder must not attach"));
    const pending = control(".record-start").onclick();
    stopVoiceCapture();
    grant({
      getTracks: () => [
        {
          stop() {
            stopped++;
          },
        },
      ],
    });
    await pending;
    assert.equal(stopped, 1);
    assert.equal(removed, 1);
  } finally {
    globalThis.document = oldDocument;
    globalThis.MediaRecorder = oldRecorder;
    if (oldNavigator)
      Object.defineProperty(globalThis, "navigator", oldNavigator);
    else delete globalThis.navigator;
  }
});

for (const failure of ["error", "empty"]) {
  test(`An ${failure} recording cannot become an attachment`, async () => {
    const savedDocument = globalThis.document;
    const savedNavigator = Object.getOwnPropertyDescriptor(
      globalThis,
      "navigator",
    );
    const savedRecorder = globalThis.MediaRecorder;
    const controls = new Map();
    const control = (key) => {
      if (!controls.has(key))
        controls.set(key, { pause() {}, removeAttribute() {} });
      return controls.get(key);
    };
    let instance,
      stopped = 0,
      completed;
    const dialog = {
      querySelector: control,
      showModal() {},
      close() {
        this.onclose();
      },
      remove() {},
    };
    globalThis.document = {
      body: { append() {} },
      createElement: () => dialog,
      addEventListener() {},
      removeEventListener() {},
    };
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        mediaDevices: {
          getUserMedia: async () => ({
            getTracks: () => [
              {
                stop() {
                  stopped++;
                },
              },
            ],
          }),
        },
      },
    });
    globalThis.MediaRecorder = class {
      constructor() {
        instance = this;
      }
      static isTypeSupported() {
        return true;
      }
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        completed = this.onstop();
      }
    };
    try {
      openVoiceRecorder(() => assert.fail("Failed recording must not attach"));
      await control(".record-start").onclick();
      if (failure === "error") {
        instance.ondataavailable({ data: new Blob(["partial audio"]) });
        instance.onerror();
      } else control(".record-stop").onclick();
      await completed;
      assert.equal(stopped, 1);
      assert.equal(control(".record-use").hidden, true);
      assert.equal(control(".record-start").disabled, false);
      assert.match(control("[role=status]").textContent, /failed|No audio/);
    } finally {
      stopVoiceCapture();
      globalThis.document = savedDocument;
      globalThis.MediaRecorder = savedRecorder;
      if (savedNavigator)
        Object.defineProperty(globalThis, "navigator", savedNavigator);
      else delete globalThis.navigator;
    }
  });
}
