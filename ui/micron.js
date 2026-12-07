/** Micron is data, never HTML. Parse to a small tree and build DOM nodes safely.
 * Formatting state deliberately carries between lines, as in regular NomadNet.
 */
export function micronColor(value) {
  if (/^g[0-9]{2}$/.test(value || "")) {
    const shade = Math.round((Number(value.slice(1)) * 255) / 100);
    return `rgb(${shade}, ${shade}, ${shade})`;
  }
  return /^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value || "")
    ? `#${value}`
    : null;
}

/** Parse inline Micron constructs into data tokens rather than remote markup. */
function inline(text, state) {
  const result = [];
  let buffer = "";
  /** Emit accumulated text with a snapshot of the current inline style. */
  const flush = () => {
    if (buffer)
      result.push({ type: "text", text: buffer, style: { ...state.style } });
    buffer = "";
  };
  for (let i = 0; i < text.length; ) {
    if (text[i] === "\\" && i + 1 < text.length) {
      buffer += text[i + 1];
      i += 2;
      continue;
    }
    // Some pages omit the opening backtick on local page/file links.
    // Require an explicit target so ordinary bracketed text stays unchanged.
    const bareLink =
      text[i] === "[" &&
      /^\[[^`\]\n]+`(?::?\/(?:page|file)\/)[^`\]\n]+\]/.test(text.slice(i));
    if (!bareLink && (text[i] !== "`" || i + 1 >= text.length)) {
      buffer += text[i++];
      continue;
    }
    flush();
    const command = bareLink ? "[" : text[i + 1];
    i += bareLink ? 1 : 2;
    const toggle = { "!": "bold", "*": "italic", _: "underline" }[command];
    if (toggle) state.style[toggle] = !state.style[toggle];
    else if (command === "`") {
      state.style = {};
      state.align = "left";
    } else if (["c", "l", "r", "a"].includes(command))
      state.align = { c: "center", l: "left", r: "right", a: "left" }[command];
    else if (command === "f" || command === "b")
      delete state.style[command === "f" ? "fg" : "bg"];
    else if (command === "F" || command === "B") {
      const truecolor = text[i] === "T";
      const count = truecolor ? 6 : 3;
      const value = text.slice(
        i + (truecolor ? 1 : 0),
        i + (truecolor ? 1 : 0) + count,
      );
      const color = micronColor(value);
      if (color) {
        state.style[command === "F" ? "fg" : "bg"] = color;
        i += count + (truecolor ? 1 : 0);
      }
    } else if (command === ":") {
      const match = text.slice(i).match(/^[A-Za-z0-9_-]+/);
      if (match) {
        result.push({ type: "anchor", name: match[0] });
        i += match[0].length;
      }
    } else if (command === "[") {
      const end = text.indexOf("]", i);
      if (end < 0) {
        buffer += "`[";
        continue;
      }
      const parts = text.slice(i, end).split("`");
      const target = parts.length === 1 ? parts[0] : parts[1];
      result.push({
        type: "link",
        label: parts.length === 1 ? target : parts[0] || target,
        target,
        fields: (parts[2] || "").split("|").filter(Boolean),
        style: { ...state.style },
      });
      i = end + 1;
    } else if (command === "<") {
      const middle = text.indexOf("`", i);
      const end = middle < 0 ? -1 : text.indexOf(">", middle + 1);
      if (end < 0) {
        buffer += "`<";
        continue;
      }
      const spec = text.slice(i, middle).split("|");
      const flags = spec.length > 1 ? spec[0] : "";
      const name = spec.length > 1 ? spec[1] : spec[0];
      const dimensions = flags.match(/(\d+)(?:x(\d+))?/);
      result.push({
        type: "field",
        style: { ...state.style },
        kind: flags.includes("^")
          ? "radio"
          : flags.includes("?")
            ? "checkbox"
            : flags.includes("!")
              ? "password"
              : "text",
        name,
        value: text.slice(middle + 1, end),
        choice: spec[2],
        checked: spec[3] === "*",
        width: Math.max(1, Math.min(256, Number(dimensions?.[1] || 24))),
        rows: Math.max(1, Math.min(256, Number(dimensions?.[2] || 1))),
      });
      i = end + 1;
    } else buffer += "`" + command;
  }
  flush();
  if (result.length > 10000)
    throw new Error("This Micron line has too many elements to render.");
  return result;
}

/** Split table cells while respecting inline constructs that contain separators. */
function tableCells(line) {
  const cells = [];
  let cell = "",
    construct = null;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "\\" && i + 1 < line.length) {
      cell += line[i] + line[++i];
      continue;
    }
    if (line[i] === "`" && ["[", "<"].includes(line[i + 1]))
      construct = line[i + 1] === "[" ? "]" : ">";
    if (construct && line[i] === construct) construct = null;
    if (line[i] === "|" && !construct) {
      cells.push(cell.trim());
      cell = "";
    } else cell += line[i];
  }
  cells.push(cell.trim());
  if (!cells[0]) cells.shift();
  if (!cells[cells.length - 1]) cells.pop();
  return cells;
}

