/** Backdrop, Escape and close buttons share the same unsaved-change decision. */
const baselines = new WeakMap();
const guardedForms = new Set([
  "settings-form",
  "identity-form",
  "manage-form",
  "rnode-form",
]);

export function dialogSnapshot(dialog) {
  const form = [...dialog.querySelectorAll("form")].find((f) =>
    guardedForms.has(f.id),
  );
  if (!form) return null;
  const fields = [...form.querySelectorAll("input,select,textarea")]
    .filter((e) => e.id !== "theme-mode" && !e.disabled)
    .map((e) => [
      e.id,
      e.type === "checkbox" || e.type === "radio"
        ? e.checked
        : e.type === "file"
          ? [...e.files].map((f) => f.name).join(";")
          : e.value,
    ]);
  return JSON.stringify([fields, dialog.unsavedState?.()]);
}

export function openDialog(dialog) {
  if (dialog.open) return;
  baselines.set(dialog, dialogSnapshot(dialog));
  dialog.showModal();
}

export function outsideDialog(dialog, event) {
  const box = dialog.getBoundingClientRect();
  return (
    event.clientX < box.left ||
    event.clientX > box.right ||
    event.clientY < box.top ||
    event.clientY > box.bottom
  );
}

export function requestDialogClose(dialog) {
  if (!dialog?.open) return;
  const baseline = baselines.get(dialog);
  if (baseline == null || baseline === dialogSnapshot(dialog)) {
    dialog.close();
    return;
  }
  if (document.getElementById("unsaved-dialog")?.open) return;
  const prompt = document.createElement("dialog");
  prompt.id = "unsaved-dialog";
  prompt.innerHTML =
    '<h2>Save changes?</h2><p>You have unsaved changes.</p><div class="group-controls"><button type="button" data-choice="save" class="primary">Save</button><button type="button" data-choice="discard">Discard</button><button type="button" data-choice="keep">Keep editing</button></div>';
  prompt.addEventListener("close", () => prompt.remove(), { once: true });
  prompt.onclick = (event) => {
    const choice = event.target.closest("[data-choice]")?.dataset.choice;
    if (!choice) return;
    prompt.close();
    if (choice === "discard") dialog.close();
    else if (choice === "save") {
      const form = [...dialog.querySelectorAll("form")].find((f) =>
        guardedForms.has(f.id),
      );
      // Existing submit handlers close only after a successful save. Validation
      // and server errors leave the editor open with the user's draft intact.
      form?.requestSubmit();
    }
  };
  document.body.append(prompt);
  prompt.showModal();
}

export function initDialogs() {
  let down = null;
  document.addEventListener(
    "pointerdown",
    (event) => {
      const dialog = event.target.closest("dialog[open]");
      down =
        dialog && event.target === dialog && outsideDialog(dialog, event)
          ? dialog
          : null;
    },
    true,
  );
  document.addEventListener(
    "pointerup",
    (event) => {
      if (down && event.target === down && outsideDialog(down, event))
        requestDialogClose(down);
      down = null;
    },
    true,
  );
  document.addEventListener(
    "cancel",
    (event) => {
      if (event.target.matches("dialog")) {
        event.preventDefault();
        requestDialogClose(event.target);
      }
    },
    true,
  );
  document.addEventListener(
    "click",
    (event) => {
      const close = event.target.closest(
        '[data-close],.dialog-top button[aria-label="Close"]',
      );
      if (!close) return;
      const dialog = close.closest("dialog");
      if (!dialog) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      requestDialogClose(dialog);
    },
    true,
  );
}
