/** Restore the device's display choice before styles load. No network work here. */
(() => {
  const key = "cixnet.theme";
  const valid = (value) => ["light", "dark", "system"].includes(value);
  const system = window.matchMedia("(prefers-color-scheme: light)");
  let preference = "dark";
  try {
    const saved = localStorage.getItem(key);
    if (valid(saved)) preference = saved;
  } catch {
    /* Storage can be disabled by the browser. */
  }
  function apply() {
    document.documentElement.dataset.themePreference = preference;
    document.documentElement.dataset.theme =
      preference === "system"
        ? system.matches
          ? "light"
          : "dark"
        : preference;
    const control = document.getElementById("theme-mode");
    if (control) control.value = preference;
  }
  apply();
  document.addEventListener("DOMContentLoaded", apply);
  document.addEventListener("change", (event) => {
    if (event.target?.id !== "theme-mode" || !valid(event.target.value)) return;
    preference = event.target.value;
    apply();
    try {
      localStorage.setItem(key, preference);
    } catch {
      /* The choice still applies for this session. */
    }
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== key && event.key !== null) return;
    preference = valid(event.newValue) ? event.newValue : "dark";
    apply();
  });
  system.addEventListener("change", () => {
    if (preference === "system") apply();
  });
})();
