/** Live RRC rooms use a hub link, independently of the LXMF inbox. */
import { savedDrafts } from "./saved-drafts.js";
import { dayKey, dateSeparator } from "./message-dates.js";
import {
  groupMessage,
  latestNotices,
  renderGroupHistory,
} from "./group-message.js";
import { $, api, model, escapeHTML, showToast } from "./core.js";
import {
  publicRooms,
  directoryNotice,
  roomMatches,
  hubMatches,
  joinedRooms,
} from "./group-directory.js";
const roomDrafts = savedDrafts();
let directoryVisible = false;
let selectedHub = null;
let selectedRoom = null;
let currentOwner = null;
let busy = false;
let signature = "";
let renderEpoch = 0;

export function resetGroups() {
  roomDrafts.clear();
  selectedHub = selectedRoom = currentOwner = null;
  signature = "";
  directoryVisible = false;
  showGroupUnread([]);
  $("groups-detail").replaceChildren();
}

export function leaveGroups() {
  directoryVisible = false;
  signature = "";
  if ($("group-manage")) $("group-manage").open = false;
}

function showGroupUnread(hubs) {
  const total = joinedRooms(hubs).reduce((sum, entry) => sum + entry.unread, 0);
  for (const button of document.querySelectorAll('[data-tab="groups"]')) {
    button.querySelector(".group-tab-unread")?.remove();
    if (!total) continue;
    const badge = document.createElement("span");
    badge.className = "group-unread group-tab-unread";
    badge.textContent = total > 99 ? "99+" : String(total);
    badge.setAttribute("aria-label", `${total} unread group messages`);
    button.append(badge);
  }
}

export async function refreshGroupUnread() {
  const owner = model.active?.id;
  if (!owner) return;
  const result = await api("groups/status", { owner, directory: false });
  if (model.active?.id === owner) showGroupUnread(result.hubs);
}

async function perform(path, body) {
  if (busy || !model.active) return;
  busy = true;
  const owner = model.active.id;
  $("groups-detail").setAttribute("aria-busy", "true");
  try {
    await api("groups/" + path, { owner, ...body });
  } catch (error) {
    if (model.active?.id === owner) showToast(error.message);
    return false;
  } finally {
    busy = false;
    $("groups-detail").removeAttribute("aria-busy");
  }
  if (model.active?.id !== owner) return false;
  // A failed refresh must not leave a successfully sent message in the draft.
  signature = "";
  await renderGroups().catch((error) => showToast(error.message));
  return true;
}

export async function renderGroups() {
  if (model.tab !== "groups" || !model.active) return;
  const epoch = ++renderEpoch;
  const owner = model.active.id;
  if (currentOwner !== owner) {
    resetGroups();
    currentOwner = owner;
  }
  const result = await api("groups/status", {
    owner,
    hub: selectedHub,
    room: selectedRoom,
    directory: directoryVisible,
    read:
      !!selectedRoom &&
      document.visibilityState === "visible" &&
      !!$("group-messages")?.getClientRects().length,
  });
  if (
    model.active?.id !== owner ||
    model.tab !== "groups" ||
    epoch !== renderEpoch
  )
    return;
  showGroupUnread(result.hubs);
  const query = $("search").value.trim().toLowerCase();
  const discovered = directoryVisible
    ? model.network.announces.filter((a) => a.kind === "group")
    : [];
  const next = JSON.stringify([
    result,
    discovered,
    selectedHub,
    selectedRoom,
    query,
    busy,
    directoryVisible,
  ]);
  if (next === signature) return;
  signature = next;
  const { all, saved } = renderGroupList(result, discovered, query);
  renderGroupPanel(owner, result, all, saved, query);
}

function renderGroupList(result, discovered, query) {
  const list = $("list-content");
  const firstRender = !list.querySelector(".group-list-tools");
  const listScroll = list.scrollTop;
  list.replaceChildren();
  const all = new Map(
    discovered.map((h) => [
      h.address,
      {
        address: h.address,
        name: h.display_name || "RRC hub",
        rooms: [],
        phase: "available",
      },
    ]),
  );
  for (const hub of result.hubs) all.set(hub.address, hub);
  const saved = new Set(
    result.hubs.filter((h) => h.saved !== false).map((h) => h.address),
  );
  appendGroupToolbar(list);
  appendJoinedRooms(list, result.hubs, query);
  if (directoryVisible) {
    appendRoomFetch(list, result, all);
    appendHubList(list, all, saved, query);
  }
  list.scrollTop = firstRender ? 0 : listScroll;
  return { all, saved };
}

