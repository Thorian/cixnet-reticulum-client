/** Cache drafts while composing; an optional store preserves them across restarts. */
export class TextDrafts {
  constructor(store = null) {
    this.store = store;
    this.pending = Promise.resolve();
    this.timer = null;
    this.changed = () => {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.flush(), 400);
    };
    this.saved = new Map();
    this.unsaved = new Map();
    this.revision = 0;
    this.key = null;
    this.input = null;
  }

  select(key, input) {
    if (this.key === key && this.input === input) return;
    this.flush();
    this.input?.removeEventListener?.("input", this.changed);
    const revision = ++this.revision;
    this.key = key;
    this.input = input;
    input.value = key ? this.saved.get(key) || "" : "";
    input.addEventListener?.("input", this.changed);
    if (key && this.store && !this.saved.has(key) && !this.unsaved.has(key)) {
      const initial = input.value;
      this.pending
        .then(() => this.store.load(key))
        .then((text) => {
          if (
            revision !== this.revision ||
            this.input !== input ||
            input.value !== initial
          )
            return;
          this.saved.set(key, text);
          input.value = text;
          if (typeof Event !== "undefined" && input.dispatchEvent)
            input.dispatchEvent(new Event("input"));
        })
        .catch((error) => {
          if (revision === this.revision) this.store.error(error);
        });
    }
  }

  write(key, text) {
    if (text) this.saved.set(key, text);
    else this.saved.delete(key);
    if (this.key === key) this.revision++;
    if (!this.store) return;
    const change = { text, failed: false };
    this.unsaved.set(key, change);
    this.pending = this.pending.then(async () => {
      try {
        await this.store.save(key, text);
        if (this.unsaved.get(key) === change) this.unsaved.delete(key);
      } catch (error) {
        change.failed = true;
        this.store.error(error);
      }
    });
  }

  flush() {
    clearTimeout(this.timer);
    if (
      this.key &&
      this.input &&
      this.input.value !== (this.saved.get(this.key) || "")
    )
      this.write(this.key, this.input.value);
    for (const [key, change] of this.unsaved) {
      if (change.failed) this.write(key, change.text);
    }
    return this.pending;
  }

  sent(key, text) {
    if (this.key === key) {
      if (this.input.value === text) this.input.value = "";
      this.write(key, this.input.value);
      return;
    }
    if (this.saved.get(key) === text) this.write(key, "");
  }

  remove(key) {
    this.write(key, "");
    if (this.key === key && this.input) this.input.value = "";
  }

  clear() {
    this.flush();
    this.input?.removeEventListener?.("input", this.changed);
    this.revision++;
    this.unsaved.clear();
    this.saved.clear();
    this.key = this.input = null;
  }
}
