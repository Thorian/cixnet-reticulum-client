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

/** Keep an action menu inside the visible message pane. */
export function actionMenuPlacement(anchor, bounds, size) {
  const above = Math.max(0, anchor.top - bounds.top - 8);
  const below = Math.max(0, bounds.bottom - anchor.bottom - 8);
  const opensBelow = above < size.height && below > above;
  const width = Math.min(
    size.width,
    Math.max(0, bounds.right - bounds.left - 16),
  );
  const left = Math.max(
    bounds.left + 8,
    Math.min(anchor.right - width, bounds.right - width - 8),
  );
  return {
    below: opensBelow,
    maxHeight: opensBelow ? below : above,
    width,
    right: anchor.right - left - width,
  };
}

export function messageActions(message, actions) {
  const menu = document.createElement("details");
  menu.className = "message-actions";
  const toggle = document.createElement("summary");
  toggle.textContent = "⋯";
  toggle.setAttribute(
    "aria-label",
    message.id ? "Message actions" : "Conversation actions",
  );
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
  let scroller;
  const closeOnScroll = () => {
    menu.open = false;
  };
  menu.addEventListener("toggle", () => {
    scroller?.removeEventListener("scroll", closeOnScroll);
    if (!menu.open) return;
    for (const other of document.querySelectorAll(".message-actions[open]")) {
      if (other !== menu) other.open = false;
    }
    scroller = menu.closest(".chat-messages");
    if (!scroller) return;
    const bounds = scroller.getBoundingClientRect();
    const placement = actionMenuPlacement(
      toggle.getBoundingClientRect(),
      bounds,
      {
        width: 164,
        height: choices.scrollHeight,
      },
    );
    menu.classList.toggle("menu-below", placement.below);
    choices.style.maxHeight = `${placement.maxHeight}px`;
    choices.style.minWidth = `${placement.width}px`;
    choices.style.width = `${placement.width}px`;
    choices.style.right = `${placement.right}px`;
    scroller.addEventListener("scroll", closeOnScroll, { passive: true });
  });
  menu.append(toggle, choices);
  return menu;
}

/** Confirmation stays tied to the identity and target that opened it. */
export function deleteHistory(peer, message, deleted) {
  const owner = model.active.id;
  const modal = $("compose-dialog");
  modal.innerHTML = `<div class="dialog-top"><h2>Delete ${message ? "message" : "chat"}?</h2><button data-close aria-label="Close">×</button></div>
    <p>This removes ${message ? "the message" : "this chat"} and its attachments from this identity. Pending sends are stopped. The other person keeps their copy.</p>
    <p class="error" role="alert"></p><div class="dialog-actions"><button id="delete-cancel">Cancel</button><button id="delete-confirm" class="danger">Delete</button></div>`;
  const button = $("delete-confirm");
  const current = () =>
    model.active?.id === owner && modal.open && $("delete-confirm") === button;
  $("delete-cancel").onclick = () => modal.close();
  button.onclick = async () => {
    if (!current() || button.disabled) return;
    button.disabled = true;
    try {
      await api(message ? "messaging/delete" : "messaging/delete-chat", {
        owner,
        peer,
        ...(message ? { id: message.id } : {}),
      });
      if (!current()) return;
      modal.close();
      await deleted(owner);
    } catch (error) {
      if (current()) modal.querySelector(".error").textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  showDialog("compose-dialog");
}

export async function copyMessage(message) {
  try {
    await navigator.clipboard.writeText(message.content || "");
    showToast("Message copied");
  } catch {
    showToast("Could not copy the message");
  }
}

/** Enter submits the composer; Shift+Enter and IME confirmation keep editing. */
export function sendOnEnter(event, form) {
  if (
    event.key !== "Enter" ||
    event.shiftKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.isComposing ||
    event.keyCode === 229
  )
    return;
  event.preventDefault();
  if (
    event.repeat ||
    form.hidden ||
    form.querySelector("button[type=submit], #send-message")?.disabled
  )
    return;
  form.requestSubmit();
}
