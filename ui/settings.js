import { initRNode } from "./rnode-ui.js";
import { refreshProtection } from "./protection-ui.js";
import { initStations } from "./stations-ui.js";
/** Apply validated LAN/TCP settings without changing identity fields. */
import { $, model, api, escapeHTML, showDialog, showToast } from "./core.js";

let interfaceDrafts = [];
let editingIndex = null;
let openRNode;
const LINK_NAMES = {
  TCPClientInterface: "TCP connection",
  TCPServerInterface: "TCP listener",
  BackboneInterface: "Backbone",
  AutoInterface: "LAN discovery",
  UDPInterface: "UDP",
  SerialInterface: "Serial",
  KISSInterface: "KISS",
  AX25KISSInterface: "AX.25 KISS",
};

/** Render editable network drafts alongside their currently applied interface state. */
function renderInterfaces() {
  $("interface-list").replaceChildren();
  $("radio-interface-list").replaceChildren();
  interfaceDrafts.forEach((item, index) => {
    /** Build controls and status text for one editable interface draft. */

    const row = document.createElement("div");
    row.className = "interface-row";
    const radio = item.type === "RNodeInterface";
    const socket = [
      "TCPClientInterface",
      "TCPServerInterface",
      "BackboneInterface",
    ].includes(item.type);
    const enabled = item.enabled ?? Boolean(item.host);
    const live = model.network.interfaces.find(
      (entry) =>
        entry.name.includes(`[ciXnet ${item.name}/`) ||
        entry.name.includes(`[ciXnet ${item.name}]`),
    );
    const saved = model.settings.interfaces.some(
      (entry) => JSON.stringify(entry) === JSON.stringify(item),
    );
    const status = !saved
      ? "Pending save"
      : !enabled
        ? "Disabled"
        : live?.online
          ? item.type === "TCPServerInterface"
            ? "Listening"
            : "Connected"
          : "Connecting / retrying";
    row.innerHTML = `<span>${escapeHTML(item.name)}<small>${socket ? `${escapeHTML(LINK_NAMES[item.type] || item.type)} / ${escapeHTML(item.host || "No host")} : ${item.port || "—"} · ${status}` : radio ? `${item.transport === "ble" ? "Bluetooth LE" : item.transport === "classic" ? "Bluetooth Classic" : "USB"} / ${escapeHTML(item.serialPort)} · ${item.frequency / 1e6} MHz · SF${item.sf} · ${status}${item.receiveOnly ? " · receive only" : ""}` : `${escapeHTML(LINK_NAMES[item.type] || item.type)} · ${status}`}</small></span>`;
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = enabled;
    toggle.setAttribute("aria-label", `Enable ${item.name}`);
    toggle.onchange = () => {
      item.enabled = toggle.checked;
      renderInterfaces();
    };
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Edit";
    edit.onclick = () => {
      if (radio) {
        openRNode(item, index);
        return;
      }
      $("interface-type").closest("details").open = true;
      editingIndex = index;
      $("interface-type").value = item.type;
      $("interface-options").value = JSON.stringify(
        item.options || {},
        null,
        2,
      );
      $("interface-name").value = item.name;
      $("interface-host").value = item.host || "";
      $("interface-port").value = item.port || 4242;
      $("interface-add").textContent = "Update";
      $("interface-type").onchange();
      $("interface-name").focus();
    };
    row.append(toggle, edit);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.onclick = () => {
      interfaceDrafts.splice(index, 1);
      editingIndex = null;
      $("interface-add").textContent = "Add";
      renderInterfaces();
    };
    row.append(remove);
    $(radio ? "radio-interface-list" : "interface-list").append(row);
  });
  if (!$("radio-interface-list").childElementCount) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No radio added yet. You can use ciXnet without one.";
    $("radio-interface-list").append(empty);
  }
}

