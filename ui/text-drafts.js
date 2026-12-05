/** Text drafts stay in memory and are cleared when the identity is locked. */
export class TextDrafts {
  constructor() {
    this.saved = new Map();
    this.key = null;
    this.input = null;
  }

  select(key, input) {
    if (this.key === key && this.input === input) return;
    if (this.key && this.input) {
      if (this.input.value) this.saved.set(this.key, this.input.value);
      else this.saved.delete(this.key);
    }
    this.key = key;
    this.input = input;
    input.value = this.saved.get(key) || "";
  }

  sent(key, text) {
    if (this.key === key) {
      if (this.input.value === text) this.input.value = "";
    }
    if (this.saved.get(key) === text) this.saved.delete(key);
  }

  remove(key) {
    this.saved.delete(key);
    if (this.key === key && this.input) this.input.value = "";
  }

  clear() {
    this.saved.clear();
    this.key = this.input = null;
  }
}
