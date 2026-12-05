/** RRC message types distinguish notices and actions from conversation. */
import { escapeHTML } from "./core.js";

/** Leave unchanged history in place so selection and scrolling survive polls. */
export function renderGroupHistory(log, room, history) {
  if (log.dataset.room === room && log.dataset.history === history) return;
  const changedRoom = log.dataset.room !== room;
  const top = log.scrollTop;
  const atBottom = log.scrollHeight - top - log.clientHeight < 40;
  log.innerHTML = history;
  log.dataset.room = room;
  log.dataset.history = history;
  log.scrollTop = changedRoom || atBottom ? log.scrollHeight : top;
}

export function groupMessage(message) {
  const time = escapeHTML(
    new Date(message.received * 1000).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
  );
  const body = escapeHTML(message.body);
  const pending =
    message.confirmed === 0
      ? `<small class="muted">Awaiting hub confirmation</small>`
      : "";
  if (message.kind === 21) {
    return `<aside class="group-notice" role="note"><span class="group-notice-label">Notice</span><time>${time}</time><p>${body}</p>${pending}</aside>`;
  }
  const name = escapeHTML(message.nick || message.sender.slice(0, 8));
  if (message.kind === 22) {
    return `<article class="group-action"><time>${time}</time><p><em>${name} ${body}</em></p>${pending}</article>`;
  }
  return `<article class="group-message"><strong>${name}</strong><time>${time}</time><p>${body}</p>${pending}</article>`;
}

/** Keep the last occurrence of an exact notice, without collapsing chat. */
export function latestNotices(messages) {
  const seen = new Set();
  return [...messages]
    .reverse()
    .filter((message) => {
      if (message.kind !== 21) return true;
      const key = JSON.stringify([message.room, message.sender, message.body]);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .reverse();
}
