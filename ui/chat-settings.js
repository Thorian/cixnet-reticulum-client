import { browserMemoryInfo } from "./browser-ui.js";
import { $, model, api, peerName, escapeHTML, showDialog } from "./core.js";

export const chatColors = [
  ["sage", "Sage", "#88ad91"],
  ["mint", "Mint", "#68b49a"],
  ["teal", "Teal", "#62a9b1"],
  ["sky", "Sky", "#78a9cf"],
  ["blue", "Blue", "#879ed2"],
  ["lavender", "Lavender", "#a497ce"],
  ["lilac", "Lilac", "#bc94bf"],
  ["rose", "Rose", "#cb929f"],
  ["peach", "Peach", "#ce9f83"],
  ["sand", "Sand", "#baa373"],
  ["lemon", "Lemon", "#b8b577"],
  ["olive", "Olive", "#9eaf7c"],
];

export function isMuted(preference, now = Date.now()) {
  const until = preference?.muted_until || 0;
  return until === -1 || until * 1000 > now;
}

/** 08:00 means the next local morning, including a daylight-saving change. */
export function muteUntil(choice, now = new Date()) {
  if (choice === "forever") return -1;
  if (choice === "off") return 0;
  if (choice === "morning") {
    const morning = new Date(now);
    morning.setHours(8, 0, 0, 0);
    if (morning <= now) morning.setDate(morning.getDate() + 1);
    return morning.getTime() / 1000;
  }
  return now.getTime() / 1000 + Number(choice) * 3600;
}

export function applyChatColor(element, color) {
  const tint = chatColors.find(([id]) => id === color)?.[2];
  if (tint) element.style.setProperty("--chat-tint", tint);
  else element.style?.removeProperty("--chat-tint");
  element.classList.toggle("chat-colored", !!tint);
}

function preferenceDialog(peer, title, choices, changed) {
  const owner = model.active.id;
  const modal = $("compose-dialog");
  modal.innerHTML = `<div class="dialog-top"><h2>${title}</h2><button data-close aria-label="Close">×</button></div><div class="chat-setting-choices"></div><p class="error" role="alert"></p>`;
  const list = modal.querySelector(".chat-setting-choices");
  const current = () =>
    model.active?.id === owner &&
    modal.open &&
    modal.querySelector(".chat-setting-choices") === list;
  for (const choice of choices) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = choice.label;
    button.setAttribute("aria-pressed", String(choice.selected));
    if (choice.color) applyChatColor(button, choice.color);
    button.onclick = async () => {
      if (!current() || button.disabled) return;
      const controls = [...list.querySelectorAll("button")];
      controls.forEach((item) => (item.disabled = true));
      try {
        const result = await api("messaging/preferences", {
          owner,
          peer,
          ...choice.value(),
        });
        if (!current()) return;
        model.chatPreferences = result.preferences;
        modal.close();
        changed();
      } catch (error) {
        if (current())
          modal.querySelector(".error").textContent = error.message;
      } finally {
        controls.forEach((item) => (item.disabled = false));
      }
    };
    list.append(button);
  }
  showDialog("compose-dialog");
}

export function muteChat(peer, changed) {
  const preference = model.chatPreferences?.[peer];
  preferenceDialog(
    peer,
    "Mute notifications",
    [
      {
        label: "Notifications on",
        selected: !isMuted(preference),
        value: () => ({ muted_until: 0 }),
      },
      ...[
        ["1", "1 hour"],
        ["6", "6 hours"],
        ["24", "24 hours"],
        ["morning", "Until 8 am"],
        ["forever", "Indefinitely"],
      ].map(([id, label]) => ({
        label,
        selected: id === "forever" && preference?.muted_until === -1,
        value: () => ({ muted_until: muteUntil(id) }),
      })),
    ],
    changed,
  );
}

