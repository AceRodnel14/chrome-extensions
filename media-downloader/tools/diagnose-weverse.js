// mediadownloader: Weverse health check.
//
// Run it when Weverse downloads stop working, to see which piece Weverse changed:
//   1. Open a Weverse Media image post (weverse.io/<community>/media/<postId>), an Artist post with photos
//      (/<community>/artist/<postId>), or a Moment with a photo (/<community>/moment/<memberId>/post/<postId>)
//      in the browser where mediadownloader is installed (logged in).
//   2. Press F12 -> Console, paste this whole file, press Enter.
//   3. Read the table. FAIL rows say what broke; context.md -> "Weverse" -> "When Weverse changes something" says what to do.
//
// Legend: PASS = works. FAIL = broken, needs action. SKIP = not checked, the page has nothing to test it with.
// INFO = information, or normal on some pages.
//
// It only reads: nothing is downloaded, clicked or changed, and no settings are touched. The function returns the rows,
// so a script can read them (CDP Runtime.evaluate with awaitPromise). The helpers below are copied from
// sites/weverse.js; keep them in sync.
(async () => {
  const rows = [];
  const add = (check, result, detail = "") => rows.push({ check, result, detail: String(detail).slice(0, 200) });

  // keep in sync with sites/weverse.js (parseRoute, safeImageUrl, extensionOf, attachmentPhotoOrder, extractPhotos)
  const MEDIA_OR_ARTIST_PATH = /^\/([A-Za-z0-9_-]+)\/(media|artist)\/(\d+-\d+)\/?$/;
  const MOMENT_PATH = /^\/([A-Za-z0-9_-]+)\/moment\/[A-Za-z0-9_-]+\/post\/(\d+-\d+)\/?$/;
  const ALLOWED_IMAGE_HOST = /^(?:(?:[a-z0-9-]+\.)*wevpstatic\.net|(?:[a-z0-9-]+\.)*pstatic\.net)$/i;

  function parseRoute(pathname) {
    const p = String(pathname || "");
    const ma = p.match(MEDIA_OR_ARTIST_PATH);
    if (ma) return { kind: ma[2], community: ma[1], postId: ma[3] };
    const mo = p.match(MOMENT_PATH);
    if (mo) return { kind: "moment", community: mo[1], postId: mo[2] };
    return null;
  }

  function safeImageUrl(src) {
    if (typeof src !== "string" || src.length > 2000) return null;
    let url;
    try {
      url = new URL(src);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (!ALLOWED_IMAGE_HOST.test(url.hostname)) return null;
    url.search = "";
    url.hash = "";
    return url.href;
  }

  function attachmentPhotoOrder(body) {
    const ids = [];
    const seen = new Set();
    for (const m of String(body || "").matchAll(/<w:attachment\b([^>]*)\/?>/gi)) {
      const attrs = m[1];
      if (!/\btype=["']photo["']/i.test(attrs)) continue;
      const id = attrs.match(/\bid=["']([^"']+)["']/i)?.[1];
      if (id && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
    return ids;
  }

  function extractPhotos(post, routeKind) {
    if (!post || typeof post !== "object") return [];
    const raw = [];
    if (routeKind === "media") {
      if (post.postType && post.postType !== "IMAGE") return [];
      if (Array.isArray(post.mediaPhotos)) raw.push(...post.mediaPhotos);
    } else if (routeKind === "artist") {
      const map = post.attachmentPhotos && typeof post.attachmentPhotos === "object" ? post.attachmentPhotos : {};
      const used = new Set();
      for (const id of attachmentPhotoOrder(post.body)) {
        if (map[id]) {
          raw.push(map[id]);
          used.add(id);
        }
      }
      for (const [id, photo] of Object.entries(map)) {
        if (!used.has(id)) raw.push(photo);
      }
    } else if (routeKind === "moment") {
      if (Array.isArray(post.momentPhotos)) raw.push(...post.momentPhotos);
      const map = post.attachmentPhotos && typeof post.attachmentPhotos === "object" ? post.attachmentPhotos : {};
      for (const photo of Object.values(map)) raw.push(photo);
    }
    const out = [];
    const seenUrls = new Set();
    for (const item of raw) {
      const url = safeImageUrl(item?.url);
      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      out.push({ url, photoId: item?.photoId || "", downloadable: item?.downloadable !== false });
    }
    return out;
  }

  // ---- page and extension
  const route = parseRoute(location.pathname);
  add("Page", "INFO", `${location.hostname}${location.pathname}${route ? ` (${route.kind} ${route.postId})` : " (not a supported Weverse post URL)"}`);
  add("Chrome version", "INFO", navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1] || "unknown");

  const buttons = [...document.querySelectorAll(".md-download-btn")];
  const kinds = buttons.reduce((acc, b) => ({ ...acc, [b.dataset.mdKind]: (acc[b.dataset.mdKind] || 0) + 1 }), {});
  add("mediadownloader active in this tab", buttons.length ? "PASS" : "INFO",
    buttons.length ? `${buttons.length} buttons ${JSON.stringify(kinds)}` : "no buttons: extension not loaded, site disabled in Settings, or post has no photos");

  if (!route) {
    add("Route supported", "SKIP", "open /<community>/media/<id>, /<community>/artist/<id>, or /<community>/moment/<member>/post/<id>");
    console.table(rows);
    return rows;
  }

  // ---- page-world bridge
  const el = document.documentElement;
  el.removeAttribute("data-md-post");
  el.setAttribute("data-md-want", route.postId);
  el.dispatchEvent(new CustomEvent("md:weverse-post", { bubbles: true }));
  const raw = el.getAttribute("data-md-post");
  el.removeAttribute("data-md-post");
  el.removeAttribute("data-md-want");

  let reply = null;
  try {
    reply = raw ? JSON.parse(raw) : null;
  } catch {
    reply = null;
  }
  add("Page bridge answers (md:weverse-post)", reply && !reply.error ? "PASS" : "FAIL",
    reply && !reply.error ? `source=${reply.source}, postType=${reply.postType}, community=${reply.communityUrlPath || route.community}` : (reply?.error || "no data-md-post attribute: weverse-page.js (world MAIN) not running; reload extension and tab"));

  if (reply && !reply.error) {
    const hasDate = Number.isFinite(reply.publishedAt) && reply.publishedAt > 0;
    add("Post publish date (publishedAt)", hasDate ? "PASS" : "FAIL",
      hasDate ? `${new Date(reply.publishedAt).toISOString()} (${reply.publishedAt})` : `missing/invalid: ${reply.publishedAt}`);

    const photos = extractPhotos(reply, route.kind);
    const nonDl = photos.filter((p) => !p.downloadable).length;
    const expectPhotos = route.kind === "media" ? reply.postType === "IMAGE" : photos.length > 0;
    add("Photos extracted", photos.length ? "PASS" : expectPhotos ? "FAIL" : "INFO",
      photos.length ? `${photos.length} photos (${nonDl} with downloadable=false)` : `0 photos (postType=${reply.postType}, locked=${reply.locked})`);

    if (route.kind === "media") {
      const wrap = document.querySelector('[class*="media-post-header-_-reaction_wrap"]');
      add("Media header action bar (.media-post-header-_-reaction_wrap)", wrap ? "PASS" : "FAIL",
        wrap?.querySelector('.md-download-btn[data-md-kind="post"]') ? "has Download all button" : wrap ? "present, no button" : "not found");
      const tiles = document.querySelectorAll('[class*="media-image-simple-list-_-link"]');
      add("Media photo list (.media-image-simple-list-_-link)", tiles.length ? "PASS" : photos.length ? "FAIL" : "SKIP",
        `${tiles.length} rendered photo holders (of ${photos.length} in post)`);
    } else if (route.kind === "artist") {
      const hdr = document.querySelector('[class*="community-artist-postId-_-header"]');
      add("Artist post header (.community-artist-postId-_-header)", hdr ? "PASS" : "FAIL",
        hdr?.querySelector('.md-download-btn[data-md-kind="post"]') ? "has Download all button" : hdr ? "present, no button" : "not found");
      const tiles = document.querySelectorAll(".WidgetMedia.WidgetPhoto");
      add("Artist photo blocks (.WidgetMedia.WidgetPhoto)", tiles.length ? "PASS" : photos.length ? "FAIL" : "SKIP",
        `${tiles.length} rendered photo blocks (of ${photos.length} in post)`);
    } else if (route.kind === "moment") {
      const item = document.querySelector('[class*="moment-list-view-_-moment_item"]');
      add("Moment stage (.moment-list-view-_-moment_item)", item ? "PASS" : "FAIL",
        item?.querySelector('.md-download-btn[data-md-kind="post"]') ? "has Download button" : item ? "present, no button" : "not found");
    }
  }

  console.table(rows);
  const failed = rows.filter((r) => r.result === "FAIL");
  console.log(failed.length ? `FAIL: ${failed.map((r) => r.check).join(", ")}` : "All checks passed.");
  return rows;
})();
