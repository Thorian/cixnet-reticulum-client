/** Run the replaceable LGPL decoder in an isolated, short-lived worker. */
importScripts("vendor/codec2/c2dec.js");
self.onmessage = ({ data }) => {
  const { buffer, mode, samples } = data;
  let module;
  const fail = () =>
    self.postMessage({ error: "Could not decode this Codec2 recording" });
  module = {
    arguments: [mode, "voice.bit", "voice.raw"],
    locateFile: (name) =>
      new URL(`vendor/codec2/${name}`, self.location.href).href,
    print() {},
    printErr() {},
    preRun: () => module.FS.writeFile("voice.bit", new Uint8Array(buffer)),
    onAbort: fail,
    onExit: (code) => {
      if (code) fail();
    },
    postRun: () => {
      try {
        const pcm = module.FS.readFile("voice.raw");
        if (pcm.length !== samples * 2)
          throw new Error("Unexpected decoded length");
        const result = pcm.slice().buffer;
        self.postMessage({ pcm: result }, [result]);
      } catch {
        fail();
      }
    },
  };
  createC2Dec(module).catch(fail);
};