export function colorChat(peer, changed) {
  const selected = model.chatPreferences?.[peer]?.color || "";
  preferenceDialog(
    peer,
    "Chat color",
    [
      { label: "Default", selected: !selected, value: () => ({ color: "" }) },
      ...chatColors.map(([id, label]) => ({
        label,
        color: id,
        selected: selected === id,
        value: () => ({ color: id }),
      })),
    ],
    changed,
  );
}

/** Route details describe the current path, not a historical delivery path. */
export async function chatInfo(peer, message = null) {
  const owner = model.active.id;
  const modal = $("compose-dialog");
  modal.innerHTML = `<div class="dialog-top"><h2>${message ? "Message info" : "Chat info"}</h2><button data-close aria-label="Close">×</button></div><div class="chat-debug-info" aria-live="polite">Loading…</div>`;
  const content = modal.querySelector(".chat-debug-info");
  showDialog("compose-dialog");
  try {
    const info = await api("messaging/info", { owner, peer });
    if (
      model.active?.id !== owner ||
      !modal.open ||
      modal.querySelector(".chat-debug-info") !== content
    )
      return;
    const until = model.chatPreferences?.[peer]?.muted_until || 0;
    const entries = [
      ["Contact", peerName(peer)],
      ["LXMF address", info.address],
      ["Current route", info.path_known ? "Known" : "No known path"],
      ["Hop count", info.hops ?? "Unknown"],
      ["Interface", info.interface || "Unknown"],
      ["Next hop", info.next_hop || "Unknown"],
      [
        "Local messages",
        `${info.received} received · ${info.sent} sent · ${info.queued} queued`,
      ],
      [
        "Notifications",
        !isMuted({ muted_until: until })
          ? "On"
          : until === -1
            ? "Muted indefinitely"
            : `Muted until ${new Date(until * 1000).toLocaleString()}`,
      ],
    ];
    if (message)
      entries.push(
        ["Message ID", message.id],
        ["Status", message.status],
        ["Time", new Date(message.timestamp * 1000).toLocaleString()],
        ["Attachments", message.attachments?.length || 0],
      );
    content.innerHTML = `<dl>${entries.map(([label, value]) => `<dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd>`).join("")}</dl>`;
    content.insertAdjacentHTML(
      "beforeend",
      "<details><summary>Memory and caches</summary><div></div></details>",
    );
    const details = content.querySelector("details");
    details.ontoggle = () => {
      if (!details.open) return;
      details.ontoggle = null;
      showMemory(details.querySelector("div"), owner);
    };
  } catch (error) {
    if (
      model.active?.id === owner &&
      modal.querySelector(".chat-debug-info") === content
    )
      content.textContent = error.message;
  }
}

async function showMemory(panel, owner) {
  panel.textContent = "Loading…";
  try {
    const memory = await api("debug/memory", {});
    if (!panel.isConnected || model.active?.id !== owner) return;
    const cached = browserMemoryInfo();
    const mib = (bytes) =>
      bytes == null ? "Unavailable" : `${(bytes / 1048576).toFixed(2)} MiB`;
    const stats = [
      ["Discovered destinations", memory.discovered],
      [
        "Site connections / active requests",
        `${memory.site_connections} / ${memory.active_bridge_requests}`,
      ],
      [
        "Native links / browser jobs",
        `${memory.native_links} / ${memory.browser_jobs}`,
      ],
      ["Receiver saved source", mib(memory.source_bytes)],
      ["Receiver download buffers", mib(memory.download_bytes)],
      ["Browser history pages", cached.pages],
      [
        "Browser source / image cache",
        `${mib(cached.sourceBytes)} / ${mib(cached.imageBytes)}`,
      ],
      ["Receiver resident memory", mib(memory.receiver_rss)],
    ];
    panel.innerHTML = `<dl>${stats.map(([label, value]) => `<dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd>`).join("")}</dl>`;
  } catch (error) {
    if (panel.isConnected && model.active?.id === owner)
      panel.textContent = error.message;
  }
}
