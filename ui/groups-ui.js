/** Live RRC rooms use a hub link, independently of the LXMF inbox. */
import { $, api, model, escapeHTML, showToast } from "./core.js";
let selectedHub = null;
let selectedRoom = null;
let currentOwner = null;
let busy = false;
let signature = "";
let renderEpoch = 0;

export function resetGroups() {
  selectedHub = selectedRoom = currentOwner = null;
  signature = "";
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
  list.innerHTML = `<h3 class="browser-list-heading">Group hubs</h3>`;
  const all = new Map(
    discovered.map((h) => [
      h.address,
      {
        address: h.address,
        name: h.display_name || "RRC hub",
        rooms: [],
        phase: "discovered",
      },
    ]),
  );
  for (const hub of result.hubs) all.set(hub.address, hub);
  for (const hub of [...all.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    if (
      !`${hub.name} ${hub.address} ${hub.rooms.join(" ")}`
        .toLowerCase()
        .includes(query)
    )
      continue;
    const button = document.createElement("button");
    button.className = "browser-site entry-group";
    button.classList.toggle("entry-selected", hub.address === selectedHub);
    button.innerHTML = `<strong>${escapeHTML(hub.name)}</strong><small>${escapeHTML(hub.phase.replaceAll("_", " "))}</small>`;
    button.onclick = () => {
      selectedHub = hub.address;
      selectedRoom = hub.rooms[0] || null;
      signature = "";
      renderGroups().catch((e) => showToast(e.message));
    };
    list.append(button);
  }
  if (!all.size)
    list.insertAdjacentHTML(
      "beforeend",
      '<p class="list-empty">Listening for RRC hubs. You can also enter a hub address.</p>',
    );
  const pane = $("groups-detail");
  if (!pane.querySelector("#group-connect")) {
    pane.innerHTML = `<div class="groups-panel"><h2>Groups</h2><p class="muted">RRC relay rooms · compatible with MeshChatX</p>
      <form id="group-connect" class="group-controls"><input id="group-hub" aria-label="RRC hub address" placeholder="RRC hub address" required pattern="[0-9a-f]{32}"><button>Connect</button><button type="button" id="group-disconnect">Disconnect</button></form>
      <p id="group-status" role="status"></p><form id="group-join" class="group-controls"><input id="group-room" aria-label="Room name" placeholder="Room name" required><button>Join room</button><button type="button" id="group-part">Leave room</button></form>
      <div id="group-rooms" class="group-controls"></div><div id="group-messages" role="log" aria-label="Room messages"></div>
      <form id="group-send" class="group-controls"><input id="group-text" aria-label="Group message" placeholder="Message" required><button>Send</button></form></div>`;
    $("group-connect").onsubmit = (e) => {
      e.preventDefault();
      selectedHub = $("group-hub").value.trim();
      perform("connect", {
        hub: selectedHub,
        name: all.get(selectedHub)?.name,
      });
    };
    $("group-disconnect").onclick = () =>
      perform("action", { hub: selectedHub, action: "disconnect" });
    $("group-join").onsubmit = (e) => {
      e.preventDefault();
      selectedRoom = $("group-room").value.trim().toLowerCase();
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
  if (selectedHub && document.activeElement !== $("group-hub"))
    $("group-hub").value = selectedHub;
  $("group-status").textContent = hub
    ? `${hub.name} · ${hub.phase.replaceAll("_", " ")}${hub.error ? " · " + hub.error : ""}`
    : "Choose or connect to a hub";
  $("group-rooms").replaceChildren();
  for (const room of hub?.rooms || []) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = room;
    button.setAttribute("aria-pressed", String(room === selectedRoom));
    button.onclick = () => {
      selectedRoom = room;
      signature = "";
      renderGroups().catch((e) => showToast(e.message));
    };
    $("group-rooms").append(button);
  }
  $("group-send").querySelector("button").disabled =
    !hub?.joined?.includes(selectedRoom) || busy;
  $("group-text").placeholder = selectedRoom
    ? `Message ${selectedRoom}`
    : "Join a room to send";
  const log = $("group-messages"),
    atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  log.innerHTML = result.messages
    .map(
      (m) =>
        `<article class="group-message"><strong>${escapeHTML(m.nick || m.sender.slice(0, 8))}</strong><time>${escapeHTML(new Date(m.received * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))}</time><p>${escapeHTML(m.body)}</p>${m.confirmed === 0 ? `<small class="muted">Awaiting hub confirmation</small>` : ""}</article>`,
    )
    .join("");
  if (atBottom) log.scrollTop = log.scrollHeight;
}
