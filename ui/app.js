import { readView, saveView } from "./resume-state.js";
import { refreshContactUnread, showContactUnread } from "./contact-unread.js";
import { clearAttachmentPreviews } from "./attachments-ui.js";
import { initUpdates, renderUpdate } from "./updates-ui.js";
import { initDialogs } from "./dialogs.js";
import {
  renderGroups,
  resetGroups,
  leaveGroups,
  refreshGroupUnread,
} from "./groups-ui.js";
/** Application entry point: explicit navigation, startup, and one polling loop.
 * Feature modules export functions instead of replacing each other's functions.
 */
import { $, model, api, showDialog, showToast } from "./core.js";
import { initUserActivity } from "./user-activity.js";
import { initDownloads } from "./downloads.js";
import { loadIcons } from "./icons.js";
import { initPairing } from "./pairing-ui.js";
import { initAbout } from "./about-ui.js";
import { ensureIdentityUnlocked, initProtection } from "./protection-ui.js";
import {
  initIdentities,
  renderProfiles,
  syncIdentityUI,
  openIdentityManager,
} from "./identity-ui.js";
import {
  initMessaging,
  clearMessageDraft,
  activateMessaging,
  refreshHistory,
  renderConversations,
  renderMessages,
  showCompose,
  openConversation,
} from "./messaging-ui.js";
import {
  initBrowser,
  renderBrowse,
  renderDNS,
  renderBrowseNodes,
  resetBrowser,
  openBrowserURL,
} from "./browser-ui.js";
import {
  refreshNetwork,
  initAnnounces,
  renderAnnounces,
  updateAnnounceTimes,
  openContactAnnounce,
} from "./network-ui.js";
import { initSettings } from "./settings.js";
import {
  renderWelcome,
  renderAnnounceWelcome,
  updateWelcomeStatus,
} from "./shell.js";

let lastPollError = "";
let pollTimer;
let pollRunning = false;
let announceClock;

function syncAnnounceClock() {
  clearInterval(announceClock);
  if (!document.hidden && model.tab === "announces") {
    updateAnnounceTimes();
    announceClock = setInterval(updateAnnounceTimes, 1000);
  }
}

/** Switch views without removing the browser's live document from the DOM. */
function showTab(tab) {
  if (model.tab !== tab) clearAttachmentPreviews();
  if (model.tab === "groups" && tab !== "groups") leaveGroups();
  model.tab = tab;
  document.dispatchEvent(new Event("cixnet-tab-change"));
  syncAnnounceClock();
  $("detail").classList.toggle("hidden", ["browse", "groups"].includes(tab));
  $("browse-detail").classList.toggle("hidden", tab !== "browse");
  $("groups-detail").classList.toggle("hidden", tab !== "groups");
  model.conversation = null;
  $("search").value = "";
  document
    .querySelectorAll("[data-tab]")
    .forEach((button) =>
      button.classList.toggle("active", button.dataset.tab === tab),
    );
  $("list-title").textContent = {
    contacts: "Messages",
    browse: "Browse",
    announces: "Announces",
    groups: "Groups",
  }[tab];
  $("compose").classList.toggle("hidden", tab !== "contacts");
  $("search").placeholder = {
    contacts: "Search contacts and messages",
    browse: "Search services",
    announces: "Filter announces",
    groups: "Search hubs and rooms",
  }[tab];
  $("search").setAttribute("aria-label", $("search").placeholder);
  document
    .querySelector(".app-body")
    .classList.toggle("mobile-content", ["browse", "groups"].includes(tab));
  if (tab === "contacts") {
    renderWelcome(showCompose);
    renderConversations();
  } else if (tab === "browse") {
    renderBrowse();
  } else if (tab === "groups") {
    renderGroups().catch((error) => showToast(error.message));
  } else {
    renderAnnounceWelcome();
    renderAnnounces();
  }
}

function clearIdentityState() {
  model.messages = [];
  model.pinnedContacts = [];
  model.blockedContacts = [];
  model.chatPreferences = {};
  showContactUnread();
  model.appearances = {};
  model.peerNames = {};
  model.draftPeer = null;
  model.ownAddress = null;
}

