import {
  $,
  model,
  api,
  escapeHTML,
  peerName,
  showDialog,
  showToast,
} from "./core.js";

export function sortPinned(messages, pins = []) {
  const pinned = new Set(pins);
  return [...messages].sort(
    (a, b) => Number(pinned.has(b.peer)) - Number(pinned.has(a.peer)),
  );
}

/** Forward saved content only after the user chooses and confirms a recipient. */
export function forwardMessage(message, refreshed, openConversation) {
  const owner = model.active.id;
  const modal = $("compose-dialog");
  const peers = [...new Set(model.messages.map((item) => item.peer))];
  modal.innerHTML = `<div class="dialog-top"><h2>Forward message</h2><button data-close aria-label="Close">×</button></div>
    <blockquote class="message-quote"></blockquote><form id="forward-form">
    <label>Send to<input id="forward-peer" list="forward-contacts" required maxlength="32" placeholder="LXMF address" autocomplete="off"></label>
    <datalist id="forward-contacts">${peers.map((peer) => `<option value="${escapeHTML(peer)}">${escapeHTML(peerName(peer))}</option>`).join("")}</datalist>
    <p class="muted" id="forward-files"></p><p class="error" id="forward-error" role="alert"></p>
    <button class="primary" type="submit">Forward</button></form>`;
  modal.querySelector("blockquote").textContent =
    message.content || "Attachment";
  $("forward-files").textContent = (message.attachments || [])
    .map((file) => file.name)
    .join(", ");
  const form = $("forward-form");
  const errorLabel = $("forward-error");
  const current = () =>
    model.active?.id === owner && modal.open && $("forward-form") === form;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!current()) return;
    const peer = $("forward-peer").value.trim().toLowerCase();
    const button = event.submitter || form.querySelector("button[type=submit]");
    if (button.disabled) return;
    const conversation = model.conversation;
    button.disabled = true;
    try {
      await api("messaging/forward", { owner, peer, id: message.id });
      if (!current()) return;
      modal.close();
      await refreshed();
      if (
        model.active?.id === owner &&
        model.conversation === conversation &&
        $("forward-form") === form
      )
        openConversation(peer);
    } catch (error) {
      if (current()) errorLabel.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  showDialog("compose-dialog");
}

export function pinButton(peer, refreshed) {
  const owner = model.active.id;
  const button = document.createElement("button");
  const update = () => {
    const pinned = (model.pinnedContacts || []).includes(peer);
    button.textContent = pinned ? "★" : "☆";
    button.title = pinned ? "Unpin conversation" : "Pin conversation";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(pinned));
  };
  update();
  button.onclick = async () => {
    button.disabled = true;
    try {
      const result = await api("messaging/pin", {
        owner,
        peer,
        pinned: !(model.pinnedContacts || []).includes(peer),
      });
      if (model.active?.id !== owner) return;
      model.pinnedContacts = result.pinned;
      update();
      refreshed();
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
    }
  };
  return button;
}

/** Reactions travel as standard LXMF messages, then render on their target. */
export function reactToMessage(message, refreshed) {
  const owner = model.active.id;
  const modal = $("compose-dialog");
  modal.innerHTML = `<div class="dialog-top"><h2>React to message</h2><button data-close aria-label="Close">×</button></div>
    <div class="reaction-choices"></div><p class="error" role="alert"></p>`;
  const choices = modal.querySelector(".reaction-choices");
  const errorLabel = modal.querySelector(".error");
  const current = () =>
    model.active?.id === owner &&
    modal.open &&
    modal.querySelector(".reaction-choices") === choices;
  for (const emoji of ["👍", "❤️", "😂", "😮", "😢", "🙏", ""]) {
    const button = document.createElement("button");
    button.textContent = emoji || "Remove reaction";
    button.setAttribute(
      "aria-label",
      emoji ? `React ${emoji}` : "Remove reaction",
    );
    button.onclick = async () => {
      if (!current()) return;
      const controls = [...choices.querySelectorAll("button")];
      controls.forEach((control) => (control.disabled = true));
      try {
        await api("messaging/react", {
          owner,
          peer: message.peer,
          id: message.id,
          content: emoji,
        });
        if (!current()) return;
        modal.close();
        await refreshed();
      } catch (error) {
        if (current()) errorLabel.textContent = error.message;
      } finally {
        controls.forEach((control) => (control.disabled = false));
      }
    };
    choices.append(button);
  }
  showDialog("compose-dialog");
}

export function reactionChips(message) {
  const box = document.createElement("div");
  box.className = "message-reactions";
  for (const reaction of message.reactions || []) {
    const chip = document.createElement("span");
    chip.className = reaction.author === "self" ? "reaction-own" : "";
    chip.textContent = reaction.content;
    chip.title = reaction.author === "self" ? "You" : peerName(message.peer);
    box.append(chip);
  }
  return box;
}

export function messageActions(message, actions) {
  const menu = document.createElement("details");
  menu.className = "message-actions";
  const toggle = document.createElement("summary");
  toggle.textContent = "⋯";
  toggle.setAttribute("aria-label", "Message actions");
  const choices = document.createElement("div");
  for (const [label, action] of Object.entries(actions)) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.disabled = label === "Reply" && !/^[a-f0-9]{64}$/i.test(message.id);
    button.onclick = () => {
      menu.open = false;
      action();
    };
    choices.append(button);
  }
  menu.addEventListener("toggle", () => {
    if (!menu.open) return;
    for (const other of document.querySelectorAll(".message-actions[open]")) {
      if (other !== menu) other.open = false;
    }
  });
  menu.append(toggle, choices);
  return menu;
}