/** Populate the settings dialog from the current saved configuration. */
function openSettings() {
  $("theme-mode").value =
    document.documentElement.dataset.themePreference || "dark";
  $("check-updates").checked = model.settings.checkUpdates !== false;
  $("local-discovery").checked = model.settings.localDiscovery;
  const discovery = model.settings.discoverySchedule || {};
  $("discovery-mode").value = discovery.mode || "automatic";
  $("discovery-window").value = discovery.scanMinutes || 5;
  $("discovery-retry").value = discovery.retryMinutes || 60;
  $("transport-enabled").checked = model.settings.transportEnabled || false;
  $("local-options").value = JSON.stringify(
    model.settings.localOptions || {},
    null,
    2,
  );
  $("fallback").checked = model.settings.fallback;
  $("fallback-host").value = model.settings.fallbackHost || "gw.cixnet.org";
  $("fallback-port").value = model.settings.fallbackPort || 4242;
  const gateway = model.network.gateway;
  $("fallback-status").textContent = gateway
    ? `${gateway.host}:${gateway.port} · ${gateway.phase.replaceAll("_", " ")}`
    : "Automatic gateway";
  $("media").value = model.settings.media;
  $("announce-minutes").value = model.settings.announceMinutes;
  $("propagation-servers").value = (
    model.settings.propagationServers || []
  ).join("\n");
  $("delivery-mode").value = model.settings.deliveryMode || "auto";
  $("mailbox-check-minutes").value = model.settings.mailboxCheckMinutes ?? 5;
  $("propagation-discovered").replaceChildren(
    new Option("Discovered relays…", ""),
  );
  for (const entry of model.network.announces.filter(
    (item) => item.kind === "relay",
  )) {
    $("propagation-discovered").add(
      new Option(
        `${entry.display_name || "Relay"} · ${entry.address.slice(0, 8)}…`,
        entry.address,
      ),
    );
  }
  $("propagation-status").textContent =
    "Save changes before checking mailboxes. Automatic checks visit each configured relay.";
  // Cancel must not mutate the saved list through a shared array reference.
  interfaceDrafts = structuredClone(model.settings.interfaces);
  editingIndex = null;
  $("interface-type").value = "TCPClientInterface";
  $("interface-type").onchange();
  $("interface-options").value = "";
  $("interface-add").textContent = "Add";
  $("settings-error").textContent = "";
  renderInterfaces();
  $("settings-dialog").unsavedState = () => interfaceDrafts;
  showDialog("settings-dialog");
  refreshProtection().catch((error) => showToast(error.message));
}

/** Validate the submitted settings and apply them through the local API. */
async function saveSettings(event) {
  event.preventDefault();
  let localOptions;
  try {
    localOptions = JSON.parse($("local-options").value || "{}");
  } catch {
    $("settings-error").textContent =
      "LAN discovery options must be valid JSON.";
    return;
  }
  const settings = {
    localOptions,
    discoverySchedule: {
      mode: $("discovery-mode").value,
      scanMinutes: Number($("discovery-window").value),
      retryMinutes: Number($("discovery-retry").value),
    },
    checkUpdates: $("check-updates").checked,
    transportEnabled: $("transport-enabled").checked,
    localDiscovery: $("local-discovery").checked,
    fallback: $("fallback").checked,
    fallbackHost: $("fallback-host").value.trim(),
    fallbackPort: Number($("fallback-port").value),
    media: $("media").value,
    announceMinutes: Number($("announce-minutes").value),
    interfaces: interfaceDrafts,
    propagationServers: $("propagation-servers")
      .value.split(/[\s,;]+/)
      .filter(Boolean),
    deliveryMode: $("delivery-mode").value,
    mailboxCheckMinutes: Number($("mailbox-check-minutes").value),
  };
  try {
    const result = await api("settings", settings);
    model.settings = structuredClone(settings);
    $("settings-dialog").close();
    showToast(
      result.restartRequired
        ? "Interfaces applied; restart ciXnet to change transport forwarding"
        : "Settings saved and interfaces applied",
    );
  } catch (error) {
    $("settings-error").textContent = error.message;
  }
}