/** Activate one profile and discard the previous identity's visible history. */
async function selectIdentity(profile) {
  try {
    await ensureIdentityUnlocked(profile);
  } catch (error) {
    showToast(error.message);
    return;
  }
  model.active = profile;
  clearIdentityState();
  $("identity-screen").classList.add("hidden");
  $("client").classList.remove("hidden");
  syncIdentityUI();
  showTab("contacts");
  try {
    await activateMessaging(profile);
    if (model.active !== profile) return;
    await refreshHistory();
    if (model.active !== profile) return;
    renderConversations();
    const notification = (
      new URLSearchParams(location.hash.slice(1)).get("message") || ""
    ).match(/^([0-9a-f]{32}):([0-9a-f]{32})$/);
    if (notification && notification[1] === profile.id) {
      openConversation(notification[2]);
      history.replaceState(
        null,
        "",
        location.pathname +
          (model.accessKey ? "#client=" + model.accessKey : ""),
      );
    }
  } catch (error) {
    showToast(`Messaging: ${error.message}`);
  }
}

/** Schedule the next poll only after this one ends. Slow links must not produce
 * overlapping requests or duplicate timers after identity switches.
 */
async function poll() {
  if (pollRunning || document.hidden) return;
  pollRunning = true;
  clearTimeout(pollTimer);
  try {
    await refreshNetwork();
    renderUpdate(model.network.updates);
    if (model.active) {
      const owner = model.active.id;
      const protection = await api("identity/protection/status", { owner });
      if (model.active?.id !== owner) return;
      if (protection.locked) {
        await $("identity-switch").onclick();
        return;
      }
      const settingsOpen = $("settings-dialog").open;
      const historyVisible =
        (model.tab === "contacts" && !settingsOpen) ||
        (settingsOpen && !$("settings-panel-messages").hidden);
      if (historyVisible) await refreshHistory();
      else await refreshContactUnread();
      if (model.active?.id !== owner) return;
      if (model.tab !== "groups") await refreshGroupUnread();
      if (model.active?.id !== owner) return;
      if (model.tab === "contacts") {
        renderConversations();
        renderMessages();
        updateWelcomeStatus();
      } else if (model.tab === "announces") renderAnnounces();
      else if (model.tab === "browse") renderBrowseNodes();
      else if (model.tab === "groups") await renderGroups();
    }
    lastPollError = "";
  } catch (error) {
    $("connection-open").textContent = "Core unavailable";
    document.querySelector(".sidebar-footer").textContent =
      "Cannot reach the local client process";
    if (model.active && lastPollError !== error.message)
      showToast(error.message);
    lastPollError = error.message;
  } finally {
    pollRunning = false;
    if (!document.hidden) pollTimer = setTimeout(poll, 2000);
  }
}

/** Initialize feature modules and restore the receiver's current client state. */
async function start() {
  initDialogs();
  initUpdates();
  initDownloads();
  initAbout();
  initProtection();
  bindNotificationLinks();
  bindNavigation();
  bindIdentitySwitch();
  try {
    const state = await api("state");
    model.token = state.token;
    model.profiles = state.profiles;
    model.settings = state.settings;
    model.pairedPhone = state.paired_phone || null;
    if (model.pairedPhone) {
      for (const id of ["create-open", "import-open"]) {
        $(id).disabled = true;
        $(id).title = "Create or import identities on the phone";
      }
    }
    initPairing();
    await loadIcons();
    renderProfiles();
    if (
      /Android/.test(navigator.userAgent) &&
      !new URLSearchParams(location.hash.slice(1)).has("message")
    ) {
      const saved = readView(localStorage);
      const profile = model.profiles.find((item) => item.id === saved?.owner);
      if (profile) {
        await selectIdentity(profile);
        if (model.active?.id === profile.id) {
          showTab(saved.tab);
          if (saved.tab === "contacts" && saved.peer)
            openConversation(saved.peer);
        }
      }
    }
    initUserActivity(document, () => api("activity", {}));
    poll();
  } catch (error) {
    $("profiles").textContent = `Could not start the client: ${error.message}`;
    $("create-open").disabled = true;
    $("import-open").disabled = true;
  }
}

