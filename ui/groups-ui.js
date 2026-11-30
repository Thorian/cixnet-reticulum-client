import { groupMessage, latestNotices } from "./group-message.js";
/** Live RRC rooms use a hub link, independently of the LXMF inbox. */
import { $, api, model, escapeHTML, showToast } from "./core.js";
import {
  publicRooms,
  directoryNotice,
  roomMatches,
  hubMatches,
} from "./group-directory.js";
const expandedHubs = new Map();
let selectedHub = null;
let selectedRoom = null;
let currentOwner = null;
let busy = false;
let signature = "";
let renderEpoch = 0;

export function resetGroups() {
  selectedHub = selectedRoom = currentOwner = null;
  signature = "";
  expandedHubs.clear();
  $("groups-detail").replaceChildren();
}

async function perform(path, body) {
  if (busy || !model.active) return;
  busy = true;
  const owner = model.active.id;
  $("groups-detail").setAttribute("aria-busy", "true");
  try {
    await api("groups/" + path, { owner, ...body });
    if (model.active?.id !== owner) return;
    signature = "";
    await renderGroups();
    return true;
  } catch (error) {
    showToast(error.message);
  } finally {
    busy = false;
    $("groups-detail").removeAttribute("aria-busy");
  }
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
  });
  if (
    model.active?.id !== owner ||
    model.tab !== "groups" ||
    epoch !== renderEpoch
  )
    return;
  const query = $("search").value.trim().toLowerCase();
  const discovered = model.network.announces.filter((a) => a.kind === "group");
  const next = JSON.stringify([
    result,
    discovered,
    selectedHub,
    selectedRoom,
    query,
    busy,
  ]);
  if (next === signature) return;
  signature = next;
  const list = $("list-content");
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
      hubs: [...all.values()].map((h) => ({
        address: h.address,
        name: h.name,
      })),
    });
  };
  fetchBar.append(fetchButton);
  const progress = document.createElement("small");
  progress.setAttribute("role", "status");
  const job = result.fetch;
  progress.textContent = job
    ? `${job.completed}/${job.total} · ${job.succeeded} fetched · ${job.failed} unavailable${job.current ? ` · ${job.current}` : job.cancelled ? " · Cancelled" : job.running ? "" : " · Finished"}${job.error ? ` · ${job.error}` : ""}`
    : "Room lists are saved on this device.";
  fetchBar.append(progress);
  list.append(fetchBar);
  const ordered = [...all.values()].sort(
    (a, b) =>
      Number(saved.has(b.address)) - Number(saved.has(a.address)) ||
      Number(b.phase === "connected") - Number(a.phase === "connected") ||
      a.name.localeCompare(b.name),
  );
  let section = null;
  for (const hub of ordered) {
    if (!hubMatches(hub, query)) continue;
    const hubNameMatches = `${hub.name} ${hub.address}`
      .toLowerCase()
      .includes(query);
    const heading = saved.has(hub.address) ? "Your hubs & rooms" : "Other hubs";
    if (section !== heading) {
      section = heading;
      const title = document.createElement("h3");
      title.className = "browser-list-heading";
      title.textContent = heading;
      list.append(title);
    }
    const button = document.createElement("button");
    button.className = "browser-site entry-group";
    button.classList.toggle("entry-selected", hub.address === selectedHub);
    button.innerHTML = `<strong>${escapeHTML(hub.name)}</strong>${hub.phase === "available" ? "" : `<small>${escapeHTML(hub.phase.replaceAll("_", " "))}</small>`}`;
    button.onclick = () => {
      selectedHub = hub.address;
      selectedRoom = null;
      if ($("group-directory")) $("group-directory").open = true;
      signature = "";
      renderGroups().catch((e) => showToast(e.message));
    };
    list.append(button);
    for (const room of new Set(hub.rooms)) {
      if (
        query &&
        !hubNameMatches &&
        !roomMatches(
          publicRooms(hub.availableRooms).find((r) => r.name === room) || {
            name: room,
          },
          query,
        )
      )
        continue;
      const entry = document.createElement("button");
      entry.className = "browser-site group-room";
      entry.classList.toggle(
        "entry-selected",
        hub.address === selectedHub && room === selectedRoom,
      );
      entry.textContent = room.startsWith("#") ? room : `# ${room}`;
      entry.title = hub.joined?.includes(room)
        ? "Joined"
        : "Rejoins when connected";
      entry.onclick = () => {
        selectedHub = hub.address;
        selectedRoom = room;
        if ($("group-directory")) $("group-directory").open = false;
        signature = "";
        renderGroups().catch((e) => showToast(e.message));
      };
      list.append(entry);
    }
    const unjoined = publicRooms(hub.availableRooms).filter(
      (room) =>
        !hub.rooms.includes(room.name) &&
        (!query || hubNameMatches || roomMatches(room, query)),
    );
    if (unjoined.length) {
      const rooms = document.createElement("details");
      rooms.className = "group-public-list";
      rooms.open =
        !!query || (expandedHubs.get(hub.address) ?? unjoined.length <= 8);
      const summary = document.createElement("summary");
      summary.textContent = `Public rooms (${unjoined.length})`;
      rooms.append(summary);
      rooms.ontoggle = () => {
        if (!query && rooms.isConnected)
          expandedHubs.set(hub.address, rooms.open);
      };
      for (const room of unjoined) {
        const entry = document.createElement("button");
        entry.className = "browser-site group-room group-room-unjoined";
        entry.textContent = room.name.startsWith("#")
          ? room.name
          : `# ${room.name}`;
        entry.title = room.topic || "Public room";
        entry.onclick = () => {
          selectedHub = hub.address;
          selectedRoom = null;
          if ($("group-directory")) $("group-directory").open = true;
          signature = "";
          renderGroups().catch((e) => showToast(e.message));
        };
        rooms.append(entry);
      }
      list.append(rooms);
    }
  }
  if (!all.size)
    list.insertAdjacentHTML(
      "beforeend",
      '<p class="list-empty">Listening for RRC hubs. You can also enter a hub address.</p>',
    );
  const pane = $("groups-detail");
  if (!pane.querySelector("#group-connect")) {
    pane.innerHTML = `<div class="groups-panel"><h2 id="group-title">Groups</h2>
      <form id="group-connect" class="group-controls"><input id="group-hub" aria-label="RRC hub address" placeholder="RRC hub address" required pattern="[0-9a-f]{32}"><button>Connect</button><button type="button" id="group-disconnect">Disconnect</button><button type="button" id="group-forget" title="Stop reconnecting and remove from saved hubs. Keep cached rooms and history.">Remove from saved hubs</button></form>
      <p id="group-status" role="status"></p><form id="group-join" class="group-controls"><input id="group-room" aria-label="Room name" placeholder="Room name" required><button>Join room</button><button type="button" id="group-part">Leave room</button></form>
      <details id="group-directory" open><summary>Public rooms</summary><button type="button" id="group-refresh">Refresh rooms</button><div id="group-rooms"></div></details><div id="group-messages" role="log" aria-label="Room messages"></div>
      <form id="group-send" class="group-controls"><input id="group-text" aria-label="Group message" placeholder="Message" required><button>Send</button></form></div>`;
    $("group-connect").onsubmit = (e) => {
      e.preventDefault();
      selectedHub = $("group-hub").value.trim();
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
      $("group-directory").open = false;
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
      const sent = await perform("action", {
        hub: selectedHub,
        room: selectedRoom,
        action: "send",
        text,
      });
      // Keep the draft on failure; the hub echo provides delivery confirmation.
      if (sent && input.value === text) input.value = "";
    };
  }
  const hub = all.get(selectedHub);
  $("group-forget").hidden = !saved.has(selectedHub);
  $("group-forget").disabled = busy;
  if (selectedHub && document.activeElement !== $("group-hub"))
    $("group-hub").value = selectedHub;
  $("group-status").textContent = hub
    ? `${hub.name} · ${hub.phase.replaceAll("_", " ")}${hub.roomListChecked ? ` · Rooms checked ${new Date(hub.roomListChecked * 1000).toLocaleString()}` : ""}${hub.error ? " · " + hub.error : ""}`
    : "Choose or connect to a hub";
  $("group-rooms").replaceChildren();
  $("group-refresh").disabled =
    hub?.phase !== "connected" || busy || hub?.roomListPending;
  const rooms = publicRooms(hub?.availableRooms);
  const matchingRooms = rooms.filter(
    (room) =>
      !query ||
      `${hub?.name} ${hub?.address}`.toLowerCase().includes(query) ||
      roomMatches(room, query),
  );
  $("group-title").textContent = selectedRoom
    ? `# ${selectedRoom}`
    : hub?.name || "Groups";
  $("group-messages").hidden = !selectedRoom;
  $("group-send").hidden = !selectedRoom;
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
        signature = "";
        renderGroups().catch((e) => showToast(e.message));
      } else {
        $("group-directory").open = false;
        (async () => {
          if (hub?.phase !== "connected") {
            await perform("connect", { hub: selectedHub, name: hub.name });
            showToast("Connecting to hub. Join the room once connected.");
            return;
          }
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
  $("group-send").querySelector("button").disabled =
    !hub?.joined?.includes(selectedRoom) || busy;
  $("group-text").placeholder = selectedRoom
    ? `Message ${selectedRoom}`
    : "Join a room to send";
  const log = $("group-messages"),
    atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  log.innerHTML = latestNotices(result.messages)
    .filter((message) => !directoryNotice(message, rooms))
    .map(groupMessage)
    .join("");
  if (atBottom) log.scrollTop = log.scrollHeight;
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
