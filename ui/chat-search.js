import { $, model, api } from "./core.js";

/** Search the open conversation and highlight the selected result. */
export function chatSearch(owner, peer, load) {
  const bar = $("chat-search"),
    field = $("chat-search-text"),
    count = $("chat-search-count");
  let matches = [],
    index = -1,
    version = 0,
    timer;
  let limited = false;
  const current = () =>
    model.active?.id === owner &&
    model.conversation === peer &&
    $("chat-search") === bar;
  const buttons = [$("chat-search-prev"), $("chat-search-next")];

  function highlight() {
    const box = $("chat-messages");
    if (!current() || !box) return;
    const term = bar.hidden ? "" : field.value.trim();
    highlightRows(box, term, bar.hidden ? null : matches[index]?.id);
  }

  function status(text) {
    count.textContent = text;
    buttons.forEach((button) => (button.disabled = !matches.length));
  }

  async function jump(next) {
    if (!matches.length || !current()) return;
    index = (next + matches.length) % matches.length;
    const id = matches[index].id,
      request = version;
    status(`${index + 1} of ${matches.length}${limited ? "+" : ""}`);
    buttons.forEach((button) => (button.disabled = true));
    try {
      await load(id);
      if (!current() || request !== version) return;
      highlight();
      [...$("chat-messages").children]
        .find((row) => row.dataset.messageId === id)
        ?.scrollIntoView({ block: "center" });
    } catch (error) {
      if (current() && request === version) status(error.message);
    } finally {
      if (current() && request === version)
        buttons.forEach((button) => (button.disabled = !matches.length));
    }
  }

  field.oninput = () => {
    clearTimeout(timer);
    const request = ++version,
      query = field.value.trim();
    matches = [];
    index = -1;
    highlight();
    status(query ? "Searching…" : "");
    if (!query) return;
    timer = setTimeout(async () => {
      try {
        const result = await api("messaging/search", { owner, peer, query });
        if (!current() || request !== version) return;
        matches = result.matches;
        limited = result.limited;
        if (matches.length) jump(0);
        else status("No matches");
      } catch (error) {
        if (current() && request === version) status(error.message);
      }
    }, 250);
  };
  buttons[0].onclick = () => jump(index + 1);
  buttons[1].onclick = () => jump(index - 1);
  const close = () => {
    clearTimeout(timer);
    version++;
    bar.hidden = true;
    matches = [];
    index = -1;
    field.value = "";
    status("");
    highlight();
    $("message-body")?.focus();
  };
  $("chat-search-close").onclick = close;
  bindSearchKeys(field, buttons, close);
  status("");
  return {
    open() {
      bar.hidden = false;
      field.focus();
    },
    highlight,
  };
}

function bindSearchKeys(field, buttons, close) {
  field.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Enter") {
      event.preventDefault();
      const button = buttons[event.shiftKey ? 1 : 0];
      if (!button.disabled) button.onclick();
    }
  };
}

function highlightRows(box, term, selectedId) {
  for (const row of box.querySelectorAll("[data-message-id]")) {
    const text = row.querySelector(":scope > p");
    if (!text) continue;
    row.classList.toggle(
      "chat-search-current",
      row.dataset.messageId === selectedId,
    );
    if (
      text.dataset.searchTerm === term ||
      (!term && !text.querySelector("mark"))
    )
      continue;
    text.dataset.searchTerm = term;
    const content = text.textContent;
    text.replaceChildren();
    let offset = 0,
      position;
    const folded = content.toLocaleLowerCase(),
      query = term.toLocaleLowerCase();
    while (query && (position = folded.indexOf(query, offset)) !== -1) {
      text.append(document.createTextNode(content.slice(offset, position)));
      const mark = document.createElement("mark");
      mark.textContent = content.slice(position, position + term.length);
      text.append(mark);
      offset = position + term.length;
    }
    text.append(document.createTextNode(content.slice(offset)));
  }
}
