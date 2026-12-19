/** OS authentication opens the interface; receiving stays in the service. */
import { $, model, api, showToast } from "./core.js";

let busy = false;

async function verify(profile, action) {
  if (busy) throw new Error("Finish the current Windows Hello prompt first");
  busy = true;
  try {
    const { job } = await api(`identity/protection/${action}`, {
      owner: profile.id,
    });
    showToast("Complete the Windows Hello prompt on your device");
    while (true) {
      const result = await api("identity/protection/result", {
        owner: profile.id,
        job,
      });
      if (result.state === "failed") throw new Error(result.error);
      if (result.state === "complete") return result;
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
  } finally {
    busy = false;
  }
}

export async function ensureIdentityUnlocked(profile) {
  const status = await api("identity/protection/status", { owner: profile.id });
  if (status.locked && model.pairedPhone)
    throw new Error("Unlock this identity on your phone, then try again.");
  if (status.locked) await verify(profile, "unlock");
}

let refreshId = 0;
export async function refreshProtection() {
  const id = ++refreshId;
  const owner = model.active?.id;
  const enable = $("protection-enable");
  const disable = $("protection-disable");
  const note = $("protection-note");
  const label = $("protection-status");
  enable.hidden = disable.hidden = note.hidden = true;
  label.textContent = "";
  if (!owner) return;
  if (model.pairedPhone) {
    label.textContent = "Manage this identity on your phone.";
    return;
  }
  const status = await api("identity/protection/status", { owner });
  if (id !== refreshId || model.active?.id !== owner || model.pairedPhone)
    return;
  if (!status.available) {
    label.textContent = status.protected
      ? "Check Windows Hello in your device settings."
      : "Use your device’s screen lock to keep your messages private.";
    return;
  }
  enable.hidden = status.protected;
  disable.hidden = !status.protected;
  note.hidden = false;
  label.textContent = status.protected
    ? "Windows Hello is on for this identity."
    : "Use your fingerprint, face or PIN to open this identity.";
}

export function initProtection() {
  for (const action of ["enable", "disable"]) {
    $(`protection-${action}`).onclick = async () => {
      try {
        await verify(model.active, action);
        await refreshProtection();
        showToast(
          action === "enable"
            ? "Identity protection enabled"
            : "Identity protection disabled",
        );
      } catch (error) {
        $("protection-status").textContent = error.message;
      }
    };
  }
}