function appendGroupToolbar(list) {
  const toolbar = document.createElement("div");
  toolbar.className = "group-list-tools";
  const directoryButton = document.createElement("button");
  directoryButton.textContent = directoryVisible
    ? "Hide channels"
    : "List channels";
  directoryButton.setAttribute("aria-expanded", String(directoryVisible));
  directoryButton.onclick = () => {
    directoryVisible = !directoryVisible;
    if (directoryVisible) showGroupContent();
    if ($("group-manage") && !selectedHub)
      $("group-manage").open = directoryVisible;
    signature = "";
    renderGroups().catch((e) => showToast(e.message));
  };
  toolbar.append(directoryButton);
  list.append(toolbar);
}

function appendJoinedRooms(list, hubs, query) {
  const joined = joinedRooms(hubs, query);
  for (const { hub, room, unread } of joined) {
    const entry = document.createElement("button");
    entry.className = "browser-site group-room group-joined-room";
    entry.classList.toggle(
      "entry-selected",
      hub.address === selectedHub && room === selectedRoom,
    );
    entry.classList.toggle("has-unread", unread > 0);
    entry.innerHTML = `<span class="group-room-label"><strong>#${escapeHTML(room.replace(/^#\s*/, ""))}</strong><small>${escapeHTML(hub.name)}</small></span>${unread ? `<span class="group-unread" aria-label="${unread} unread messages">${unread > 99 ? "99+" : unread}</span>` : ""}`;
    entry.onclick = () => {
      showGroupContent();
      selectedHub = hub.address;
      selectedRoom = room;
      directoryVisible = false;
      if ($("group-manage")) $("group-manage").open = false;
      signature = "";
      renderGroups().catch((e) => showToast(e.message));
    };
    list.append(entry);
  }
  if (!joined.length) {
    const empty = document.createElement("p");
    empty.className = "list-empty";
    empty.textContent = query
      ? "No joined channels match."
      : "No joined channels. Choose List channels to find one.";
    list.append(empty);
  }
}

function appendRoomFetch(list, result, all) {
  const fetchBar = document.createElement("div");
  fetchBar.className = "group-fetch";
  const fetchButton = document.createElement("button");
  fetchButton.textContent = result.fetch?.running
    ? "Cancel fetch"
    : "Fetch all rooms";
  fetchButton.onclick = async () => {
    if (result.fetch?.running) return perform("fetch-cancel", {});
    if (!(await confirmRoomFetch(all.size))) return;
    await perform("fetch", {
      hubs: [...all.values()].map(({ address, name }) => ({ address, name })),
    });
  };
  fetchBar.append(fetchButton);
  if (result.fetch) {
    const progress = document.createElement("small");
    progress.setAttribute("role", "status");
    const job = result.fetch;
    progress.textContent = `${job.completed}/${job.total} · ${job.succeeded} fetched · ${job.failed} unavailable${job.current ? ` · ${job.current}` : ""}`;
    fetchBar.append(progress);
  }
  list.append(fetchBar);
}

function appendHubList(list, all, saved, query) {
  for (const hub of [...all.values()].sort(
    (a, b) =>
      Number(saved.has(b.address)) - Number(saved.has(a.address)) ||
      a.name.localeCompare(b.name),
  )) {
    if (!hubMatches(hub, query)) continue;
    const button = document.createElement("button");
    button.className = "browser-site entry-group";
    button.classList.toggle("entry-selected", hub.address === selectedHub);
    button.innerHTML = `<strong>${escapeHTML(hub.name)}</strong><small>${escapeHTML(hub.phase.replaceAll("_", " "))}</small>`;
    button.onclick = () => {
      showGroupContent();
      selectedHub = hub.address;
      selectedRoom = null;
      signature = "";
      renderGroups().catch((e) => showToast(e.message));
    };
    list.append(button);
  }
}

