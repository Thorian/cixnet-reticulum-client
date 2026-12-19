/** LXMF audio identifiers mapped to Codec2 packed-frame formats. */
export const codec2Modes = Object.freeze({
  1: { name: "450PWB", bytes: 3, samples: 640, rate: 16000 },
  2: { name: "450", bytes: 3, samples: 320, rate: 8000 },
  3: { name: "700C", bytes: 4, samples: 320, rate: 8000 },
  4: { name: "1200", bytes: 6, samples: 320, rate: 8000 },
  5: { name: "1300", bytes: 7, samples: 320, rate: 8000 },
  6: { name: "1400", bytes: 7, samples: 320, rate: 8000 },
  7: { name: "1600", bytes: 8, samples: 320, rate: 8000 },
  8: { name: "2400", bytes: 6, samples: 160, rate: 8000 },
  9: { name: "3200", bytes: 8, samples: 160, rate: 8000 },
});

export function codec2Format(mode, length) {
  const format = codec2Modes[mode];
  if (!Object.prototype.hasOwnProperty.call(codec2Modes, mode))
    throw new Error("Unknown Codec2 audio mode");
  if (!Number.isInteger(length) || length <= 0 || length % format.bytes)
    throw new Error("The Codec2 recording has an incomplete frame");
  const samples = (length / format.bytes) * format.samples;
  if (samples > format.rate * 300)
    throw new Error("Codec2 playback supports recordings up to five minutes");
  return { ...format, samples };
}

export function pcmWave(pcm, rate) {
  const bytes = new Uint8Array(44 + pcm.byteLength);
  const view = new DataView(bytes.buffer);
  const text = (offset, value) =>
    bytes.set(new TextEncoder().encode(value), offset);
  text(0, "RIFF");
  view.setUint32(4, 36 + pcm.byteLength, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, pcm.byteLength, true);
  bytes.set(pcm, 44);
  return new Blob([bytes], { type: "audio/wav" });
}
