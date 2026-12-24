// Run with: node --test media-downloader/tools/tests/*.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadScript(relPath, extraExports = {}) {
  const mod = { exports: { ...extraExports } };
  const ctx = { module: mod, URL };
  ctx.globalThis = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../", relPath), "utf8"), ctx);
  return mod.exports;
}

const ig = loadScript("sites/instagram.js");
const igPage = loadScript("sites/instagram-page.js", { forTest: true });

test("ensureTileContainer promotes inline tile links to block and static to relative", () => {
  const link = { style: {} };
  ig.ensureTileContainer(link, { position: "static", display: "inline" });
  assert.strictEqual(link.style.position, "relative");
  assert.strictEqual(link.style.display, "block");

  const flexLink = { style: {} };
  ig.ensureTileContainer(flexLink, { position: "relative", display: "flex" });
  assert.strictEqual(flexLink.style.position, undefined);
  assert.strictEqual(flexLink.style.display, undefined);
});

test("isCommentLike identifies small comment Like SVGs and keeps 24px action-bar SVGs", () => {
  assert.strictEqual(ig.isCommentLike({ getBoundingClientRect: () => ({ width: 16, height: 16 }) }), true);
  assert.strictEqual(ig.isCommentLike({ getBoundingClientRect: () => ({ width: 12, height: 12 }) }), true);
  assert.strictEqual(ig.isCommentLike({ getBoundingClientRect: () => ({ width: 24, height: 24 }) }), false);
  assert.strictEqual(ig.isCommentLike({ getBoundingClientRect: () => ({ width: 0, height: 0 }) }), false);
});

test("findActionBar rejects comment Likes and outer wrappers with multiple Like icons", () => {
  const body = { tagName: "BODY" };
  const wrapper = {
    tagName: "DIV",
    parentElement: body,
    querySelector: (sel) => (sel.includes("Save") ? {} : null),
    querySelectorAll: (sel) => (sel.includes("Like") ? [{}, {}] : []),
  };
  const commentRow = {
    tagName: "DIV",
    parentElement: wrapper,
    querySelector: () => null,
    querySelectorAll: () => [{}],
  };
  const commentLike = {
    parentElement: commentRow,
    getBoundingClientRect: () => ({ width: 16, height: 16 }),
  };
  assert.strictEqual(ig.findActionBar(commentLike, body), null);

  // Even a hidden 0×0 comment Like cannot hijack the outer wrapper holding 2 Like icons.
  const hiddenCommentLike = {
    parentElement: commentRow,
    getBoundingClientRect: () => ({ width: 0, height: 0 }),
  };
  assert.strictEqual(ig.findActionBar(hiddenCommentLike, body), null);

  // A real post/reel action bar has a 24px Like and exactly one Like icon inside the bar.
  const actionBar = {
    tagName: "SECTION",
    parentElement: wrapper,
    querySelector: (sel) => (sel.includes("Save") ? {} : null),
    querySelectorAll: (sel) => (sel.includes("Like") ? [{}] : []),
  };
  const postLike = {
    parentElement: { tagName: "DIV", parentElement: actionBar, querySelector: () => null, querySelectorAll: () => [{}] },
    getBoundingClientRect: () => ({ width: 24, height: 24 }),
  };
  assert.strictEqual(ig.findActionBar(postLike, body), actionBar);
});

test("instagram-page resolve walks up parentElement when dispatched on an injected button", () => {
  const fiber = {
    memoizedProps: { media: { pk: "1234567890123456789", code: "ABC123xyz", media_type: 2 } },
    return: null,
  };
  const host = { __reactFiber123: fiber, parentElement: null };
  const injectedButton = { parentElement: host };

  assert.deepStrictEqual({ ...igPage.resolve(injectedButton) }, { pk: "1234567890123456789", code: "ABC123xyz" });
  assert.deepStrictEqual({ ...igPage.resolve(host) }, { pk: "1234567890123456789", code: "ABC123xyz" });
  assert.strictEqual(igPage.resolve({ parentElement: null }), null);
});