/** Parse a bounded Micron document into structured blocks and persistent style state. */
export function parseMicron(source) {
  if (typeof source !== "string" || source.length > 1024 * 1024)
    throw new Error("Micron page exceeds the 1 MiB rendering limit.");
  // Terminal control bytes are not page content. Keep newline and tab.
  source = source
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
  const document = { blocks: [], fg: null, bg: null, foldGlyphs: null };
  const state = { style: {}, align: "left", depth: 0 };
  let literal = null,
    table = null;
  for (let line of source.split("\n")) {
    if (line === "`=") {
      if (literal) literal = null;
      else {
        literal = { type: "pre", text: "", depth: state.depth };
        document.blocks.push(literal);
      }
      continue;
    }
    if (literal) {
      literal.text += (line === "\\`=" ? "`=" : line) + "\n";
      continue;
    }
    if (line.startsWith("#")) {
      const color = line.match(
        /^#!(fg|bg)=([0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?|g[0-9]{2})$/,
      );
      if (color) document[color[1]] = micronColor(color[2]);
      const fold = line.match(/^#!fold\s+(\S+)(?:\s+(\S+))?/);
      if (fold) document.foldGlyphs = [fold[1], fold[2] || fold[1]];
      continue;
    }
    if (/^`t(?:[lcr])?\d*$/.test(line)) {
      if (table) table = null;
      else {
        const options = line.match(/^`t([lcr])?(\d*)$/);
        table = {
          type: "table",
          rows: [],
          depth: state.depth,
          align:
            { l: "left", c: "center", r: "right" }[options[1]] || state.align,
          maxWidth: Math.max(1, Math.min(1000, Number(options[2]) || 100)),
        };
        document.blocks.push(table);
      }
      continue;
    }
    if (table) {
      const cells = tableCells(line);
      if (cells.length && cells.every((cell) => /^:?-{2,}:?$/.test(cell))) {
        table.header = true;
        table.columns = cells.map((cell) =>
          cell.endsWith(":")
            ? cell.startsWith(":")
              ? "center"
              : "right"
            : "left",
        );
        continue;
      }
      table.rows.push(cells.map((cell) => inline(cell, state)));
      continue;
    }
    let escaped = line.startsWith("\\"),
      folded = null;
    if (escaped) {
      line = line.slice(1);
      if (line.startsWith("`") || line.startsWith("\\")) line = "\\" + line;
    }
    if (!escaped && /^`[+-]>/.test(line)) {
      folded = line[1] === "-";
      line = line.slice(2);
    }
    if (!escaped && line.startsWith("<")) {
      state.depth = 0;
      line = line.slice(1);
    }
    const heading =
      !escaped && !line.includes("`<") && line.match(/^(>+)(.*)$/);
    if (!escaped && !heading && line.startsWith(">") && line.includes("`<"))
      line = line.replace(/^>+/, "");
    if (heading) {
      state.depth = Math.min(20, heading[1].length);
      line = heading[2];
    }
    if (heading && !line) continue;
    if (!escaped && line.startsWith("-")) {
      const divider = Array.from(line.trimEnd());
      document.blocks.push({
        type: "rule",
        depth: state.depth,
        marker: divider.length === 2 ? divider[1] : null,
        style: { ...state.style },
      });
      continue;
    }
    if (!escaped && line.startsWith("`(")) {
      const parts = line.slice(2, line.lastIndexOf(")")).split("`");
      if (line.lastIndexOf(")") > 2 && parts.length >= 2) {
        const properties = Object.fromEntries(
          parts.slice(1, -1).map((value) => value.split("=")),
        );
        document.blocks.push({
          type: "image",
          alt: parts[0].trim(),
          target: parts.at(-1).trim(),
          width: properties.w,
          height: properties.h,
          align:
            {
              c: "center",
              l: "left",
              r: "right",
              center: "center",
              left: "left",
              right: "right",
            }[properties.a] || state.align,
          depth: state.depth,
        });
      }
      continue;
    }
    if (!escaped && line.startsWith("`{")) {
      const parts = line.slice(2, line.lastIndexOf("}")).split("`");
      const interval = Number(parts[1]);
      document.blocks.push({
        type: "partial",
        target: parts[0],
        interval: Number.isFinite(interval) && interval >= 1 ? interval : 0,
        fields: (parts[2] || "").split("|").filter(Boolean),
        depth: state.depth,
        align: state.align,
      });
      continue;
    }
    const previousStyle = heading ? { ...state.style } : null;
    const tokens = inline(line, state);
    if (heading) state.style = previousStyle;
    const block = {
      type: heading ? "heading" : "line",
      depth: state.depth,
      align: state.align,
      inlines: tokens,
    };
    if (heading) {
      block.anchor = tokens
        .map((token) => token.text || token.label || "")
        .join("")
        .replace(/[^A-Za-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase();
      block.folded = folded;
    }
    document.blocks.push(block);
    if (document.blocks.length > 10000)
      throw new Error("This page has too many lines to render.");
  }
  return document;
}

/** Apply the supported text-style properties to a locally created element. */
function styleElement(element, style = {}) {
  if (style.bold) element.style.fontWeight = "bold";
  if (style.italic) element.style.fontStyle = "italic";
  if (style.underline) element.style.textDecoration = "underline";
  if (style.fg) element.style.color = style.fg;
  if (style.bg) element.style.backgroundColor = style.bg;
}

/** Create safe DOM nodes for parsed text, links, anchors and form controls. */
function appendTokens(element, tokens, onLink) {
  for (const token of tokens) {
    let node;
    if (token.type === "anchor") {
      node = document.createElement("span");
      node.dataset.micronAnchor = token.name;
    } else if (token.type === "link") {
      if (/^https?:\/\//i.test(token.target)) {
        node = document.createElement("a");
        node.href = token.target;
        node.target = "_blank";
        node.rel = "noopener noreferrer";
      } else {
        node = document.createElement("button");
        node.type = "button";
        node.onclick = () => onLink(token.target, token.fields, node);
      }
      node.textContent = token.label;
      node.className = "micron-link";
    } else if (token.type === "field") {
      node = document.createElement("label");
      const input = document.createElement(
        token.kind === "text" && token.rows > 1 ? "textarea" : "input",
      );
      input.dataset.micronField = token.name;
      input.setAttribute("aria-label", token.name);
      if (input.tagName === "INPUT") input.type = token.kind;
      if (["radio", "checkbox"].includes(token.kind)) {
        input.name = "micron-" + token.name;
        input.value = token.choice || token.value || "1";
        input.checked = token.checked;
        node.append(input, document.createTextNode(token.value));
      } else {
        input.value = token.value;
        input.style.width = `${token.width}ch`;
        input.style.maxWidth = "100%";
        if (input.tagName === "TEXTAREA") input.rows = Math.min(20, token.rows);
        node.append(input);
      }
    } else {
      node = document.createElement("span");
      node.textContent = token.text;
    }
    styleElement(node, token.style);
    element.append(node);
  }
}

/** Keep runs of character artwork together without treating prose as an image. */
export function micronArtBlocks(blocks) {
  const result = [];
  for (const block of blocks) {
    const text = block.inlines?.every((token) =>
      ["text", "link"].includes(token.type),
    )
      ? block.inlines.map((token) => token.text ?? token.label).join("")
      : "";
    const previous = result.at(-1);
    const firstRow =
      previous?.type === "art"
        ? previous.lines[0]
            .map((token) => token.text ?? token.label ?? "")
            .join("")
        : "";
    // Captions and links inside an existing box are rows of the same grid.
    // Treating them as prose gives them extra height and independent wrapping.
    const framedRow =
      /^[║│┃].*[║│┃]$/.test(text) &&
      /^[╔┌┏]/.test(firstRow) &&
      text.length === firstRow.length;
    const ink = text.replace(/\s/g, "");
    const pixels = ink.match(/[\u2500-\u259f\u2800-\u28ff]/g)?.length || 0;
    const boxRow = pixels >= 2 && pixels >= ink.length / 2;
    const asciiRow =
      text.length >= 16 &&
      ink.length >= 6 &&
      /^[_/\\|()[\]`'^~+\-= .,]+$/.test(text);
    const paintedSpace =
      !ink &&
      block.inlines?.some((token) => token.style?.bg) &&
      result.at(-1)?.type === "art";
    if (
      block.type === "line" &&
      (boxRow || asciiRow || paintedSpace || framedRow)
    ) {
      if (
        previous?.type === "art" &&
        previous.depth === block.depth &&
        previous.align === block.align
      )
        previous.lines.push(block.inlines);
      else
        result.push({
          ...block,
          type: "art",
          ascii: asciiRow,
          lines: [block.inlines],
        });
    } else result.push(block);
  }
  return result;
}

const artLayouts = new WeakMap();

/** Scale a complete character grid; line wrapping would destroy its geometry. */
function fitMicronArt(root) {
  const frames = [...root.querySelectorAll(".micron-art")];
  if (!frames.length) return;
  const fit = () => {
    for (const frame of frames) {
      const grid = frame.firstElementChild;
      const width = frame.clientWidth;
      if (!width || !grid.offsetWidth) continue; // Hidden Browse tab: fit on return.
      const scale = Math.min(1, width / grid.offsetWidth);
      grid.style.transform = `scale(${scale})`;
      const height = `${Math.ceil(grid.offsetHeight * scale)}px`;
      if (frame.style.height !== height) frame.style.height = height;
      const remaining = Math.max(0, width - grid.offsetWidth * scale);
      grid.style.marginLeft = `${frame.style.textAlign === "center" ? remaining / 2 : frame.style.textAlign === "right" ? remaining : 0}px`;
    }
  };
  fit();
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(fit);
    for (const frame of frames) {
      observer.observe(frame);
      observer.observe(frame.firstElementChild);
    }
    artLayouts.set(root, observer);
  }
}

/** Release artwork observers before removing a page or an embedded fragment. */
export function disposeMicron(root) {
  if (!root) return;
  for (const element of [root, ...root.querySelectorAll("*")]) {
    artLayouts.get(element)?.disconnect();
    artLayouts.delete(element);
  }
}

/** Render parsed page blocks into the selected document root. */
export function renderMicron(
  root,
  source,
  onLink,
  onImage = null,
  onPartial = null,
) {
  const page = parseMicron(source);
  disposeMicron(root);
  root.replaceChildren();
  root.style.color = page.fg || "";
  root.style.backgroundColor = page.bg || "";
  const folds = [];
  for (const block of micronArtBlocks(page.blocks)) {
    if (block.type === "heading")
      while (folds.length && block.depth <= folds[folds.length - 1].depth)
        folds.pop();
    let parent = folds.length ? folds[folds.length - 1].node : root;
    let element;
    if (block.type === "art") {
      element = document.createElement("div");
      const grid = document.createElement("div");
      grid.className = "micron-art-grid";
      if (block.ascii) grid.classList.add("micron-ascii-grid");
      for (const tokens of block.lines) {
        const row = document.createElement("div");
        appendTokens(row, tokens, onLink);
        // Fallback fonts can give Braille glyphs a different advance than ASCII.
        for (const span of row.querySelectorAll("span")) {
          if (span.children.length || !/[\u2800-\u28ff]/.test(span.textContent))
            continue;
          const parts = span.textContent.split(/([\u2800-\u28ff])/);
          span.replaceChildren();
          for (const part of parts) {
            if (!part) continue;
            if (/^[\u2800-\u28ff]$/.test(part)) {
              const cell = document.createElement("span");
              cell.className = "micron-braille-cell";
              cell.textContent = part;
              span.append(cell);
            } else span.append(document.createTextNode(part));
          }
        }
        grid.append(row);
      }
      element.append(grid);
      parent.append(element);
    } else if (block.type === "partial") {
      element = document.createElement("div");
      element.textContent = "Loading embedded page…";
      parent.append(element);
      if (onPartial) onPartial(block, element);
      else element.textContent = "Embedded page loading is unavailable";
    } else if (block.type === "image") {
      element = document.createElement("div");
      const image = document.createElement("img");
      image.alt = block.alt;
      image.style.maxWidth = "100%";
      image.style.objectFit = "contain";
      for (const dimension of ["width", "height"]) {
        const value = block[dimension];
        if (value === "n") image.style[dimension] = "auto";
        else if (/^[1-9][0-9]{0,3}%$/.test(value || ""))
          image.style[dimension] =
            `${Math.min(100, Number(value.slice(0, -1)))}%`;
        else if (/^[1-9][0-9]{0,3}$/.test(value || ""))
          image.style[dimension] =
            `${value}${dimension === "width" ? "ch" : "em"}`;
      }
      element.append(image);
      parent.append(element);
      if (onImage) onImage(block.target, image);
    } else if (block.type === "heading" && block.folded !== null) {
      const details = document.createElement("details");
      details.open = !block.folded;
      if (page.foldGlyphs) {
        details.classList.add("micron-custom-fold");
        details.style.setProperty(
          "--fold-open",
          JSON.stringify(page.foldGlyphs[0]),
        );
        details.style.setProperty(
          "--fold-closed",
          JSON.stringify(page.foldGlyphs[1]),
        );
      }
      parent.append(details);
      element = document.createElement("summary");
      details.append(element);
      folds.push({ depth: block.depth, node: details });
      appendTokens(element, block.inlines, onLink);
    } else if (block.type === "rule" && block.marker) {
      element = document.createElement("div");
      element.className = "micron-character-rule";
      element.setAttribute("role", "separator");
      styleElement(element, block.style);
      element.textContent = block.marker.repeat(512);
      parent.append(element);
    } else if (block.type === "table") {
      element = document.createElement("table");
      element.style.maxWidth = `${block.maxWidth}ch`;
      element.style.width = "100%";
      element.style.tableLayout = "fixed";
      if (block.align === "center") element.style.marginInline = "auto";
      else if (block.align === "right") element.style.marginLeft = "auto";
      block.rows.forEach((row, index) => {
        const tr = document.createElement("tr");
        row.forEach((tokens, column) => {
          const td = document.createElement(
            block.header && index === 0 ? "th" : "td",
          );
          td.style.textAlign = block.columns?.[column] || "left";
          appendTokens(td, tokens, onLink);
          tr.append(td);
        });
        element.append(tr);
      });
      parent.append(element);
    } else {
      element = document.createElement(
        block.type === "pre"
          ? "pre"
          : block.type === "rule"
            ? "hr"
            : block.type === "heading"
              ? `h${Math.max(1, Math.min(6, block.depth))}`
              : "div",
      );
      if (block.inlines) appendTokens(element, block.inlines, onLink);
      else if (block.text) element.textContent = block.text;
      parent.append(element);
    }
    if (block.type === "rule") styleElement(element, block.style);
    element.classList.add("micron-" + block.type);
    element.style.textAlign = block.align || "left";
    element.style.marginInline = `${Math.max(0, block.depth - 1) * 2}ch`;
    if (block.type === "table") {
      if (block.align === "center") element.style.marginInline = "auto";
      else if (block.align === "right") element.style.marginLeft = "auto";
    }
    if (block.anchor) element.dataset.micronAnchor = block.anchor;
  }
  fitMicronArt(root);
}

/** Collect only the form fields requested by the parsed link selectors. */
export function collectMicronFields(root, selectors) {
  const data = Object.create(null);
  for (const entry of selectors) {
    const split = entry.indexOf("=");
    if (split > 0)
      data["var_" + entry.slice(0, split)] = entry.slice(split + 1);
  }
  for (const input of root.querySelectorAll("[data-micron-field]")) {
    const name = input.dataset.micronField;
    if (!selectors.includes("*") && !selectors.includes(name)) continue;
    if (["checkbox", "radio"].includes(input.type) && !input.checked) continue;
    const key = "field_" + name;
    data[key] =
      input.type === "checkbox" && data[key]
        ? data[key] + "," + input.value
        : input.value;
  }
  return data;
}
