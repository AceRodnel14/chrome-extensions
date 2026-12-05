// Run with: node --test media-downloader/tools/tests/*.test.js
// Loads the pure helpers of sites/weverse.js and sites/weverse-page.js without a browser.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function load(file, exportsSeed = {}) {
  const mod = { exports: exportsSeed };
  const ctx = { module: mod, URL, document: { addEventListener() {} }, window: {} };
  ctx.globalThis = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../sites", file), "utf8"), ctx);
  return mod.exports;
}

const {
  parseRoute,
  safeImageUrl,
  extensionOf,
  attachmentPhotoOrder,
  extractPhotos,
  parseReply,
  matchPhotoIndex,
  applyDownloadableWarning,
} = load("weverse.js");
const page = load("weverse-page.js", { forTest: true });

// ---- route parsing

for (const [pathname, expected] of [
  ["/lesserafim/media/3-231990182", { kind: "media", community: "lesserafim", postId: "3-231990182" }],
  ["/kimseolhyun/media/4-218025720/", { kind: "media", community: "kimseolhyun", postId: "4-218025720" }],
  ["/lesserafim/artist/4-244355492", { kind: "artist", community: "lesserafim", postId: "4-244355492" }],
  ["/lesserafim/moment/626333bf1f5f8a51ede1418b30da5a71/post/1-176317668", { kind: "moment", community: "lesserafim", postId: "1-176317668" }],
  ["/lesserafim/media/all", null],
  ["/lesserafim/artist", null],
  ["/lesserafim/feed/4-12345", null],
  ["/lesserafim/media/3-231990182/extra", null],
  ["/", null],
  ["", null],
]) {
  test(`parseRoute(${JSON.stringify(pathname)})`, () => {
    assert.strictEqual(JSON.stringify(parseRoute(pathname)), JSON.stringify(expected));
  });
}

// ---- URL sanitization & extension

test("safeImageUrl strips query/hash and allows wevpstatic.net and pstatic.net only", () => {
  assert.strictEqual(
    safeImageUrl("https://phinf.wevpstatic.net/abc/123.jpeg?type=w1414#top"),
    "https://phinf.wevpstatic.net/abc/123.jpeg"
  );
  assert.strictEqual(
    safeImageUrl("https://weverse-phinf.pstatic.net/abc/123.png?type=w1414"),
    "https://weverse-phinf.pstatic.net/abc/123.png"
  );
  assert.strictEqual(
    safeImageUrl("https://wevpstatic.net/a.jpg"),
    "https://wevpstatic.net/a.jpg"
  );
});

for (const bad of [
  "http://phinf.wevpstatic.net/a.jpg",
  "https://example.com/a.jpg",
  "https://phinf.wevpstatic.net.evil.com/a.jpg",
  "https://evilwevpstatic.net/a.jpg",
  "https://u:p@phinf.wevpstatic.net/a.jpg",
  "https://phinf.wevpstatic.net:8443/a.jpg",
  "data:image/png;base64,iVBORw0KGgo=",
  "javascript:alert(1)",
  "//phinf.wevpstatic.net/a.jpg",
  "",
  null,
]) {
  test(`safeImageUrl rejects ${JSON.stringify(bad)}`, () => assert.strictEqual(safeImageUrl(bad), null));
}

test("extensionOf normalizes jpeg to jpg and falls back to jpg", () => {
  assert.strictEqual(extensionOf("https://phinf.wevpstatic.net/a/photo.jpeg?type=w1414"), "jpg");
  assert.strictEqual(extensionOf("https://phinf.wevpstatic.net/a/photo.JPG"), "jpg");
  assert.strictEqual(extensionOf("https://phinf.wevpstatic.net/a/photo.png"), "png");
  assert.strictEqual(extensionOf("https://phinf.wevpstatic.net/a/photo.webp"), "webp");
  assert.strictEqual(extensionOf("https://phinf.wevpstatic.net/a/photo.gif"), "gif");
  assert.strictEqual(extensionOf("https://phinf.wevpstatic.net/a/noext"), "jpg");
});

// ---- attachment order and photo extraction

test("attachmentPhotoOrder preserves <w:attachment> photo order regardless of attribute order", () => {
  const body =
    '<w:attachment type="photo" id="4-2" />text<w:attachment type="video" id="9-9" />' +
    '<w:attachment id="3-1" type="photo" /><w:attachment type="photo" id="4-2" />';
  assert.strictEqual(JSON.stringify(attachmentPhotoOrder(body)), JSON.stringify(["4-2", "3-1"]));
});

test("extractPhotos handles media IMAGE posts, skips VIDEO/YOUTUBE, deduplicates and keeps downloadable flag", () => {
  const p1 = "https://phinf.wevpstatic.net/a/1.jpeg";
  const p2 = "https://phinf.wevpstatic.net/a/2.png";
  const post = {
    postId: "0-1",
    postType: "IMAGE",
    mediaPhotos: [
      { url: `${p1}?type=w1414`, photoId: "1", downloadable: true },
      { url: p1, photoId: "1-dup", downloadable: true },
      { url: p2, photoId: "2", downloadable: false },
      { url: "https://evil.example/3.jpg", photoId: "3", downloadable: true },
    ],
  };
  assert.strictEqual(
    JSON.stringify(extractPhotos(post, "media")),
    JSON.stringify([
      { url: p1, ext: "jpg", photoId: "1", downloadable: true },
      { url: p2, ext: "png", photoId: "2", downloadable: false },
    ])
  );
  assert.strictEqual(extractPhotos({ ...post, postType: "YOUTUBE" }, "media").length, 0);
  assert.strictEqual(extractPhotos({ ...post, postType: "VIDEO" }, "media").length, 0);
});

