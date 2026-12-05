import { codec2Format, pcmWave } from "./codec2-format.js";

/** Loading is explicit; workers are stopped on completion, cancellation or timeout. */
export async function decodeCodec2(blob, mode, signal) {
  const format = codec2Format(mode, blob.size);
  const buffer = await blob.arrayBuffer();
  if (signal?.aborted) throw new Error("Voice loading cancelled");
  return new Promise((resolve, reject) => {
    const worker = new Worker("codec2-worker.js");
    let settled = false;
    const finish = (error, pcm) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      worker.terminate();
      if (error) reject(new Error(error));
      else resolve(pcmWave(new Uint8Array(pcm), format.rate));
    };
    const abort = () => finish("Voice loading cancelled");
    const timer = setTimeout(() => finish("Codec2 decoding timed out"), 30000);
    signal?.addEventListener("abort", abort, { once: true });
    worker.onerror = () => finish("Could not load the Codec2 decoder");
    worker.onmessage = ({ data }) => finish(data.error, data.pcm);
    worker.postMessage({ buffer, mode: format.name, samples: format.samples }, [
      buffer,
    ]);
  });
}
