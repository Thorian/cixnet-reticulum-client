/** Download a station directory without importing partial or cancelled transfers. */
export function stationTransfer(
  api,
  {
    owner,
    url,
    onProgress,
    isCurrent = () => true,
    wait = () => new Promise((resolve) => setTimeout(resolve, 500)),
  },
) {
  let job;
  let cancelled = false;
  let cancelRequest;
  function cancel() {
    cancelled = true;
    if (job && !cancelRequest) {
      cancelRequest = api("browser/cancel", { owner, id: job.id });
      // The polling request will report any transport failure; cancellation must
      // also be safe when called from a dialog-close event with no awaiter.
      cancelRequest.catch(() => {});
    }
  }
  function stopped() {
    if (!isCurrent()) cancel();
    return cancelled;
  }
  const done = (async () => {
    onProgress({ phase: "finding_path", progress: 0 });
    try {
      job = await api("browser/open", {
        owner,
        url,
        max_bytes: 4 * 1024 * 1024,
      });
      if (stopped()) {
        cancel();
        return { cancelled: true };
      }
      while (!["done", "error", "cancelled"].includes(job.phase)) {
        onProgress(job);
        await wait();
        if (stopped()) return { cancelled: true };
        job = await api("browser/status", { owner, id: job.id });
        if (stopped()) return { cancelled: true };
      }
      if (job.phase === "cancelled") return { cancelled: true };
      if (job.phase !== "done")
        throw new Error(job.error || "Station transfer failed");
      onProgress({ phase: "importing", progress: 1 });
      const result = await api("stations/from-download", { owner, id: job.id });
      return { cancelled: false, ...result };
    } catch (error) {
      if (cancelled) return { cancelled: true };
      throw error;
    }
  })();
  return { done, cancel };
}
