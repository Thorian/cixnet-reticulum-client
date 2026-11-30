/** Saved public radio advertisements; positions are used locally, never announced. */
import { $, api, model, escapeHTML, showDialog } from "./core.js";
import { stationTransfer } from "./station-transfer.js";
import { stationLocation } from "./station-location.js";

export function initStations({ onProfile } = {}) {
  const dialog = document.createElement("dialog");
  dialog.id = "stations-dialog";
  dialog.innerHTML = `<div class="dialog-top"><h2>Radio stations</h2><button type="button" aria-label="Close">×</button></div>
    <p>Nearby radio profiles to try. An advertisement does not confirm reception or coverage.</p>
    <div class="station-position"><label>Latitude<input id="stations-lat" type="number" min="-90" max="90" step="any"></label>
    <label>Longitude<input id="stations-lon" type="number" min="-180" max="180" step="any"></label>
    <button type="button" id="stations-sort">Sort by distance</button>
    <button type="button" id="stations-locate">Use my location</button>
    </div><p id="stations-location-status" role="status"></p>
    <p class="muted">Position stays on this client. Leave both fields empty to sort by last heard.</p>
    <details><summary>Update station directory</summary><button type="button" id="stations-web">Update over Internet</button>
    <label>Import compiled list<input type="file" id="stations-file" accept=".json,application/json"></label>
    <label>Reticulum file address<input id="stations-url" value="1bedd262220cb020d1f44ebaeb06524c:/file/stations-v1.json" placeholder="destination:/file/stations-v1.json"></label>
    <button type="button" id="stations-radio">Update over Reticulum</button>
    <button type="button" id="stations-cancel" hidden>Cancel update</button>
    <progress id="stations-progress" max="1" hidden aria-label="Station directory download"></progress>
    <p id="stations-transfer-status" role="status"></p>
    <p class="muted">Updates use bandwidth. Reticulum files may be up to 4 MiB; allow time on slow links. No automatic refresh or tuning.</p>
    </details><p id="stations-status" role="status"></p><div id="stations-results"></div>`;
  document.body.append(dialog);
  dialog.querySelector("button").onclick = () => dialog.close();
  let timer;
  let locationRequest;
  let transfer;
  dialog.addEventListener("close", () => {
    clearTimeout(timer);
    transfer?.cancel();
    locationRequest?.cancel();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) locationRequest?.cancel();
  });
  async function render() {
    const lat = $("stations-lat").value.trim();
    const lon = $("stations-lon").value.trim();
    const position =
      lat || lon
        ? {
            latitude: lat ? Number(lat) : null,
            longitude: lon ? Number(lon) : null,
          }
        : {};
    try {
      const result = await api("stations/list", position);
      $("stations-status").textContent =
        `${result.stations.length} stations · ${result.profiles.length} radio profiles. Directory: ${result.compiled_at ? new Date(result.compiled_at * 1000).toLocaleDateString() : "not imported"}. ${result.refresh.phase === "loading" ? "Updating…" : result.refresh.error || ""}`;
      $("stations-results").innerHTML = result.stations.length
        ? `<div class="station-table-scroll"><table class="station-table"><thead><tr><th>Station</th><th>Distance</th><th>MHz / kHz</th><th>SF / CR</th><th>Last heard</th><th>Location</th><th>Radio</th></tr></thead><tbody>${result.stations
            .slice(0, 500)
            .map((s, index) => {
              const lat = Number(s.latitude),
                lon = Number(s.longitude);
              const located =
                s.latitude != null &&
                s.longitude != null &&
                Number.isFinite(lat) &&
                Number.isFinite(lon) &&
                Math.abs(lat) <= 90 &&
                Math.abs(lon) <= 180;
              const maps = located
                ? `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
                : "";
              const nav = located
                ? `geo:${lat},${lon}?q=${lat},${lon}(${encodeURIComponent(s.name)})`
                : "";
              return `<tr><td><strong>${escapeHTML(s.name)}</strong><small>${escapeHTML(s.sources.join(" + "))}</small></td><td>${s.distance_km == null ? "—" : escapeHTML(s.distance_km) + " km"}</td><td>${s.frequency / 1e6} / ${s.bandwidth / 1000}</td><td>SF${s.sf} · 4/${s.cr}</td><td>${escapeHTML(new Date(s.last_seen * 1000).toLocaleDateString())}</td><td>${located ? `<a href="${maps}" target="_blank" rel="noopener noreferrer">Map</a> <a href="${nav}" target="_blank" rel="noopener noreferrer">Navigate</a>` : "—"}</td><td><button type="button" data-radio-profile="${index}">Use</button></td></tr>`;
            })
            .join("")}</tbody></table></div>`
        : "No stations saved yet.";
      $("stations-results")
        .querySelectorAll("[data-radio-profile]")
        .forEach((button) => {
          button.onclick = () =>
            onProfile?.(result.stations[Number(button.dataset.radioProfile)]);
        });
      if (result.stations.length > 500)
        $("stations-results").insertAdjacentText(
          "beforeend",
          "Showing the first 500 stations; use your position to show the closest first.",
        );
      if (result.refresh.phase === "loading" && dialog.open)
        timer = setTimeout(render, 1000);
    } catch (error) {
      $("stations-status").textContent = error.message;
    }
  }
  $("stations-open").onclick = () => {
    showDialog("stations-dialog");
    render();
  };
  $("stations-sort").onclick = render;
  $("stations-locate").onclick = async () => {
    const button = $("stations-locate");
    button.disabled = true;
    $("stations-location-status").textContent = "Getting your location…";
    locationRequest = stationLocation(navigator.geolocation);
    try {
      const position = await locationRequest.promise;
      if (!dialog.open) return;
      $("stations-lat").value = position.latitude;
      $("stations-lon").value = position.longitude;
      $("stations-location-status").textContent =
        `Position accuracy: about ${Math.ceil(position.accuracy)} m. Used locally; not announced.`;
      await render();
    } catch (error) {
      $("stations-location-status").textContent = error.message;
    } finally {
      locationRequest = null;
      button.disabled = false;
    }
  };
  $("stations-web").onclick = async () => {
    try {
      await api("stations/refresh", {});
      await render();
    } catch (error) {
      $("stations-status").textContent = error.message;
    }
  };
  $("stations-file").onchange = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 4 * 1024 * 1024)
        throw new Error("Station list exceeds 4 MiB");
      await api("stations/import", { document: await file.text() });
      await render();
    } catch (error) {
      $("stations-status").textContent = error.message;
    } finally {
      event.target.value = "";
    }
  };
  $("stations-cancel").onclick = () => {
    transfer?.cancel();
    $("stations-cancel").disabled = true;
    $("stations-transfer-status").textContent = "Cancelling update…";
  };
  $("stations-radio").onclick = async () => {
    if (transfer) return;
    const owner = model.active?.id;
    if (!owner) return;
    const button = $("stations-radio");
    const cancel = $("stations-cancel");
    const progress = $("stations-progress");
    const status = $("stations-transfer-status");
    button.disabled = true;
    $("stations-web").disabled = true;
    $("stations-file").disabled = true;
    cancel.hidden = false;
    cancel.disabled = false;
    progress.hidden = false;
    try {
      transfer = stationTransfer(api, {
        owner,
        url: $("stations-url").value,
        isCurrent: () => dialog.open && model.active?.id === owner,
        onProgress(job) {
          const labels = {
            finding_path: "Finding route",
            connecting: "Connecting",
            requesting: "Waiting for directory",
            receiving: "Receiving directory",
            importing: "Saving directory",
          };
          status.textContent = `${labels[job.phase] || job.phase}${job.progress ? ` · ${Math.round(job.progress * 100)}%` : "…"}`;
          if (job.progress > 0) progress.value = job.progress;
          else progress.removeAttribute("value");
          cancel.disabled = job.phase === "importing";
        },
      });
      const result = await transfer.done;
      status.textContent = result.cancelled
        ? "Update cancelled. Saved stations kept."
        : `Directory updated · ${result.imported} stations.`;
      if (dialog.open && model.active?.id === owner) await render();
    } catch (error) {
      status.textContent = `${error.message}. Saved stations kept.`;
    } finally {
      transfer = null;
      button.disabled = false;
      $("stations-web").disabled = false;
      $("stations-file").disabled = false;
      cancel.hidden = true;
      progress.hidden = true;
    }
  };
}
