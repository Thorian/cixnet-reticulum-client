/** In-page navigation never starts a network request. */
export function jumpMicronAnchor(root, anchor, origin = null) {
  try {
    anchor = decodeURIComponent(anchor);
  } catch {
    /* Invalid percent escapes are literal anchors. */
  }
  let target = [...root.querySelectorAll("[data-micron-anchor]")].find(
    (item) => item.dataset.micronAnchor === anchor,
  );
  if (!anchor)
    target = [...root.querySelectorAll("h1,h2,h3,h4,h5,h6,summary")].find(
      (heading) =>
        origin
          ? !!(origin.compareDocumentPosition(heading) & 4)
          : heading.getBoundingClientRect().top >
            root.getBoundingClientRect().top,
    );
  if (target) {
    let fold = target.closest("details");
    while (fold) {
      fold.open = true;
      fold = fold.parentElement?.closest("details");
    }
    target.scrollIntoView({ block: "start" });
  }
}
