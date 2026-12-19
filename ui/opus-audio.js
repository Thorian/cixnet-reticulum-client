/** Ogg framing for Opus packets produced by the browser encoder. */
export function oggCRC(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 24;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc << 1) ^ (crc & 0x80000000 ? 0x04c11db7 : 0);
  }
  return crc >>> 0;
}

/** Frame encoder packets and trim final padding using the Opus pre-skip. */
export function opusOgg(
  header,
  packets,
  samples,
  serial = crypto.getRandomValues(new Uint32Array(1))[0],
) {
  if (
    new TextDecoder().decode(header.slice(0, 8)) !== "OpusHead" ||
    header.length < 19 ||
    !packets.length
  )
    throw new Error("The browser did not produce Opus audio.");
  const preSkip = new DataView(header.buffer, header.byteOffset).getUint16(
    10,
    true,
  );
  const tags = new Uint8Array(22);
  tags.set(new TextEncoder().encode("OpusTags"));
  new DataView(tags.buffer).setUint32(8, 6, true);
  tags.set(new TextEncoder().encode("ciXnet"), 12);
  let sequence = 0;
  function page(packet, flags, granule) {
    const segments = Math.floor(packet.length / 255) + 1;
    if (segments > 255) throw new Error("Audio packet is too large.");
    const bytes = new Uint8Array(27 + segments + packet.length);
    bytes.set(new TextEncoder().encode("OggS"));
    bytes[5] = flags;
    const view = new DataView(bytes.buffer);
    view.setBigUint64(6, BigInt(granule), true);
    view.setUint32(14, serial, true);
    view.setUint32(18, sequence++, true);
    bytes[26] = segments;
    bytes.fill(255, 27, 27 + segments - 1);
    bytes[26 + segments] = packet.length % 255;
    bytes.set(packet, 27 + segments);
    view.setUint32(22, oggCRC(bytes), true);
    return bytes;
  }
  const pages = [page(header, 2, 0), page(tags, 0, 0)];
  let elapsed = 0;
  for (let index = 0; index < packets.length; index++) {
    const packet = packets[index];
    elapsed += packet.samples;
    const last = index === packets.length - 1;
    if (last && elapsed < samples + preSkip)
      throw new Error("Audio encoding ended early.");
    pages.push(
      page(packet.bytes, last ? 4 : 0, last ? samples + preSkip : elapsed),
    );
  }
  return new Blob(pages, { type: "audio/ogg" });
}

/** Convert Chromium's WebM recording into the Ogg/Opus format used by LXMF. */
export async function recordingToOgg(blob) {
  const prefix = new Uint8Array(await blob.slice(0, 256).arrayBuffer());
  if (
    new TextDecoder().decode(prefix.slice(0, 4)) === "OggS" &&
    new TextDecoder().decode(prefix).includes("OpusHead")
  )
    return blob;
  if (!globalThis.AudioEncoder || !globalThis.AudioData)
    throw new Error(
      "Voice recording needs a browser with Opus encoding support.",
    );
  const pcm = await monoSamples(blob);
  return encodeOpus(pcm);
}

async function monoSamples(blob) {
  const context = new AudioContext();
  let decoded;
  try {
    decoded = await context.decodeAudioData(await blob.arrayBuffer());
  } finally {
    await context.close();
  }
  const frames = Math.ceil(decoded.duration * 48000);
  if (!frames || frames > 61 * 48000)
    throw new Error("Record a voice message up to 60 seconds long.");
  const offline = new OfflineAudioContext(1, frames, 48000);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  return (await offline.startRendering()).getChannelData(0);
}

async function encodeOpus(pcm) {
  const config = {
    codec: "opus",
    sampleRate: 48000,
    numberOfChannels: 1,
    bitrate: 16000,
    opus: { format: "opus", frameDuration: 20000 },
  };
  if (!(await AudioEncoder.isConfigSupported(config)).supported)
    throw new Error("This browser cannot encode Opus voice notes.");
  let header, failure;
  const packets = [];
  const encoder = new AudioEncoder({
    output(chunk, metadata) {
      if (metadata?.decoderConfig?.description)
        header = new Uint8Array(metadata.decoderConfig.description).slice();
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      packets.push({
        bytes,
        samples: Math.round(((chunk.duration || 20000) * 48000) / 1000000),
      });
    },
    error(error) {
      failure = error;
    },
  });
  try {
    encoder.configure(config);
    for (let offset = 0; offset < pcm.length; offset += 960) {
      const frame = new Float32Array(960);
      frame.set(pcm.subarray(offset, offset + 960));
      const data = new AudioData({
        format: "f32",
        sampleRate: 48000,
        numberOfFrames: 960,
        numberOfChannels: 1,
        timestamp: Math.round((offset * 1000000) / 48000),
        data: frame,
      });
      try {
        encoder.encode(data);
      } finally {
        data.close();
      }
      if (encoder.encodeQueueSize > 20) await encoder.flush();
    }
    await encoder.flush();
    if (failure) throw failure;
    if (!header) throw new Error("The browser omitted the Opus header.");
    return opusOgg(header, packets, pcm.length);
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
}
