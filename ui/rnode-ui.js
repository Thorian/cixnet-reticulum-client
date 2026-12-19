/** RNode drafts share the normal settings save/apply transaction. */
import { $, api, showDialog, showToast } from "./core.js";

export function initRNode({ onSave }) {
  const dialog = document.createElement("dialog");
  dialog.id = "rnode-dialog";
  dialog.innerHTML = `<form id="rnode-form"><div class="dialog-top"><h2>RNode</h2><button type="button" data-close aria-label="Close">×</button></div>
    <label>Name<input id="rnode-name" required maxlength="60"></label>
    <label>Connection<select id="rnode-transport"><option value="usb">USB</option><option value="ble">Bluetooth LE</option><option value="classic">Bluetooth Classic</option></select></label>
    <label><span id="rnode-port-label">USB port</span><input id="rnode-port" list="rnode-ports" placeholder="COM3 or /dev/ttyUSB0" required><datalist id="rnode-ports"></datalist></label>
    <button type="button" id="rnode-refresh">Refresh USB ports</button>
    <p id="rnode-bluetooth-status" role="status"></p>
    <label>Hardware band<select id="rnode-band"><option value="900">850–950 MHz</option><option value="400">420–520 MHz</option><option value="2400">2.4–2.5 GHz</option></select></label>
    <div class="station-position"><label>Frequency (MHz)<input id="rnode-frequency" type="number" step="0.000001" required></label>
    <label>Bandwidth<select id="rnode-bandwidth">${[7800, 10400, 15600, 20800, 31250, 41700, 62500, 125000, 250000, 500000].map((b) => `<option value="${b}">${b / 1000} kHz</option>`).join("")}</select></label></div>
    <div class="station-position"><label>Spreading factor<input id="rnode-sf" type="number" min="5" max="12" required></label>
    <label>Coding rate<select id="rnode-cr">${[5, 6, 7, 8].map((c) => `<option value="${c}">4/${c}</option>`).join("")}</select></label>
    <label>TX power (dBm)<input id="rnode-power" type="number" min="0" max="22" required></label></div>
    <label class="toggle"><span>Receive only</span><input id="rnode-receive" type="checkbox"></label>
    <details><summary>Advanced radio options</summary><label>Reticulum fields (JSON)<textarea id="rnode-options" rows="4" spellcheck="false"></textarea></label></details>
    <p id="rnode-profile" class="muted"></p><p class="muted">Save this draft, then save Settings to apply it. Frequency must match the radio’s hardware band.</p>
    <p id="rnode-error" role="alert" class="error"></p><button type="submit" class="primary">Save radio settings</button></form>`;
  document.body.append(dialog);
  let editing = null;
  $("rnode-band").onchange = bandLimits;
  const refresh = bindRadioDevices(dialog);
  $("rnode-form").onsubmit = (event) => {
    event.preventDefault();
    let options;
    try {
      options = JSON.parse($("rnode-options").value || "{}");
    } catch {
      $("rnode-error").textContent = "Advanced options must be valid JSON.";
      return;
    }
    const item = {
      options,
      name: $("rnode-name").value.trim(),
      type: "RNodeInterface",
      enabled: true,
      serialPort: $("rnode-port").value.trim(),
      transport: $("rnode-transport").value,
      band: $("rnode-band").value,
      frequency: Math.round(Number($("rnode-frequency").value) * 1e6),
      bandwidth: Number($("rnode-bandwidth").value),
      sf: Number($("rnode-sf").value),
      cr: Number($("rnode-cr").value),
      txpower: Number($("rnode-power").value),
      receiveOnly: $("rnode-receive").checked,
    };
    onSave(item, editing);
    dialog.close();
    showToast("Radio draft saved; save Settings to apply it");
  };
  return async function open(item = null, index = null, station = null) {
    editing = index;
    populateRadio(item, station);
    showDialog("rnode-dialog");
    try {
      await refresh();
    } catch (error) {
      $("rnode-error").textContent = error.message;
    }
  };
}

function bandLimits() {
  const [min, max] = { 400: [420, 520], 900: [850, 950], 2400: [2400, 2500] }[
    $("rnode-band").value
  ];
  $("rnode-frequency").min = min;
  $("rnode-frequency").max = max;
}
function connectionControls() {
  const bluetooth = $("rnode-transport").value !== "usb";
  $("rnode-port-label").textContent = bluetooth
    ? "Bluetooth device address"
    : "USB port";
  $("rnode-port").placeholder = bluetooth
    ? "AA:BB:CC:DD:EE:FF"
    : "COM3 or /dev/ttyUSB0";
  $("rnode-refresh").textContent = bluetooth
    ? "Scan for RNodes"
    : "Refresh USB ports";
}

