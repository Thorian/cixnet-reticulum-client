import { recordingToOgg } from "./opus-audio.js";
let activeDialog;
export function stopVoiceCapture() {
  activeDialog?.close();
}

function recordingPreview(dialog, onRecording, isClosed) {
  const status = dialog.querySelector("[role=status]");
  const start = dialog.querySelector(".record-start");
  const use = dialog.querySelector(".record-use");
  const player = dialog.querySelector("audio");
  let recording, previewURL;
  function reset() {
    use.hidden = true;
    recording = null;
    player.pause();
    player.hidden = true;
    if (previewURL) {
      URL.revokeObjectURL(previewURL);
      previewURL = null;
    }
    player.removeAttribute("src");
  }
  async function preview(failed, captured) {
    if (isClosed()) return;
    status.textContent = "Preparing recording…";
    try {
      if (failed) throw new Error("Recording failed. Please try again.");
      if (!captured.size)
        throw new Error("No audio was recorded. Please try again.");
      const blob = await recordingToOgg(captured);
      if (isClosed()) return;
      recording = new File([blob], "voice.opus", { type: "audio/ogg" });
      previewURL = URL.createObjectURL(blob);
      player.src = previewURL;
      player.onerror = () => {
        status.textContent =
          "This device could not play the recording preview.";
      };
      player.hidden = false;
      use.hidden = false;
      status.textContent = "Listen, then attach or record again.";
    } catch (error) {
      if (!isClosed()) status.textContent = error.message;
    } finally {
      start.disabled = false;
      start.textContent = "Record again";
    }
  }
  use.onclick = () => {
    if (recording) {
      const file = recording;
      dialog.close();
      onRecording(file);
    }
  };
  return { reset, preview };
}

export function openVoiceRecorder(onRecording) {
  stopVoiceCapture();
  const dialog = document.createElement("dialog");
  activeDialog = dialog;
  dialog.className = "camera-dialog";
  dialog.innerHTML = `<div class="dialog-top"><h2>Voice message</h2><button type="button" aria-label="Close recorder">×</button></div>
    <p role="status">Record up to 60 seconds, then listen before attaching.</p>
    <audio controls hidden aria-label="Recording preview"></audio>
    <div class="camera-actions"><button type="button" class="primary record-start">Record</button><button type="button" class="record-stop" hidden>Stop</button><button type="button" class="primary record-use" hidden>Attach recording</button></div>`;
  const status = dialog.querySelector("[role=status]");
  const start = dialog.querySelector(".record-start");
  const stop = dialog.querySelector(".record-stop");
  let stream,
    recorder,
    timer,
    limit,
    closed = false;
  const review = recordingPreview(dialog, onRecording, () => closed);
  function releaseMicrophone() {
    clearInterval(timer);
    clearTimeout(limit);
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
  }
  function finish() {
    if (recorder?.state === "recording") recorder.stop();
    releaseMicrophone();
    stop.hidden = true;
  }
  const onHidden = () => {
    if (document.hidden) finish();
  };
  dialog.querySelector('[aria-label="Close recorder"]').onclick = () =>
    dialog.close();
  dialog.onclose = () => {
    closed = true;
    finish();
    review.reset();
    document.removeEventListener("visibilitychange", onHidden);
    if (activeDialog === dialog) activeDialog = null;
    dialog.remove();
  };
  start.onclick = async () => {
    start.disabled = true;
    review.reset();
    try {
      const mimeType = recordingFormat();
      status.textContent = "Waiting for microphone permission…";
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true },
        video: false,
      });
      if (closed || document.hidden) {
        releaseMicrophone();
        if (!closed) {
          start.disabled = false;
          status.textContent = "Return to the app and tap Record to start.";
        }
        return;
      }
      recorder = createRecorder(
        stream,
        mimeType,
        (failed, captured) => {
          releaseMicrophone();
          return review.preview(failed, captured);
        },
        () => {
          finish();
          if (!closed)
            status.textContent = "Recording failed. Please try again.";
        },
      );
      const began = Date.now();
      status.textContent = "Recording · 0s / 60s";
      timer = setInterval(() => {
        status.textContent = `Recording · ${Math.floor((Date.now() - began) / 1000)}s / 60s`;
      }, 1000);
      limit = setTimeout(finish, 60000);
      stop.hidden = false;
      recorder.start();
    } catch (error) {
      releaseMicrophone();
      stop.hidden = true;
      if (!closed) {
        start.disabled = false;
        status.textContent = error.message;
      }
    }
  };
  stop.onclick = finish;
  document.addEventListener("visibilitychange", onHidden);
  document.body.append(dialog);
  dialog.showModal();
}

function recordingFormat() {
  if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder)
    throw new Error("Microphone recording is unavailable in this browser.");
  const mimeType = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus"].find(
    (type) => MediaRecorder.isTypeSupported(type),
  );
  if (
    !mimeType ||
    (!mimeType.startsWith("audio/ogg") && !globalThis.AudioEncoder)
  )
    throw new Error("This browser cannot record LXMF Opus voice notes.");
  return mimeType;
}

function createRecorder(stream, mimeType, onStop, finish) {
  const parts = [];
  let failed = false;
  const recorder = new MediaRecorder(stream, {
    mimeType,
    audioBitsPerSecond: 16000,
  });
  recorder.ondataavailable = (event) => {
    if (event.data.size) parts.push(event.data);
  };
  recorder.onstop = () => onStop(failed, new Blob(parts, { type: mimeType }));
  recorder.onerror = () => {
    failed = true;
    finish();
  };
  return recorder;
}
