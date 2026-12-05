import { $, model, api, showToast } from "./core.js";

/** A scroll listener exists only for the open conversation; no background timer. */
export function setupChatScroll(box, refreshed, loadUnread) {
  const button = $("chat-jump");
  if (!button) return;
  const owner = model.active.id,
    peer = model.conversation;
  box.onscroll = () => updateChatScroll(box, refreshed);
  button.onclick = async () => {
    if (model.active?.id !== owner || model.conversation !== peer) return;
    const target = model.chatPreferences?.[peer]?.latest_unread;
    if (button.disabled) return;
    button.disabled = true;
    try {
      if (
        target &&
        ![...box.children].some((item) => item.dataset.messageId === target) &&
        loadUnread
      )
        await loadUnread(target);
      if (
        model.active?.id !== owner ||
        model.conversation !== peer ||
        $("chat-jump") !== button
      )
        return;
      const row =
        target &&
        [...box.children].find((item) => item.dataset.messageId === target);
      if (row) row.scrollIntoView({ block: "end", behavior: "smooth" });
      else box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
    } catch (error) {
      if (model.active?.id === owner) showToast(error.message);
    } finally {
      button.disabled = false;
    }
  };
  updateChatScroll(box, refreshed);
}

export function updateChatScroll(box, refreshed) {
  const button = $("chat-jump");
  if (!button || $("chat-messages") !== box) return;
  const preference = model.chatPreferences?.[model.conversation];
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 70;
  button.hidden = atBottom;
  button.textContent = preference?.unread ? `↓ ${preference.unread}` : "↓";
  button.setAttribute(
    "aria-label",
    preference?.unread
      ? `Jump to newest unread message (${preference.unread} unread)`
      : "Jump to latest message",
  );
  if (
    !atBottom ||
    document.hidden ||
    (box.getClientRects && !box.getClientRects().length) ||
    model.tab !== "contacts" ||
    !preference?.latest_unread ||
    box.dataset.readPending
  )
    return;
  const id = preference.latest_unread;
  if (![...box.children].some((item) => item.dataset.messageId === id)) return;
  const owner = model.active.id,
    peer = model.conversation;
  box.dataset.readPending = id;
  api("messaging/read", { owner, peer, id })
    .then((result) => {
      if (model.active?.id !== owner) return;
      model.chatPreferences = result.preferences;
      refreshed();
    })
    .catch((error) => {
      if (model.active?.id === owner) showToast(error.message);
    })
    .finally(() => {
      delete box.dataset.readPending;
    });
}