function bindRadioDevices(dialog) {
  let revision = 0;
  let timer;
  let waitingForBluetooth = false;
  let permissionDeadline = 0;
  let radioDevices = [];
  dialog.addEventListener("close", () => {
    revision++;
    clearTimeout(timer);
    waitingForBluetooth = false;
  });
  async function refresh(scan = false) {
    const request = ++revision;
    clearTimeout(timer);
    const selectedTransport = $("rnode-transport").value;
    const bluetooth = selectedTransport !== "usb";
    const result = await api(
      bluetooth ? "radio/bluetooth" : "radio/ports",
      bluetooth ? { scan } : {},
    );
    if (
      request !== revision ||
      !dialog.open ||
      $("rnode-transport").value !== selectedTransport
    )
      return;
    if (!bluetooth && !result.supported) {
      const available = await api("radio/bluetooth", {});
      if (request !== revision || !dialog.open) return;
      if (available.supported) {
        $("rnode-transport").value = "ble";
        $("rnode-port").value = "";
        connectionControls();
        return refresh();
      }
    }
    $("rnode-form").querySelector('[type="submit"]').disabled =
      !result.supported;
    $("rnode-ports").replaceChildren();
    radioDevices = result.devices || [];
    for (const device of bluetooth ? radioDevices : result.ports || [])
      $("rnode-ports").append(
        new Option(
          bluetooth
            ? `${device.name} · ${device.transport === "ble" ? "BLE" : "Classic"}`
            : device.description,
          bluetooth ? device.address : device.port,
        ),
      );
    if (bluetooth) {
      if (scan && (!result.permitted || !result.enabled)) {
        waitingForBluetooth = true;
        permissionDeadline = Date.now() + 45000;
      }
      $("rnode-bluetooth-status").textContent = !result.supported
        ? "Bluetooth RNodes currently require Android."
        : !result.permitted
          ? "Allow Bluetooth access when prompted."
          : !result.enabled
            ? "Turn Bluetooth on when prompted."
            : result.error ||
              (result.scanning
                ? "Scanning… choose a radio address from the list."
                : "Choose a paired or discovered radio, or enter its address.");
      if (waitingForBluetooth && Date.now() > permissionDeadline)
        waitingForBluetooth = false;
      if (waitingForBluetooth && result.permitted && result.enabled) {
        waitingForBluetooth = false;
        return refresh(true);
      }
      if (result.scanning || waitingForBluetooth)
        timer = setTimeout(
          () =>
            refresh().catch((error) => {
              $("rnode-error").textContent = error.message;
            }),
          1000,
        );
    } else {
      $("rnode-bluetooth-status").textContent = "";
      if (!$("rnode-port").value && result.ports?.length === 1)
        $("rnode-port").value = result.ports[0].port;
    }
  }
  $("rnode-transport").onchange = () => {
    $("rnode-port").value = "";
    connectionControls();
    refresh().catch((error) => showToast(error.message));
  };
  $("rnode-port").oninput = () => {
    const device = radioDevices.find(
      (device) =>
        device.address.toLowerCase() === $("rnode-port").value.toLowerCase(),
    );
    if (device) $("rnode-transport").value = device.transport;
  };
  $("rnode-refresh").onclick = () =>
    refresh(true).catch((error) => showToast(error.message));
  return refresh;
}

function populateRadio(item, station) {
  $("rnode-options").value = JSON.stringify(item?.options || {}, null, 2);
  const radio = {
    name: "RNode",
    transport: "usb",
    serialPort: "",
    band: "900",
    frequency: 915000000,
    bandwidth: 500000,
    sf: 10,
    cr: 5,
    txpower: 0,
    receiveOnly: false,
    ...item,
  };
  if (station)
    for (const key of ["frequency", "bandwidth", "sf", "cr"])
      radio[key] = station[key];
  for (const [id, key] of [
    ["name", "name"],
    ["transport", "transport"],
    ["port", "serialPort"],
    ["band", "band"],
    ["bandwidth", "bandwidth"],
    ["sf", "sf"],
    ["cr", "cr"],
    ["power", "txpower"],
  ])
    $("rnode-" + id).value = radio[key];
  $("rnode-frequency").value = radio.frequency / 1e6;
  bandLimits();
  $("rnode-receive").checked = radio.receiveOnly;
  $("rnode-profile").textContent = station
    ? "Profile from " + station.name
    : "";
  $("rnode-error").textContent = "";
  connectionControls();
}