function bindNotificationLinks() {
  window.addEventListener("hashchange", async () => {
    const notification = (
      new URLSearchParams(location.hash.slice(1)).get("message") || ""
    ).match(/^([0-9a-f]{32}):([0-9a-f]{32})$/);
    if (!notification || !model.active) return;
    if (model.active.id === notification[1]) {
      showTab("contacts");
      openConversation(notification[2]);
      history.replaceState(
        null,
        "",
        location.pathname +
          (model.accessKey ? "#client=" + model.accessKey : ""),
      );
    } else {
      await $("identity-switch").onclick();
      showToast("Select the identity for this message");
    }
  });
}

function bindNavigation() {
  initIdentities({ onSelect: selectIdentity });
  initMessaging({
    onBack: () => showTab("contacts"),
  });
  document.addEventListener("cixnet-back", (event) => {
    if (model.tab === "contacts" && model.conversation) {
      event.preventDefault();
      showTab("contacts");
    }
  });
  const onMessage = (address) => {
    showTab("contacts");
    openConversation(address);
  };
  initBrowser({ onMessage });
  initAnnounces({
    onMessage,
    onDNS: (address) => {
      showTab("browse");
      renderDNS(address);
    },
  });
  document.addEventListener("cixnet-open-contact", (event) => {
    const owner = model.active?.id;
    showTab("announces");
    openContactAnnounce(event.detail, () => {
      if (model.active?.id === owner) onMessage(event.detail);
    });
  });
  document.addEventListener("cixnet-open-node", (event) => {
    showTab("browse");
    openBrowserURL(
      event.detail.startsWith("nomadpl://")
        ? event.detail
        : `${event.detail}:/page/index.mu`,
    );
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && /Android/.test(navigator.userAgent))
      saveView(localStorage, model);
    clearTimeout(pollTimer);
    syncAnnounceClock();
    if (!document.hidden) poll();
  });
  initSettings({ onManageIdentity: openIdentityManager });
  document.addEventListener("click", (event) => {
    const close = event.target.closest("[data-close]");
    if (close) close.closest("dialog").close();
  });
  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.onclick = () => showTab(button.dataset.tab);
  });
  $("connection-open").onclick = () => showDialog("connection-dialog");

  $("search").oninput = () => {
    if (model.tab === "contacts") renderConversations();
    else if (model.tab === "announces") renderAnnounces();
    else if (model.tab === "browse") renderBrowseNodes();
    else if (model.tab === "groups")
      renderGroups().catch((error) => showToast(error.message));
  };
}

function bindIdentitySwitch() {
  $("identity-switch").onclick = async () => {
    try {
      localStorage.removeItem("cixnet-mobile-view");
    } catch {}
    if (model.active) {
      try {
        const { flushDrafts } = await import("./saved-drafts.js");
        await flushDrafts();
        await api("identity/lock", { owner: model.active.id });
      } catch (error) {
        showToast(error.message);
        return;
      }
    }
    document
      .querySelectorAll("dialog[open]")
      .forEach((dialog) => dialog.close());
    resetBrowser();
    resetGroups();
    clearMessageDraft();
    model.active = null;
    model.conversation = null;
    clearIdentityState();
    $("detail").replaceChildren();
    $("list-content").replaceChildren();
    $("client").classList.add("hidden");
    $("identity-screen").classList.remove("hidden");
    document.title = "ciXnet · Client";
    try {
      const state = await api("state");
      model.profiles = state.profiles;
      renderProfiles();
    } catch (error) {
      showToast(error.message);
    }
  };
}

start().catch((error) => {
  $("profiles").textContent =
    `Could not initialize the interface: ${error.message}`;
  $("create-open").disabled = true;
  $("import-open").disabled = true;
});