/** Update the selected room while keeping its composer and history stable. */
function renderGroupPanel(owner, result, all, saved, query) {
  const pane = $("groups-detail");
  ensureGroupPanel(pane);
  const roomKey =
    selectedHub && selectedRoom
      ? JSON.stringify([owner, selectedHub, selectedRoom])
      : null;
  roomDrafts.select(roomKey, $("group-text"));
  const hub = all.get(selectedHub);
  $("group-forget").hidden = !saved.has(selectedHub);
  $("group-forget").disabled = busy;
  $("group-part").hidden = !selectedRoom;
  if (selectedHub && document.activeElement !== $("group-hub"))
    $("group-hub").value = selectedHub;
  $("group-status").textContent = hub
    ? `${hub.name} · ${hub.phase.replaceAll("_", " ")}${hub.roomListChecked ? ` · Rooms checked ${new Date(hub.roomListChecked * 1000).toLocaleString()}` : ""}${hub.error ? " · " + hub.error : ""}`
    : "Choose or connect to a hub";
  $("group-directory").hidden = !directoryVisible;
  $("group-join").hidden = !directoryVisible;
  $("group-rooms").replaceChildren();
  $("group-refresh").disabled =
    hub?.phase !== "connected" || busy || hub?.roomListPending;
  const rooms = directoryVisible ? publicRooms(hub?.availableRooms) : [];
  const matchingRooms = rooms.filter(
    (room) =>
      !query ||
      `${hub?.name} ${hub?.address}`.toLowerCase().includes(query) ||
      roomMatches(room, query),
  );
  $("group-title").textContent = selectedRoom
    ? `#${selectedRoom.replace(/^#\s*/, "")}`
    : hub?.name || "Groups";
  renderHubDetails(hub, result);
  $("group-messages").hidden = !selectedRoom;
  $("group-send").hidden = !selectedRoom;
  renderRoomDirectory(hub, rooms, matchingRooms, query);
  $("group-send").querySelector("button").disabled =
    !hub?.joined?.includes(selectedRoom) || busy;
  $("group-text").placeholder = selectedRoom
    ? `Message ${selectedRoom}`
    : "Join a room to send";
  const log = $("group-messages");
  let previousDay = null;
  const history = latestNotices(result.messages)
    .filter((message) => !directoryNotice(message, rooms))
    .map((message) => {
      const day = dayKey(message.received);
      const separator =
        day !== previousDay ? dateSeparator(message.received).outerHTML : "";
      previousDay = day;
      return separator + groupMessage(message);
    })
    .join("");
  renderGroupHistory(log, roomKey, history);
}

function renderHubDetails(hub, result) {
  const members = hub?.members?.[selectedRoom];
  $("group-members").hidden = !Array.isArray(members);
  $("group-member-count").textContent =
    `Reported members (${members?.length || 0})`;
  const names = new Map(
    (result.messages || []).map((message) => [message.sender, message.nick]),
  );
  $("group-member-list").innerHTML = (members || [])
    .map(
      (address) =>
        `<li title="${escapeHTML(address)}">${escapeHTML(names.get(address) || address)}</li>`,
    )
    .join("");
  const labels = {
    max_nick_bytes: "Nickname bytes",
    max_rooms_per_session: "Rooms",
    max_room_name_bytes: "Room name bytes",
    max_msg_body_bytes: "Message bytes",
    rate_limit_msgs_per_minute: "Messages/minute",
  };
  $("group-hub-details").textContent = [
    ...Object.entries(hub?.limits || {}).map(
      ([key, value]) => `${labels[key] || key}: ${value}`,
    ),
    ...(hub?.capabilities?.length
      ? [`Capabilities: ${hub.capabilities.join(", ")}`]
      : []),
  ].join(" · ");
}

function renderRoomDirectory(hub, rooms, matchingRooms, query) {
  if (!matchingRooms.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent =
      query && rooms.length
        ? "No rooms match your search."
        : hub?.phase !== "connected"
          ? "Connect to see this hub’s public rooms."
          : hub?.roomListLoaded
            ? "No public rooms listed."
            : hub?.roomListPending
              ? "Requesting rooms…"
              : "No room list received. You can join a room by name.";
    $("group-rooms").append(empty);
  }
  for (const room of matchingRooms) {
    const row = document.createElement("div");
    row.className = "group-directory-row";
    const info = document.createElement("span");
    info.innerHTML = `<strong>${escapeHTML(room.name)}</strong>${room.topic ? `<small>${escapeHTML(room.topic)}</small>` : ""}`;
    const button = document.createElement("button");
    button.type = "button";
    const joined = hub.rooms.includes(room.name);
    button.textContent = joined ? "Open" : room.keyed ? "Key required" : "Join";
    button.disabled = (!joined && room.keyed) || busy;
    button.onclick = () => {
      selectedRoom = room.name;
      if (joined) {
        directoryVisible = false;
        signature = "";
        renderGroups().catch((e) => showToast(e.message));
      } else {
        (async () => {
          if (hub?.phase !== "connected") {
            if (
              !(await perform("connect", { hub: selectedHub, name: hub.name }))
            )
              return;
            showToast("Connecting to hub. Join the room once connected.");
            return;
          }
          directoryVisible = false;
          await perform("action", {
            hub: selectedHub,
            action: "join",
            room: room.name,
          });
        })();
      }
    };
    row.append(info, button);
    $("group-rooms").append(row);
  }
}