/** Bind network, relay, identity and announce controls in the settings dialog. */
export function initSettings({ onManageIdentity }) {
  $("discovery-scan").onclick = async () => {
    try {
      await api("settings/discovery/scan", {});
      showToast("Local discovery scan requested");
    } catch (error) {
      showToast(error.message);
    }
  };
  const tabs = [...document.querySelectorAll("[data-settings-tab]")];
  const sectionScroll = new Map();
  function selectTab(tab, focus = false) {
    const content = $("settings-form").querySelector(".settings-content");
    const previous = tabs.find(
      (item) => item.getAttribute("aria-selected") === "true",
    );
    if (previous) sectionScroll.set(previous.id, content.scrollTop);
    for (const item of tabs) {
      const selected = item === tab;
      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;
      $(item.getAttribute("aria-controls")).hidden = !selected;
    }
    if (focus) tab.focus();
    content.scrollTop = sectionScroll.get(tab.id) || 0;
  }
  tabs.forEach((tab, index) => {
    tab.onclick = () => selectTab(tab);
    tab.onkeydown = (event) => {
      let next;
      if (event.key === "ArrowDown") next = (index + 1) % tabs.length;
      if (event.key === "ArrowUp")
        next = (index + tabs.length - 1) % tabs.length;
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = tabs.length - 1;
      if (next !== undefined) {
        event.preventDefault();
        selectTab(tabs[next], true);
      }
    };
  });
  // Reveal a field before the browser focuses a validation error in another tab.
  $("settings-form").addEventListener(
    "invalid",
    (event) => {
      const panel = event.target.closest('[role="tabpanel"]');
      if (panel) selectTab($(panel.getAttribute("aria-labelledby")));
      for (
        let parent = event.target.parentElement;
        parent;
        parent = parent.parentElement
      ) {
        if (parent.tagName === "DETAILS") parent.open = true;
      }
    },
    true,
  );

  openRNode = initRNode({
    onSave: (item, index) => {
      if (index === null) interfaceDrafts.push(item);
      else interfaceDrafts[index] = item;
      renderInterfaces();
    },
  });
  $("interface-type").onchange = () => {
    const type = $("interface-type").value;
    const socket = [
      "TCPClientInterface",
      "TCPServerInterface",
      "BackboneInterface",
    ].includes(type);
    $("interface-host").hidden = !socket;
    $("interface-port").hidden = !socket;
    $("interface-host").placeholder =
      type === "TCPServerInterface"
        ? "Listen address (0.0.0.0 for all IPv4)"
        : "Hostname or IP";
    if (type === "TCPServerInterface" && !$("interface-host").value)
      $("interface-host").value = "0.0.0.0";
  };
  $("rnode-add").onclick = () => openRNode();
  initStations({
    onProfile: (station) => {
      const index = interfaceDrafts.findIndex(
        (item) => item.type === "RNodeInterface",
      );
      return openRNode(
        index < 0 ? null : interfaceDrafts[index],
        index < 0 ? null : index,
        station,
      );
    },
  });
  /** Add the selected announced relay to the editable server list. */
  $("propagation-add").onclick = () => {
    const address = $("propagation-discovered").value;
    if (!address) return;
    const entries = $("propagation-servers")
      .value.split(/[\s,;]+/)
      .filter(Boolean);
    if (!entries.includes(address)) entries.push(address);
    $("propagation-servers").value = entries.join("\n");
  };
  /** Request a mailbox check for the explicitly selected identity. */
  $("propagation-sync").onclick = async () => {
    try {
      if (!model.active) throw new Error("Select an identity first");
      await api("messaging/sync", { owner: model.active.id });
      $("propagation-status").textContent =
        "Checking configured relay mailboxes…";
    } catch (error) {
      $("propagation-status").textContent = error.message;
    }
  };
  /** Ask the receiver to announce identities immediately. */
  $("announce-now").onclick = async () => {
    try {
      await api("identities/announce", {});
      showToast("Identity announces requested");
    } catch (error) {
      $("settings-error").textContent = error.message;
    }
  };
  $("settings-open").onclick = openSettings;
  $("mobile-settings-open").onclick = openSettings;
  $("settings-form").onsubmit = saveSettings;
  /** Leave settings and edit the active identity's metadata. */
  $("settings-identity").onclick = () => {
    $("settings-dialog").close();
    onManageIdentity(model.active);
  };
  /** Validate and add or replace the interface currently being edited. */
  $("interface-add").onclick = () => {
    const name = $("interface-name").value.trim();
    if (!name) return $("interface-name").focus();
    const type = $("interface-type").value;
    const socket = [
      "TCPClientInterface",
      "TCPServerInterface",
      "BackboneInterface",
    ].includes(type);
    const host = $("interface-host").value.trim();
    const port = Number($("interface-port").value);
    if (
      socket &&
      (!host || !Number.isInteger(port) || port < 1 || port > 65535)
    ) {
      $("settings-error").textContent =
        "Enter a host and TCP port from 1 to 65535.";
      return;
    }
    let options;
    try {
      options = JSON.parse($("interface-options").value || "{}");
      if (!options || Array.isArray(options) || typeof options !== "object")
        throw new Error();
    } catch {
      $("settings-error").textContent =
        "Advanced options must be a JSON object.";
      return;
    }
    const item = {
      name,
      type,
      options,
      host,
      port,
      enabled: true,
    };
    if (editingIndex === null) interfaceDrafts.push(item);
    else interfaceDrafts[editingIndex] = item;
    editingIndex = null;
    $("interface-add").textContent = "Add";
    $("interface-name").value = "";
    $("interface-host").value = "";
    $("interface-port").value = "4242";
    $("interface-options").value = "";
    $("settings-error").textContent = "";
    renderInterfaces();
  };
}
