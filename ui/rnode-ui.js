/** USB RNode drafts share the normal settings save/apply transaction. */
import { $, api, showDialog, showToast } from "./core.js";

export function initRNode({ onSave }) {
  const dialog = document.createElement("dialog");
  dialog.id = "rnode-dialog";
  dialog.innerHTML = `<form id="rnode-form"><div class="dialog-top"><h2>USB RNode</h2><button type="button" data-close aria-label="Close">×</button></div>
    <label>Name<input id="rnode-name" required maxlength="60"></label>
    <label>USB port<input id="rnode-port" list="rnode-ports" placeholder="COM3 or /dev/ttyUSB0" required><datalist id="rnode-ports"></datalist></label>
    <button type="button" id="rnode-refresh">Refresh USB ports</button>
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
  function bandLimits() {
    const [min, max] = { 400: [420, 520], 900: [850, 950], 2400: [2400, 2500] }[
      $("rnode-band").value
    ];
    $("rnode-frequency").min = min;
    $("rnode-frequency").max = max;
  }
  $("rnode-band").onchange = bandLimits;

  async function refresh() {
    const result = await api("radio/ports", {});
    $("rnode-refresh").disabled = !result.supported;
    $("rnode-form").querySelector('[type="submit"]').disabled =
      !result.supported;
    $("rnode-ports").replaceChildren();
    for (const port of result.ports)
      $("rnode-ports").append(new Option(port.description, port.port));
    if (!$("rnode-port").value && result.ports.length === 1)
      $("rnode-port").value = result.ports[0].port;
    if (!result.supported)
      $("rnode-error").textContent =
        "USB RNode support currently requires Windows or Linux.";
  }
  $("rnode-refresh").onclick = () =>
    refresh().catch((error) => showToast(error.message));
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
    $("rnode-options").value = JSON.stringify(item?.options || {}, null, 2);
    const radio = {
      name: "USB RNode",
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
    try {
      await refresh();
    } catch (error) {
      $("rnode-error").textContent = error.message;
    }
    showDialog("rnode-dialog");
  };
}
