import assert from "node:assert/strict";
import test from "node:test";
import { parseMicron, micronColor } from "../ui/micron.js";
import {
  MicronPartials,
  requestPartial,
  queueNativeAsset,
} from "../ui/micron-partials.js";
import { jumpMicronAnchor } from "../ui/micron-anchors.js";
const tick = () => new Promise((resolve) => setImmediate(resolve));

test("documented table delimiters retain width and column alignment", () => {
  const table = parseMicron(
    "`tc30\n|Name|Price|Qty|\n|----|:---:|--:|\n|Apple|Free|5|\n`t",
  ).blocks[0];
  assert.equal(table.rows.length, 2);
  assert.equal(table.header, true);
  assert.equal(table.align, "center");
  assert.equal(table.maxWidth, 30);
  assert.deepEqual(table.columns, ["left", "center", "right"]);
});

test("grayscale, fold indicators and heading styles follow Micron state", () => {
  assert.equal(micronColor("g50"), "rgb(128, 128, 128)");
  assert.equal(micronColor("g99"), "rgb(252, 252, 252)");
  assert.equal(micronColor("gXX"), null);
  const page = parseMicron("#!fold [-] [+]\n> `!Heading\nBody");
  assert.deepEqual(page.foldGlyphs, ["[-]", "[+]"]);
  assert.equal(page.blocks[0].inlines.at(-1).style.bold, true);
  assert.equal(page.blocks[1].inlines[0].style.bold, undefined);
});

test("images retain native and percentage sizes and full-word alignment", () => {
  const image = parseMicron("`(Photo`w=50%`h=n`a=right`:/media/photo.webp)")
    .blocks[0];
  assert.equal(image.width, "50%");
  assert.equal(image.height, "n");
  assert.equal(image.align, "right");
});

test("partials retain refresh, target ID and submitted fields", () => {
  const partial = parseMicron("`{:/page/live.mu`10`pid=32|name}").blocks[0];
  assert.equal(partial.type, "partial");
  assert.equal(partial.interval, 10);
  assert.deepEqual(partial.fields, ["pid=32", "name"]);
  assert.equal(parseMicron("`{:/page/live.mu`0}").blocks[0].interval, 0);
});

test("dividers require one repeat character and retain the current colour", () => {
  const blocks = parseMicron("`Ff00\n-★\n----------").blocks;
  assert.equal(blocks[1].marker, "★");
  assert.equal(blocks[1].style.fg, "#f00");
  assert.equal(blocks[2].marker, null);
});

test("anchor jumps open all enclosing folds and bare # selects the next heading", () => {
  const outer = { open: false, parentElement: null };
  const inner = { open: false, parentElement: { closest: () => outer } };
  let scrolled = false;
  const heading = {
    dataset: { micronAnchor: "target" },
    closest: () => inner,
    scrollIntoView: () => {
      scrolled = true;
    },
  };
  const root = { querySelectorAll: () => [heading] };
  jumpMicronAnchor(root, "target");
  assert.equal(inner.open, true);
  assert.equal(outer.open, true);
  scrolled = false;
  jumpMicronAnchor(root, "", { compareDocumentPosition: () => 4 });
  assert.equal(scrolled, true);
});

test("partial jobs use form data and release their native transfer", async () => {
  const calls = [];
  const api = async (path, body) => {
    calls.push([path, body]);
    return path === "browser/open"
      ? { id: "job" }
      : { phase: "done", url: "node:/page/p.mu", source: "Hello" };
  };
  const result = await requestPartial(
    api,
    "owner",
    true,
    ":/page/p.mu",
    "base",
    { field_name: "Ada" },
    new AbortController().signal,
  );
  assert.equal(result.source, "Hello");
  assert.equal(calls[0][1].data.field_name, "Ada");
  assert.equal(calls.at(-1)[0], "browser/cancel");
});

test("partials pause while hidden, resume and support targeted updates", async () => {
  const previous = globalThis.document;
  globalThis.document = new EventTarget();
  let visible = false,
    requests = 0,
    renders = 0;
  const controller = new MicronPartials({
    visible: () => visible,
    fields: () => ({}),
    request: async () => {
      requests++;
      return { source: "Hello", url: "base" };
    },
    render: () => {
      renders++;
    },
  });
  try {
    controller.add(
      { target: "page", fields: ["pid=32"], interval: 0 },
      { isConnected: true },
      "base",
    );
    await tick();
    assert.equal(requests, 0);
    visible = true;
    controller.sync();
    await tick();
    assert.equal(renders, 1);
    controller.refresh(["other"]);
    await tick();
    assert.equal(requests, 1);
    controller.refresh(["32"]);
    await tick();
    assert.equal(requests, 2);
  } finally {
    controller.close();
    globalThis.document = previous;
  }
});

test("hidden partials cancel active requests and assets never overlap", async () => {
  const previous = globalThis.document;
  globalThis.document = new EventTarget();
  let visible = true,
    cancelled = false;
  const controller = new MicronPartials({
    visible: () => visible,
    fields: () => ({}),
    render: () => {},
    request: (_url, _base, _fields, signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          cancelled = true;
          reject(new Error("Cancelled"));
        });
      }),
  });
  try {
    controller.add(
      { target: "page", fields: [], interval: 1 },
      { isConnected: true },
      "base",
    );
    visible = false;
    controller.sync();
    await tick();
    assert.equal(cancelled, true);
    const order = [];
    let release;
    const first = queueNativeAsset(
      () =>
        new Promise((resolve) => {
          order.push(1);
          release = resolve;
        }),
    );
    const second = queueNativeAsset(() => order.push(2));
    await tick();
    assert.deepEqual(order, [1]);
    release();
    await first;
    await second;
    assert.deepEqual(order, [1, 2]);
  } finally {
    controller.close();
    globalThis.document = previous;
  }
});

test("a targeted refresh during a transfer is not lost", async () => {
  const previous = globalThis.document;
  globalThis.document = new EventTarget();
  let finish;
  let requests = 0;
  const controller = new MicronPartials({
    visible: () => true,
    fields: () => ({}),
    render: () => {},
    request: async () => {
      requests++;
      if (requests === 1)
        await new Promise((resolve) => {
          finish = resolve;
        });
      return { source: "Updated", url: "base" };
    },
  });
  try {
    controller.add(
      { target: "page", fields: ["pid=32"], interval: 0 },
      { isConnected: true },
      "base",
    );
    controller.refresh(["32"]);
    finish();
    await tick();
    assert.equal(requests, 2);
  } finally {
    controller.close();
    globalThis.document = previous;
  }
});

test("divider padding does not discard the repeat character", () => {
  const doc = parseMicron(
    "-★                                                                                \n-★\t\n----------   ",
  );
  assert.deepEqual(
    doc.blocks.map((block) => block.marker),
    ["★", "★", null],
  );
});

test("the block limit also covers dividers and table rows", () => {
  assert.equal(parseMicron("-\n".repeat(9999) + "-").blocks.length, 10000);
  assert.throws(() => parseMicron("-\n".repeat(10000) + "-"), /too many lines/);
  assert.throws(
    () => parseMicron("`t\n" + "|cell|\n".repeat(10001) + "`t"),
    /too many lines/,
  );
});
