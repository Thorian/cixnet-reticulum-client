let assetQueue = Promise.resolve();

/** Images and partials share the receiver's single request slot per identity. */
export function queueNativeAsset(operation) {
  const result = assetQueue.catch(() => {}).then(operation);
  assetQueue = result;
  return result;
}

/** Sequential embedded-page requests with page-scoped cancellation. */
export class MicronPartials {
  constructor({ request, render, visible, fields, changed = () => {} }) {
    Object.assign(this, { request, render, visible, fields, changed });
    this.entries = [];
    this.closed = false;
    this.running = false;
    this.resume = () => this.sync();
    document.addEventListener("visibilitychange", this.resume);
    document.addEventListener("cixnet-tab-change", this.resume);
  }

  add(block, element, base, depth = 0) {
    this.entries = this.entries.filter((entry) => entry.element.isConnected);
    if (depth >= 4 || this.entries.length >= 32) {
      element.textContent = "Embedded page limit reached";
      return;
    }
    const id = block.fields.find((field) => field.startsWith("pid="))?.slice(4);
    this.entries.push({ block, element, base, depth, id, due: Date.now() });
    this.sync();
  }

  refresh(ids) {
    for (const entry of this.entries) {
      if (ids.includes(entry.id)) {
        entry.due = Date.now();
        entry.revision = (entry.revision || 0) + 1;
      }
    }
    this.sync();
  }

  sync() {
    clearTimeout(this.timer);
    if (this.closed || !this.visible()) {
      this.abort?.abort();
      return;
    }
    if (!this.running) this.pump();
  }

  async pump() {
    if (this.closed || this.running || !this.visible()) return;
    this.entries = this.entries.filter((entry) => entry.element.isConnected);
    const entry = this.entries
      .filter((item) => Number.isFinite(item.due))
      .sort((a, b) => a.due - b.due)[0];
    if (!entry) return;
    if (entry.due > Date.now()) {
      this.timer = setTimeout(() => this.pump(), entry.due - Date.now());
      return;
    }
    this.running = true;
    const revision = entry.revision;
    const abort = new AbortController();
    this.abort = abort;
    try {
      const result = await this.request(
        entry.block.target,
        entry.base,
        this.fields(entry.block.fields),
        abort.signal,
      );
      if (abort.signal.aborted || this.closed || !entry.element.isConnected)
        return;
      this.render(entry.element, result.source, result.url, entry.depth + 1);
      this.changed();
      if (entry.revision === revision)
        entry.due = entry.block.interval
          ? Date.now() + entry.block.interval * 1000
          : Infinity;
    } catch (error) {
      if (!abort.signal.aborted && entry.element.isConnected) {
        entry.element.textContent = "Embedded page: " + error.message;
        if (entry.revision === revision)
          entry.due = entry.block.interval
            ? Date.now() + entry.block.interval * 1000
            : Infinity;
      }
    } finally {
      this.running = false;
      this.abort = null;
      this.sync();
    }
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
    this.abort?.abort();
    this.entries = [];
    document.removeEventListener("visibilitychange", this.resume);
    document.removeEventListener("cixnet-tab-change", this.resume);
  }
}

/** Reuse native browser jobs so embedded pages keep normal request limits. */
export async function requestPartial(
  api,
  owner,
  identify,
  url,
  base,
  data,
  signal,
) {
  if (signal.aborted) throw new Error("Cancelled");
  const job = await api("browser/open", { owner, identify, url, base, data });
  const cancel = () =>
    api("browser/cancel", { owner, id: job.id }).catch(() => {});
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const deadline = Date.now() + 130000;
    while (!signal.aborted && Date.now() < deadline) {
      const result = await api("browser/status", { owner, id: job.id });
      if (result.phase === "done") {
        if (
          result.frame ||
          result.download ||
          typeof result.source !== "string"
        )
          throw new Error("Expected a Micron page");
        return result;
      }
      if (["error", "cancelled"].includes(result.phase))
        throw new Error(result.error || "Cancelled");
      await new Promise((resolve) => {
        const done = () => {
          clearTimeout(timer);
          signal.removeEventListener("abort", done);
          resolve();
        };
        const timer = setTimeout(done, 700);
        signal.addEventListener("abort", done, { once: true });
        if (signal.aborted) done();
      });
    }
    throw new Error(signal.aborted ? "Cancelled" : "Embedded page timed out");
  } finally {
    signal.removeEventListener("abort", cancel);
    await cancel();
  }
}
