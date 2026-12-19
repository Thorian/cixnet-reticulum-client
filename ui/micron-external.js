import { renderMicron, collectMicronFields } from "./micron.js";
import { jumpMicronAnchor } from "./micron-anchors.js";
import { MicronPartials, queueNativeAsset } from "./micron-partials.js";

const root = document.getElementById("page");
const status = document.getElementById("status");
let current,
  partials,
  generation = 0,
  pageVersion = 0;
const blobs = new Set();

async function transfer(url, base, data, signal) {
  const response = await fetch("/_cixnet/page", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, base, data }),
    signal,
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
}

function releaseImages() {
  for (const url of blobs) URL.revokeObjectURL(url);
  blobs.clear();
}

function fileBlob(result) {
  const bytes = Uint8Array.from(atob(result.bytes), (c) => c.charCodeAt(0));
  const prefix = (...values) => values.every((v, i) => bytes[i] === v);
  const text = String.fromCharCode(...bytes.slice(0, 12));
  const type = prefix(137, 80, 78, 71, 13, 10, 26, 10)
    ? "image/png"
    : prefix(255, 216, 255)
      ? "image/jpeg"
      : /^GIF8[79]a/.test(text)
        ? "image/gif"
        : text.startsWith("RIFF") && text.endsWith("WEBP")
          ? "image/webp"
          : "application/octet-stream";
  return new Blob([bytes], { type });
}

function render(element, source, base, depth = 0) {
  renderMicron(
    element,
    source,
    (target, selectors, origin) => {
      if (target.startsWith("p:"))
        return partials.refresh(target.slice(2).split(/[,|]/));
      if (target.startsWith("#"))
        return jumpMicronAnchor(root, target.slice(1), origin);
      if (/^(lxmf|lxm):/i.test(target)) {
        location.href = target;
        return;
      }
      load(target, base, collectMicronFields(root, selectors));
    },
    (target, image) => {
      const version = pageVersion;
      queueNativeAsset(async () => {
        if (!image.isConnected || version !== pageVersion) return;
        try {
          const result = await transfer(target, base);
          if (!result.bytes) throw new Error("Image unavailable");
          const blob = fileBlob(result);
          if (!blob.type.startsWith("image/"))
            throw new Error("Unsupported image format");
          if (!image.isConnected || version !== pageVersion) return;
          const url = URL.createObjectURL(blob);
          blobs.add(url);
          image.src = url;
        } catch (error) {
          image.alt = error.message;
        }
      });
    },
    (block, node) => partials.add(block, node, base, depth),
  );
}

async function load(url, base, data, replace = false) {
  document.dispatchEvent(new CustomEvent("cixnet-activity", { detail: true }));
  const version = ++generation;
  status.hidden = false;
  status.textContent = "Loading page…";
  try {
    const result = await queueNativeAsset(() => transfer(url, base, data));
    if (version !== generation) return;
    if (result.redirect) {
      location.assign(result.redirect);
      return;
    }
    if (typeof result.bytes === "string") {
      const blob = fileBlob(result),
        link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = result.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      status.textContent = "Download ready";
      return;
    }
    pageVersion++;
    partials?.close();
    releaseImages();
    current = result.url;
    partials = new MicronPartials({
      request: (url, base, data, signal) =>
        queueNativeAsset(() => transfer(url, base, data, signal)),
      render,
      visible: () => !document.hidden,
      fields: (selectors) => collectMicronFields(root, selectors),
    });
    render(root, result.source, current);
    const path = current.slice(current.indexOf(":") + 1);
    history[replace ? "replaceState" : "pushState"]({}, "", path);
    const anchor = url.includes("#") ? url.split("#")[1] : data?.var_anchor;
    if (anchor !== undefined) jumpMicronAnchor(root, anchor);
    document.title =
      (root.querySelector("h1,h2,h3")?.textContent || "NomadNet") + " - ciXnet";
    status.hidden = true;
  } catch (error) {
    if (version === generation) status.textContent = error.message;
  } finally {
    document.dispatchEvent(
      new CustomEvent("cixnet-activity", { detail: false }),
    );
  }
}
window.addEventListener("popstate", () =>
  load(location.pathname + location.search + location.hash, null, null, true),
);
window.addEventListener("pagehide", (event) => {
  if (event.persisted) return;
  generation++;
  pageVersion++;
  partials?.close();
  releaseImages();
});
load(location.pathname + location.search + location.hash, null, null, true);