test("extractPhotos handles artist posts ordered by body tags plus unlisted attachments", () => {
  const post = {
    postId: "4-1",
    postType: "NORMAL",
    body: '<w:attachment type="photo" id="b" /><w:attachment type="photo" id="a" />hello',
    attachmentPhotos: {
      a: { url: "https://phinf.wevpstatic.net/a.jpg", photoId: "a", downloadable: true },
      b: { url: "https://phinf.wevpstatic.net/b.jpg", photoId: "b", downloadable: false },
      c: { url: "https://phinf.wevpstatic.net/c.png", photoId: "c", downloadable: true },
    },
  };
  assert.strictEqual(
    JSON.stringify(extractPhotos(post, "artist").map((p) => [p.photoId, p.downloadable, p.ext])),
    JSON.stringify([
      ["b", false, "jpg"],
      ["a", true, "jpg"],
      ["c", true, "png"],
    ])
  );
});

test("extractPhotos handles photo moments and ignores video-only moments", () => {
  const photoMoment = page.serializePost(
    {
      postId: "1-10",
      postType: "MOMENT",
      publishedAt: 1780000000000,
      community: { urlPath: "example" },
      extension: {
        moment: {
          photo: { url: "https://phinf.wevpstatic.net/m1.jpg", photoId: "m-1", downloadable: false },
        },
      },
    },
    "queryCache"
  );
  assert.strictEqual(
    JSON.stringify(extractPhotos(photoMoment, "moment")),
    JSON.stringify([{ url: "https://phinf.wevpstatic.net/m1.jpg", ext: "jpg", photoId: "m-1", downloadable: false }])
  );

  const videoMoment = page.serializePost(
    {
      postId: "1-11",
      postType: "MOMENT",
      publishedAt: 1780000000000,
      community: { urlPath: "example" },
      extension: {
        moment: {
          video: {
            uploadInfo: { imageUrl: "https://phinf.wevpstatic.net/thumb.jpg" },
          },
        },
      },
    },
    "queryCache"
  );
  assert.strictEqual(extractPhotos(videoMoment, "moment").length, 0);
});

// ---- reply parsing, matching, and downloadable=false warning toast

test("parseReply validates expected postId and returns null on error sentinel", () => {
  assert.strictEqual(parseReply(JSON.stringify({ error: "post not in page state yet" }), "0-1"), null);
  assert.strictEqual(parseReply(JSON.stringify({ postId: "0-1", postType: "IMAGE" }), "0-1").postId, "0-1");
  assert.throws(() => parseReply(JSON.stringify({ postId: "0-2" }), "0-1"), /another post/);
  assert.throws(() => parseReply("not-json", "0-1"), /unreadable/);
});

test("matchPhotoIndex matches resized DOM src back to original photo index", () => {
  const photos = [
    { url: "https://phinf.wevpstatic.net/a/0.jpeg" },
    { url: "https://phinf.wevpstatic.net/a/1.jpeg" },
  ];
  assert.strictEqual(matchPhotoIndex(photos, "https://phinf.wevpstatic.net/a/1.jpeg?type=w1414"), 1);
  assert.strictEqual(matchPhotoIndex(photos, "https://phinf.wevpstatic.net/a/0.jpeg"), 0);
  assert.strictEqual(matchPhotoIndex(photos, "data:image/png;base64,AAA="), null);
  assert.strictEqual(matchPhotoIndex(photos, "https://phinf.wevpstatic.net/a/99.jpeg"), null);
});

test("applyDownloadableWarning upgrades green success to amber warning and preserves error", () => {
  const eq = (actual, expected) => assert.strictEqual(JSON.stringify(actual), JSON.stringify(expected));
  eq(
    applyDownloadableWarning({ kind: "success", text: "Saved a.jpg. Date set." }, 1, 0),
    { kind: "success", text: "Saved a.jpg. Date set." }
  );
  eq(
    applyDownloadableWarning({ kind: "success", text: "Saved a.jpg. Date set." }, 1, 1),
    {
      kind: "warning",
      text: "Saved a.jpg. Date set. Marked non-downloadable by Weverse (downloadable=false).",
    }
  );
  eq(
    applyDownloadableWarning({ kind: "success", text: "Saved 5 of 5 files." }, 5, 2),
    {
      kind: "warning",
      text: "Saved 5 of 5 files. 2 of 5 marked non-downloadable by Weverse (downloadable=false).",
    }
  );
  eq(
    applyDownloadableWarning({ kind: "error", text: "Only 1 of 2 files saved. Failed: b.jpg: 404" }, 2, 1),
    {
      kind: "error",
      text: "Only 1 of 2 files saved. Failed: b.jpg: 404 1 of 2 marked non-downloadable by Weverse (downloadable=false).",
    }
  );
});
