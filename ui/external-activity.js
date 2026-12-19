/** Activity feedback for isolated external-browser pages. */
(() => {
  const bar = createActivityBar();
  let requests = 0,
    navigating = false;
  const render = () => {
    bar.hidden = !navigating && requests === 0;
  };
  const begin = () => {
    requests++;
    render();
  };
  const end = () => {
    requests = Math.max(0, requests - 1);
    render();
  };
  const reset = () => {
    navigating = false;
    render();
  };
  document.addEventListener("cixnet-activity", (event) =>
    event.detail ? begin() : end(),
  );
  window.addEventListener("pageshow", reset);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") reset();
  });
  document.addEventListener("click", (event) => {
    const link = event.target.closest?.("a[href]");
    if (
      !link ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      link.hasAttribute("download") ||
      (link.target && link.target !== "_self")
    )
      return;
    const url = new URL(link.href, location.href);
    if (
      !/^https?:$/.test(url.protocol) ||
      /\.(apk|zip|pdf|epub|gz|tgz|7z)(?:$)/i.test(url.pathname)
    )
      return;
    if (
      url.origin === location.origin &&
      url.pathname === location.pathname &&
      url.search === location.search &&
      url.hash
    )
      return;
    queueMicrotask(() => {
      if (!event.defaultPrevented) {
        navigating = true;
        render();
      }
    });
  });
  document.addEventListener("submit", (event) => {
    if (
      (event.target.target && event.target.target !== "_self") ||
      event.target.method === "dialog"
    )
      return;
    queueMicrotask(() => {
      if (!event.defaultPrevented) {
        navigating = true;
        render();
      }
    });
  });
  watchRequests(begin, end);

  function createActivityBar() {
    const bar = document.createElement("div");
    bar.setAttribute("role", "status");
    bar.setAttribute("aria-live", "polite");
    bar.textContent = "Loading…";
    bar.hidden = true;
    Object.assign(bar.style, {
      position: "fixed",
      top: "0",
      left: "0",
      right: "0",
      zIndex: "2147483647",
      borderTop: "3px solid #49b778",
      padding: "6px 12px",
      background: "#14231f",
      color: "#effaf4",
      font: "13px system-ui,sans-serif",
      textAlign: "right",
      boxShadow: "0 2px 8px #0004",
      pointerEvents: "none",
    });
    document.body.append(bar);
    return bar;
  }

  function watchRequests(begin, end) {
    const fetch = window.fetch;
    window.fetch = function (...args) {
      begin();
      try {
        return Promise.resolve(fetch.apply(this, args)).finally(end);
      } catch (error) {
        end();
        throw error;
      }
    };
    if (typeof XMLHttpRequest !== "undefined") {
      const send = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.send = function (...args) {
        begin();
        const finished = () => {
          this.removeEventListener("loadend", finished);
          end();
        };
        this.addEventListener("loadend", finished, { once: true });
        try {
          return send.apply(this, args);
        } catch (error) {
          finished();
          throw error;
        }
      };
    }
  }
})();
