import { api, model } from "./core.js";

export function showContactUnread() {
  const total = Object.values(model.chatPreferences || {}).reduce(
    (sum, preference) => sum + (preference.unread || 0),
    0,
  );
  for (const button of document.querySelectorAll('[data-tab="contacts"]')) {
    let badge = button.querySelector(".contact-tab-unread");
    if (!total) {
      badge?.remove();
      continue;
    }
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "chat-unread contact-tab-unread";
      button.append(badge);
    }
    badge.textContent = total > 99 ? "99+" : String(total);
    badge.setAttribute("aria-label", `${total} unread messages`);
  }
}

export async function refreshContactUnread() {
  const owner = model.active?.id;
  if (!owner) return;
  const result = await api("messaging/history", { owner, unread_only: true });
  if (model.active?.id !== owner) return;
  model.chatPreferences = result.preferences || {};
  showContactUnread();
}
