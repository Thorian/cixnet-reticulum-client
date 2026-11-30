/** Update prompts share the receiver's daily schedule; the UI never polls GitHub. */
import { $, api, showDialog, showToast } from "./core.js";

let dialog;
let shownVersion = "";
let latest;
let manualPending = false;

export function initUpdates() {
  dialog = document.createElement("dialog");
  dialog.id = "update-dialog";
  dialog.innerHTML = `<div class="dialog-top"><h2>ciXnet update</h2><button data-close aria-label="Close">×</button></div>
    <p class="update-version"></p><p class="update-status" role="status"></p>
    <progress class="update-progress" max="100" hidden></progress>
    <p><a class="update-release" target="_blank" rel="noopener noreferrer">Release notes on GitHub</a></p>
    <p class="update-install-note"></p><button type="button" class="primary update-action">Download update</button>
    <button type="button" data-close>Later</button>`;
  document.body.append(dialog);
  dialog.addEventListener("close", () => {
    api("updates/dismiss", {}).catch(() => {});
  });
  dialog.querySelector(".update-action").onclick = async () => {
    const button = dialog.querySelector(".update-action");
    button.disabled = true;
    try {
      const install = ["ready", "installing"].includes(latest.phase);
      renderUpdate(
        await api(install ? "updates/install" : "updates/download", {}),
      );
    } catch (error) {
      showToast(error.message);
      button.disabled = false;
    }
  };
  $("updates-check").onclick = async () => {
    manualPending = true;
    try {
      renderUpdate(await api("updates/check", {}), true);
      $("updates-status").textContent = "Checking GitHub…";
    } catch (error) {
      manualPending = false;
      showToast(error.message);
    }
  };
}

export function renderUpdate(status, manual = false) {
  if (!status || !dialog) return;
  latest = status;
  const version = status.release?.version;
  $("updates-status").textContent = status.error
    ? `Update check: ${status.error}`
    : status.phase === "checking"
      ? "Checking GitHub…"
      : status.available
        ? `Version ${version} is available. Installed: ${status.current}.`
        : status.checked
          ? `Installed: ${status.current}. Last checked ${new Date(status.checked * 1000).toLocaleString()}.`
          : `Installed: ${status.current}. No check yet.`;
  if (!status.available) {
    if (!manual && status.phase !== "checking") manualPending = false;
    return;
  }
  const action = dialog.querySelector(".update-action");
  const progress = dialog.querySelector(".update-progress");
  dialog.querySelector(".update-version").textContent =
    `Version ${version} is available. You have ${status.current}.`;
  dialog.querySelector(".update-release").href = status.release.url;
  const downloading = status.phase === "downloading";
  progress.hidden = !downloading;
  progress.value = status.release.asset
    ? (100 * status.downloaded) / status.release.asset.size
    : 0;
  dialog.querySelector(".update-status").textContent =
    status.error ||
    (downloading
      ? `Downloading… ${Math.round(progress.value)}%`
      : status.phase === "ready"
        ? "Download verified. Ready to install."
        : status.phase === "installing"
          ? "Installer requested."
          : "Download when you are ready.");
  action.hidden = !status.canInstall || !status.release.asset;
  action.disabled =
    downloading ||
    status.phase === "checking" ||
    (status.phase === "installing" && status.platform !== "android");
  action.textContent = ["ready", "installing"].includes(status.phase)
    ? "Install update"
    : "Download update";
  dialog.querySelector(".update-install-note").textContent = !status.canInstall
    ? "Get the update from the release page. Source installations are updated manually."
    : status.platform === "android"
      ? "Android will ask you to confirm installation. Your identities and messages stay on the device."
      : "Installing closes and restarts ciXnet. Your data folder stays in place; the previous application is kept beside the new one.";
  const explicit = manual || manualPending;
  const prompt =
    explicit ||
    (status.enabled &&
      status.dismissed !== version &&
      shownVersion !== version);
  if (prompt && (explicit || !document.querySelector("dialog[open]"))) {
    manualPending = false;
    shownVersion = version;
    showDialog(dialog.id);
  }
}
