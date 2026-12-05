/** Suggested profiles and actual radio reception are shown separately. */
export function automaticLoRaText(state) {
  if (!state?.enabled) return state?.error || "Automatic LoRa is off";
  if (state.error) return state.error;
  const station = state.candidate;
  if (!station) return "Preparing nearby radio profiles…";
  const profile = `${station.frequency / 1e6} MHz · ${station.bandwidth / 1000} kHz · SF${station.sf} · 4/${station.cr}`;
  if (state.heard)
    return `${state.online ? "Traffic heard" : "Radio offline; last heard"}: ${state.heard.name} · ${profile} · ${new Date(state.heard.received * 1000).toLocaleTimeString()}`;
  if (state.phase === "waiting")
    return `Using suggested profile: ${station.name} · ${profile}. No traffic confirmed; retrying nearby profiles later.`;
  return `Trying ${state.attempt}/${state.total}: ${station.name} · ${profile}. Listening for Reticulum traffic…`;
}

export function renderAutomaticLoRa(state) {
  const status = document.getElementById("lora-automatic-status");
  if (status)
    status.textContent = [automaticLoRaText(state), state?.locationError]
      .filter(Boolean)
      .join(" · ");
  const stop = document.getElementById("lora-automatic-stop");
  if (stop) stop.hidden = !state?.enabled;
}
