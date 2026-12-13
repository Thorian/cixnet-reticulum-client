/** Report actual use, rather than treating background polling as activity. */
export function initUserActivity(document, report, now = () => Date.now()) {
  let lastSent = -Infinity;
  const touch = (force = false) => {
    if (document.hidden || (!force && now() - lastSent < 30000)) return;
    lastSent = now();
    Promise.resolve(report()).catch(() => {
      lastSent = -Infinity;
    });
  };
  for (const event of ["pointerdown", "keydown", "wheel", "touchstart"])
    document.addEventListener(event, () => touch(), { passive: true });
  document.addEventListener("visibilitychange", () => touch(true));
  touch(true);
}
