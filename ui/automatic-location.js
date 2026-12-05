/** The browser refreshes location only when no native receiver tracker is available. */
export function automaticLocation({
  locate,
  send,
  hidden,
  schedule = setTimeout,
  cancel = clearTimeout,
}) {
  let state, timer, request;
  let due = Date.now() + 60000;
  const eligible = () => state?.enabled && !state.nativeLocation && !hidden();
  async function refresh() {
    timer = null;
    if (!eligible()) return;
    due = Date.now() + 60000;
    try {
      request = locate();
      const position = await request.promise;
      if (eligible()) await send(position);
    } catch {
      // Keep the current radio profile when a location fix is unavailable.
    } finally {
      request = null;
      sync(state);
    }
  }
  function sync(next) {
    state = next;
    if (!eligible()) {
      cancel(timer);
      timer = null;
      request?.cancel();
    } else if (!timer && !request) {
      timer = schedule(refresh, Math.max(0, due - Date.now()));
    }
  }
  return sync;
}
