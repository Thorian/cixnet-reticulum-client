/** Attachment selection and authenticated downloads. Remote files never execute. */
import { apiResponse } from "./core.js";
import { saveBlob, offerPhotoSave } from "./downloads.js";
import { decodeCodec2 } from "./codec2-audio.js";
import { codec2Modes } from "./codec2-format.js";

export const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

/** Fit an image within the chosen edge limit without stretching or upscaling it. */
export function fittedDimensions(width, height, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Work on a new file; never overwrite the user's original photograph. */
export async function reduceImage(file, maxEdge) {
  const bitmap = await createImageBitmap(file);
  try {
    const size = fittedDimensions(bitmap.width, bitmap.height, maxEdge);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0, size.width, size.height);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.8),
    );
    if (!blob) throw new Error("This image could not be reduced.");
    // Some browsers fall back to PNG. Use the actual encoder output format.
    const extension = blob.type === "image/webp" ? "webp" : "png";
    if (blob.size >= file.size) return file;
    return new File(
      [blob],
      `${file.name.replace(/\.[^.]+$/, "")}.${extension}`,
      { type: blob.type },
    );
  } finally {
    bitmap.close();
  }
}

/** Format an attachment size with a readable binary unit. */
export function formatSize(bytes) {
  return bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KiB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

/** Enforce attachment count and total-size limits before creating a draft. */
export function validateSelection(files) {
  if (files.length > 8) throw new Error("Choose at most 8 attachments.");
  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_ATTACHMENT_BYTES)
    throw new Error("Attachments must total at most 8 MiB per message.");
}

/** Read an attachment into the bounded upload representation used by the API. */
export function encodeFile(file, image, audio) {
  return new Promise((resolve, reject) => {
    /** Bridge FileReader completion and failure into the upload promise. */

    const reader = new FileReader();
    /** Reject the pending upload conversion when the browser cannot read the file. */
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    /** Return the selected file's name, encoded bytes and image flag. */
    reader.onload = () =>
      resolve({
        name: file.name,
        data: reader.result.split(",")[1],
        image,
        ...(audio != null ? { audio } : {}),
      });
    reader.readAsDataURL(file);
  });
}

/** Fetch file bytes through the authenticated, owner-scoped attachment endpoint. */
async function fetchAttachment(owner, message, position) {
  const response = await apiResponse("messaging/attachment", {
    owner,
    message,
    position,
  });
  if (!response.ok)
    throw new Error((await response.json()).error || "Attachment unavailable");
  return response.blob();
}

let previewURLs = [];
let audioPlayers = [];
const audioLoads = new Map();
/** Release previews for removed rows, or all previews when leaving a conversation. */
export function clearAttachmentPreviews(root = null) {
  const belongs = (row) => !root || root === row || root.contains(row);
  for (const [row, controller] of audioLoads) {
    if (belongs(row)) {
      controller.abort();
      audioLoads.delete(row);
    }
  }
  audioPlayers = audioPlayers.filter((player) => {
    if (!belongs(player)) return true;
    player.pause();
    player.removeAttribute("src");
    player.load();
    return false;
  });
  previewURLs = previewURLs.filter(({ url, row }) => {
    if (!belongs(row)) return true;
    URL.revokeObjectURL(url);
    return false;
  });
}

/** Build an attachment row with explicit download and optional preview controls. */
export function attachmentView(owner, message, item) {
  const row = document.createElement("div");
  row.className = "attachment";
  const label = document.createElement("span");
  label.textContent = `${item.name} · ${formatSize(item.size)}`;
  const download = document.createElement("button");
  download.type = "button";
  download.textContent = "Download";
  const error = document.createElement("small");
  error.className = "error";
  /** Fetch the attachment once and present either a raster preview or a download. */
  async function load(button, preview) {
    button.disabled = true;
    error.textContent = "";
    try {
      const blob = await fetchAttachment(owner, message, item.position);
      // A conversation/identity switch must not paint late data into a new view.
      if (!row.isConnected) return;
      const url = URL.createObjectURL(blob);
      if (preview) {
        previewURLs.push({ url, row });
        const image = document.createElement("img");
        image.alt = item.name;
        image.className = "message-image";
        image.src = url;
        offerPhotoSave(image, async () => blob, item.name);
        row.append(image);
        button.remove();
      } else {
        URL.revokeObjectURL(url);
        await saveBlob(blob, item.name);
      }
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      button.disabled = false;
    }
  }
  /** Download this attachment without opening an inline preview. */
  download.onclick = () => load(download, false);
  row.append(label, download);
  if (item.image) {
    const preview = document.createElement("button");
    preview.type = "button";
    preview.textContent = "Show image";
    /** Load a permitted image preview for this attachment. */
    preview.onclick = () => load(preview, true);
    row.append(preview);
  }
  if (item.audio === 16 || codec2Modes[item.audio]) {
    const play = document.createElement("button");
    play.type = "button";
    play.textContent = "Load voice message";
    play.onclick = async () => {
      if (play.disabled) return;
      play.disabled = true;
      play.textContent = "Loading voice message…";
      error.textContent = "";
      const controller = new AbortController();
      audioLoads.set(row, controller);
      try {
        let blob = await fetchAttachment(owner, message, item.position);
        if (!row.isConnected || controller.signal.aborted) return;
        if (codec2Modes[item.audio]) {
          play.textContent = "Decoding voice message…";
          blob = await decodeCodec2(blob, item.audio, controller.signal);
        }
        if (!row.isConnected || controller.signal.aborted) return;
        const player = document.createElement("audio");
        player.controls = true;
        player.preload = "metadata";
        player.setAttribute("aria-label", "Voice message");
        player.onplay = () => {
          audioPlayers.forEach((other) => {
            if (other !== player) other.pause();
          });
        };
        player.onerror = () => {
          if (row.isConnected)
            error.textContent =
              "This device could not play the voice message. You can still download it.";
        };
        const url = URL.createObjectURL(blob);
        previewURLs.push({ url, row });
        audioPlayers.push(player);
        player.src = url;
        row.append(player);
        play.remove();
      } catch (failure) {
        if (row.isConnected) error.textContent = failure.message;
        play.textContent = "Load voice message";
        play.disabled = false;
      } finally {
        audioLoads.delete(row);
      }
    };
    row.append(play);
  } else if (item.audio != null) {
    const format = document.createElement("small");
    format.textContent = `LXMF audio mode ${item.audio} · download to play in a compatible client`;
    row.append(format);
  }
  row.append(error);
  return row;
}