function ensureGroupPanel(pane) {
  if (pane.querySelector("#group-connect")) return;

  pane.innerHTML = `
    <div class="groups-panel">
      <div class="group-heading">
        <button type="button" id="group-show-rooms" aria-label="Show rooms" title="Show rooms">☰</button>
        <h2 id="group-title">Groups</h2>
      </div>
      <details id="group-manage">
        <summary>Hub settings</summary>
        <form id="group-connect" class="group-controls">
          <input id="group-hub" aria-label="RRC hub address"
                 placeholder="RRC hub address" required pattern="[0-9a-f]{32}">
          <button>Connect</button>
          <button type="button" id="group-disconnect">Disconnect</button>
          <button type="button" id="group-forget"
                  title="Stop reconnecting and remove from saved hubs. Keep cached rooms and history.">
            Remove from saved hubs
          </button>
        </form>
        <button type="button" id="group-part">Leave room</button>
        <p id="group-hub-details" class="muted"></p>
      </details>
      <p id="group-status" role="status"></p>
      <form id="group-join" class="group-controls">
        <input id="group-room" aria-label="Room name" placeholder="Room name" required>
        <button>Join room</button>
      </form>
      <section id="group-directory">
        <h3>Public rooms</h3>
        <button type="button" id="group-refresh">Refresh rooms</button>
        <div id="group-rooms"></div>
      </section>
      <details id="group-members" hidden><summary id="group-member-count">Reported members</summary><ul id="group-member-list"></ul></details>
      <div id="group-messages" role="log" aria-label="Room messages"></div>
      <form id="group-send" class="group-controls">
        <input id="group-text" aria-label="Group message" placeholder="Message" title="Use /me for an action or /notice for a notice" required>
        <button>Send</button>
      </form>
    </div>`;
  bindGroupActions();
}

function bindGroupActions() {
  $("group-show-rooms").onclick = () => {
    const body = document.querySelector(".app-body");
    body.classList.remove("mobile-content", "sidebar-collapsed");
  };
  $("group-connect").onsubmit = (e) => {
    e.preventDefault();
    if (busy) return;
    const address = $("group-hub").value.trim();
    if (address !== selectedHub) selectedRoom = null;
    selectedHub = address;
    perform("connect", {
      hub: selectedHub,
      name: model.network.announces.find((a) => a.address === selectedHub)
        ?.display_name,
    });
  };
  $("group-refresh").onclick = () =>
    perform("action", { hub: selectedHub, action: "list" });
  $("group-forget").onclick = async () => {
    if (await perform("action", { hub: selectedHub, action: "forget" })) {
      selectedRoom = null;
      signature = "";
      await renderGroups();
      showToast("Hub removed from saved hubs. History kept.");
    }
  };
  $("group-disconnect").onclick = () =>
    perform("action", { hub: selectedHub, action: "disconnect" });
  $("group-join").onsubmit = (e) => {
    e.preventDefault();
    selectedRoom = $("group-room").value.trim().toLowerCase();
    directoryVisible = false;
    perform("action", {
      hub: selectedHub,
      room: selectedRoom,
      action: "join",
    });
  };
  $("group-part").onclick = () =>
    perform("action", {
      hub: selectedHub,
      room: selectedRoom,
      action: "part",
    });
  $("group-send").onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const input = $("group-text"),
      text = input.value;
    const owner = model.active.id;
    const hub = selectedHub;
    const room = selectedRoom;
    const key = JSON.stringify([owner, hub, room]);
    const sent = await perform("action", {
      hub: selectedHub,
      room: selectedRoom,
      action: "send",
      text,
    });
    // Clear only the submitted draft, even if another room was opened meanwhile.
    if (sent && model.active?.id === owner) roomDrafts.sent(key, text);
  };
}

/** Use an app dialog so the warning works consistently in the Android WebView. */
function confirmRoomFetch(count) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.innerHTML = `<form method="dialog"><h2>Fetch public rooms</h2><p>This contacts ${count} known hubs one at a time using your identity. It can take several minutes, especially over radio.</p><p>You can cancel at any time. Completed results stay saved on this device. No rooms will be joined.</p><div class="dialog-actions"><button value="cancel">Cancel</button><button value="fetch">Fetch rooms</button></div></form>`;
    dialog.addEventListener(
      "close",
      () => {
        const accepted = dialog.returnValue === "fetch";
        dialog.remove();
        resolve(accepted);
      },
      { once: true },
    );
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** Return to a room or hub after choosing it from the narrow-screen list. */
function showGroupContent() {
  document.querySelector(".app-body").classList.add("mobile-content");
}
