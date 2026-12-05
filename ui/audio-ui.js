/** Microphone access lasts only for an explicit, bounded recording. */
import { recordingToOgg } from "./opus-audio.js";
let activeDialog;
export function stopVoiceCapture() {
  activeDialog?.close();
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
  const use = dialog.querySelector(".record-use");
  const player = dialog.querySelector("audio");
  let stream,
    recorder,
    timer,
    limit,
    previewURL,
    recording,
    closed = false;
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
    player.pause();
    player.removeAttribute("src");
    if (previewURL) URL.revokeObjectURL(previewURL);
    document.removeEventListener("visibilitychange", onHidden);
    if (activeDialog === dialog) activeDialog = null;
    dialog.remove();
  };
  start.onclick = async () => {
    start.disabled = true;
    use.hidden = true;
    recording = null;
    player.pause();
    player.hidden = true;
    if (previewURL) {
      URL.revokeObjectURL(previewURL);
      previewURL = null;
    }
    try {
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
      const parts = [];
      let failed = false;
      recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 16000,
      });
      recorder.ondataavailable = (event) => {
        if (event.data.size) parts.push(event.data);
      };
      recorder.onstop = async () => {
        releaseMicrophone();
        if (closed) return;
        status.textContent = "Preparing recording…";
        try {
          if (failed) throw new Error("Recording failed. Please try again.");
          const captured = new Blob(parts, { type: mimeType });
          if (!captured.size)
            throw new Error("No audio was recorded. Please try again.");
          const blob = await recordingToOgg(captured);
          if (closed) return;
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
          if (!closed) status.textContent = error.message;
        } finally {
          start.disabled = false;
          start.textContent = "Record again";
        }
      };
      recorder.onerror = () => {
        failed = true;
        finish();
        if (!closed) status.textContent = "Recording failed. Please try again.";
      };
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
  use.onclick = () => {
    if (recording) {
      const file = recording;
      dialog.close();
      onRecording(file);
    }
  };
  document.addEventListener("visibilitychange", onHidden);
  document.body.append(dialog);
  dialog.showModal();
}
