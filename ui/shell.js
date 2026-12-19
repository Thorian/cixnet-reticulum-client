import { clearAttachmentPreviews } from "./attachments-ui.js";
import { $, model } from "./core.js";

export function renderWelcome(onCompose) {
  clearAttachmentPreviews();
  $("detail").innerHTML = `<div class="welcome">
    <h1>Messages</h1>
    <p class="muted">Choose a contact or start a conversation with an LXMF address.</p>
    <button class="primary" id="welcome-compose">+ New conversation</button>
    <div class="welcome-note"><div id="welcome-status" role="status"></div></div></div>`;
  $("welcome-compose").onclick = onCompose;
  updateWelcomeStatus();
}

export function updateWelcomeStatus() {
  if (!$("welcome-status")) return;
  const phase = model.network.phase;
  $("welcome-status").textContent =
    phase === "running"
      ? "Reticulum is running."
      : phase === "starting"
        ? "Starting Reticulum…"
        : "Open Connections to check your network.";
}

export function renderAnnounceWelcome() {
  clearAttachmentPreviews();
  $("detail").innerHTML = `<div class="welcome">
    <h1>Network announces</h1>
    <p class="muted">Choose an announce to see who sent it and which services they offer.</p></div>`;
}
