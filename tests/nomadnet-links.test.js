import test from "node:test";
import assert from "node:assert/strict";
import { nomadnetLink } from "../ui/nomadnet-links.js";

const node = "9ce92808be498e9e05590ff27cbfdfe4";
test("forum deep links preserve native thread request variables", () => {
  assert.deepEqual(nomadnetLink(`nomadnet://${node}/page/forum/thread.mu?cat=regional&thread=atlantic-canada`), {
    url: `${node}:/page/forum/thread.mu`,
    data: { var_cat: "regional", var_thread: "atlantic-canada" },
  });
});
test("native home and page anchors work without form variables", () => {
  assert.deepEqual(nomadnetLink(`nomadnet://${node}/`), {url:`${node}:/page/index.mu`,data:null});
  assert.equal(nomadnetLink(`nomadnet://${node}/page/index.mu#news`).url, `${node}:/page/index.mu#news`);
  assert.equal(nomadnetLink("https://example.com/"), null);
  assert.equal(nomadnetLink("nomadpl://names.cix/"), null);
});
test("malformed destinations and ambiguous or oversized variables are rejected", () => {
  for (const href of [
    "nomadnet://example.com/page/index.mu",
    `nomadnet://user@${node}/page/index.mu`,
    `nomadnet://${node}:4242/page/index.mu`,
    `nomadnet://${node}/page/index.mu?cat=a&cat=b`,
    `nomadnet://${node}/page/index.mu?x=%00`,
    `nomadnet://${node}/page/index.mu?x=${"a".repeat(513)}`,
    `nomadnet://${node}/page/index.mu?${Array.from({length:9},(_,i)=>`q${i}=x`).join("&")}`,
    `nomadnet://${node}/page/invalid%3f.mu`,
  ]) assert.throws(() => nomadnetLink(href), undefined, href);
});
