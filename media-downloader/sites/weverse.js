// mediadownloader: Weverse (weverse.io) support.
// Adds a "Download all" button in the header and a per-image button on each photo of:
//   - Media image posts (/<community>/media/<postId>)
//   - Artist posts with photos (/<community>/artist/<postId>)
//   - Moment posts with photos (/<community>/moment/<memberId>/post/<postId>)
// All photo URLs (original resolution, no ?type= resize query), the exact publish time (publishedAt), the community URL
// path (used as username), and per-photo downloadable flags are read from Weverse's own React Query cache / fiber tree
// via sites/weverse-page.js (world MAIN). No network request is made and no scrolling is needed.
// Video-only media posts and video-only moments get no button. Photos marked downloadable=false are still downloaded,
// with an amber warning toast noting that Weverse marked them non-downloadable.
// The description-date option does not apply here (MDSettings.postTime is never used).
(() => {
  const SITE_ID = "weverse";
  const BTN = "md-download-btn";

  // ---------------------------------------------------------------- pure helpers (unit-tested, copied in tools/diagnose-weverse.js)

  const MEDIA_OR_ARTIST_PATH = /^\/([A-Za-z0-9_-]+)\/(media|artist)\/(\d+-\d+)\/?$/;
  const MOMENT_PATH = /^\/([A-Za-z0-9_-]+)\/moment\/[A-Za-z0-9_-]+\/post\/(\d+-\d+)\/?$/;
  const ALLOWED_IMAGE_HOST = /^(?:(?:[a-z0-9-]+\.)*wevpstatic\.net|(?:[a-z0-9-]+\.)*pstatic\.net)$/i;

  // Supported Weverse post routes → { kind: "media" | "artist" | "moment", community, postId }, else null.
  function parseRoute(pathname) {
    const p = String(pathname || "");
    const ma = p.match(MEDIA_OR_ARTIST_PATH);
    if (ma) return { kind: ma[2], community: ma[1], postId: ma[3] };
    const mo = p.match(MOMENT_PATH);
    if (mo) return { kind: "moment", community: mo[1], postId: mo[2] };
    return null;
  }

  // Original-resolution Weverse image URL: https only, allow-listed CDN host, no credentials/port, query and hash
  // removed (stripping ?type=w1414 serves the original file). Built with URL, never string concatenation.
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

  // File extension from the URL's last path segment: jpg, png, webp, gif, heic, avif (jpeg → jpg), else jpg.
  function extensionOf(url) {
    let path = String(url || "").split(/[?#]/)[0];
    try {
      path = new URL(url).pathname;
    } catch {
      // not an absolute URL: use as is
    }
    const ext = path.split("/").pop().match(/\.([A-Za-z0-9]+)$/)?.[1]?.toLowerCase().replace("jpeg", "jpg");
    return ["jpg", "png", "webp", "gif", "heic", "avif"].includes(ext) ? ext : "jpg";
  }

  // Ordered photo attachment ids from a Weverse post body (<w:attachment type="photo" id="4-341004046" />).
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

  // Extract the ordered list of original-resolution photos from a serialized page-world post:
  // [{ url, ext, photoId, downloadable }]. Never returns video thumbnails; deduplicates by clean URL.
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
      out.push({
        url,
        ext: extensionOf(url),
        photoId: typeof item?.photoId === "string" ? item.photoId : "",
        downloadable: item?.downloadable !== false,
      });
    }
    return out;
  }

  // Parse the JSON reply written by sites/weverse-page.js. Returns the post object, null while not loaded yet, or
  // throws a plain Error for an invalid reply.
  function parseReply(raw, expectedPostId) {
    let r;
    try {
      r = JSON.parse(raw);
    } catch {
      throw new Error("unreadable reply");
    }
    if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error("unexpected reply");
    if (typeof r.error === "string") return null;
    if (r.postId !== expectedPostId) throw new Error("reply is for another post");
    return r;
  }

  // Match a rendered <img> src (with ?type=w1414 etc.) to its exact index in the post's photos array.
  function matchPhotoIndex(photos, imgSrc) {
    const clean = safeImageUrl(imgSrc);
    if (!clean || !Array.isArray(photos)) return null;
    const idx = photos.findIndex((p) => p.url === clean);
    return idx >= 0 ? idx : null;
  }

  // Turn MDReport.summary(msg) into the final toast when any downloaded photo had downloadable=false.
  // Upgrades a green "success" toast to amber ("warning") and appends a clear note.
  function applyDownloadableWarning(report, total, nonDownloadableCount) {
    if (!nonDownloadableCount) return report;
    const note =
      total === 1
        ? " Marked non-downloadable by Weverse (downloadable=false)."
        : ` ${nonDownloadableCount} of ${total} marked non-downloadable by Weverse (downloadable=false).`;
    return {
      kind: report.kind === "success" ? "warning" : report.kind,
      text: `${report.text}${note}`,
    };
  }

  const helpers = {
    parseRoute,
    safeImageUrl,
    extensionOf,
    attachmentPhotoOrder,
    extractPhotos,
    parseReply,
    matchPhotoIndex,
    applyDownloadableWarning,
  };
  // Unit tests load this file with a `module` object; a content script has none.
  if (typeof module !== "undefined" && module.exports) {
    module.exports = helpers;
    return;
  }

  // ---------------------------------------------------------------- state and errors

  let settings = MDSettings.DEFAULTS;
  const enabled = () => settings.sites[SITE_ID] !== false;

  // Diagnose mode only: explain every call in the console.
  const diag = (...args) => settings.diagnoseMode && console.info("[mediadownloader:diagnose]", ...args);

  // Errors name the call that failed ("Post lookup failed: …"); Diagnose mode adds the technical detail.
  const callError = (label, message, detail) =>
    new Error(`${label} failed: ${message}${settings.diagnoseMode && detail ? ` [${detail}]` : ""}`);

  // ---------------------------------------------------------------- page-world bridge

  function readPost(postId, anchor = document.documentElement) {
    const el = anchor instanceof Element ? anchor : document.documentElement;
    el.removeAttribute("data-md-post");
    el.setAttribute("data-md-want", postId);
    el.dispatchEvent(new CustomEvent("md:weverse-post", { bubbles: true }));
    const raw = el.getAttribute("data-md-post");
    el.removeAttribute("data-md-post");
    el.removeAttribute("data-md-want");
    if (!raw) return null;
    try {
      return parseReply(raw, postId);
    } catch (err) {
      throw callError("Post lookup", err.message, `${postId}: ${raw.slice(0, 200)}`);
    }
  }

  // ---------------------------------------------------------------- media → files

  function filesFor(target) {
    const route = parseRoute(location.pathname);
    if (!route || route.postId !== target.postId) {
      throw callError("Post lookup", "this page is no longer the same post.", location.pathname);
    }
    const post = readPost(route.postId, target.anchor);
    if (!post) {
      throw callError("Post lookup", "the post data is not ready yet; try again in a moment.", `${route.postId} at ${location.href}`);
    }
    const photos = extractPhotos(post, route.kind);
    if (!photos.length) {
      const reason = post.locked
        ? "this post is locked or membership-only."
        : "this post has no downloadable photos.";
      throw callError("Photo lookup", reason, `${route.postId} postType=${post.postType}`);
    }
    if (!Number.isFinite(post.publishedAt) || post.publishedAt <= 0) {
      throw callError("Post date lookup", "no publish date found for this post.", `publishedAt=${post.publishedAt}`);
    }

    let picked;
    if (target.kind === "image") {
      const idx = matchPhotoIndex(photos, target.imgSrc);
      if (idx === null) {
        throw callError("Photo lookup", "this photo could not be matched in the post.", `src=${JSON.stringify(target.imgSrc)}`);
      }
      picked = [{ photo: photos[idx], index: photos.length > 1 ? idx : null }];
    } else {
      picked = photos.map((photo, idx) => ({ photo, index: photos.length > 1 ? idx : null }));
    }

    const username = post.communityUrlPath || route.community;
    const website = MDSettings.websiteName(location.hostname);
    const takenAt = Math.floor(post.publishedAt / 1000);
    const vars = { username, createdDate: MDSettings.formatDate(post.publishedAt), website };
    const nonDownloadable = picked.filter(({ photo }) => photo.downloadable === false).length;

    diag("post", {
      source: post.source,
      route,
      username,
      date: new Date(post.publishedAt).toISOString(),
      totalPhotos: photos.length,
      selected: picked.length,
      nonDownloadable,
    });

    const files = picked.map(({ photo, index }) => ({
      url: photo.url,
      filename: MDSettings.buildFilename(settings.filenamePattern, vars, index, photo.ext),
      takenAt,
    }));
    return { files, nonDownloadable };
  }

  // ---------------------------------------------------------------- downloading + feedback

  let busy = false;
  const pendingBatches = []; // FIFO of { btn, nonDownloadable } for in-flight clicks

  async function download(getTarget, btn) {
    if (busy) {
      toast("A download is still starting: wait a moment, then click again.", "warning");
      return;
    }
    busy = true;
    if (btn) {
      btn.dataset.busy = "1";
      btn.style.opacity = "0.4";
    }
    toast("Downloading…");
    try {
      const target = getTarget();
      const { files, nonDownloadable } = filesFor(target);
      const { results, exiftool } = await chrome.runtime.sendMessage({ type: "download", site: SITE_ID, files });
      diag("chrome.downloads started", results, exiftool ? `${exiftool} files will get their date` : "exiftool not used");
      pendingBatches.push({ btn, nonDownloadable });
      toast(MDReport.waiting(results.length, exiftool > 0));
    } catch (err) {
      console.error("[mediadownloader]", err);
      toast(err.message || "The download failed. Please try again.", "error");
      flash(btn, "#d93900");
    } finally {
      busy = false;
      if (btn) {
        delete btn.dataset.busy;
        btn.style.opacity = "";
      }
    }
  }

  function flash(btn, color) {
    if (!btn) return;
    const svg = btn.querySelector("svg");
    if (!svg) return;
    svg.style.color = color;
    setTimeout(() => (svg.style.color = ""), 2000);
  }

  let toastEl = null;
  let toastTimer = 0;
  const TOAST_COLORS = { progress: "#0045ac", success: "#0a7d2c", warning: "#b26a00", error: "#d93900" };

  function toast(text, kind = "progress") {
    if (!toastEl) {
      toastEl = document.createElement("div");
      Object.assign(toastEl.style, {
        position: "fixed",
        right: "24px",
        bottom: "24px",
        zIndex: "2147483000",
        maxWidth: "340px",
        padding: "12px 16px",
        borderRadius: "10px",
        boxShadow: "0 4px 16px rgba(0,0,0,.3)",
        color: "#fff",
        font: '14px/18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        wordBreak: "break-word",
        pointerEvents: "none",
        transition: "opacity .2s ease, transform .2s ease",
      });
    }
    if (!toastEl.isConnected) document.body.append(toastEl);
    clearTimeout(toastTimer);
    toastEl.textContent = text;
    toastEl.style.background = TOAST_COLORS[kind];
    toastEl.style.opacity = "1";
    toastEl.style.transform = "translateY(0)";
    if (kind !== "progress") {
      toastTimer = setTimeout(() => {
        toastEl.style.opacity = "0";
        toastEl.style.transform = "translateY(8px)";
      }, 5000);
    }
  }

  // ---------------------------------------------------------------- buttons

  // Material "download_for_offline": the circle-with-arrow icon used on every button.
  const ICON =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 2 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7.1 16.9h9.8v-1.65H7.1Zm4.9-3.15 3.8-3.8-1.15-1.15-1.85 1.875V5.95h-1.65v4.675L9.35 8.8 8.2 9.95Zm0 8.05q-2.025 0-3.812-.775-1.788-.775-3.113-2.1-1.325-1.325-2.1-3.113Q2.2 14.025 2.2 12t.775-3.825q.775-1.8 2.1-3.125Q6.4 3.725 8.188 2.962 9.975 2.2 12 2.2t3.825.762q1.8.763 3.125 2.088 1.325 1.325 2.088 3.112Q21.8 9.95 21.8 12t-.762 3.825q-.763 1.775-2.088 3.1-1.325 1.325-3.112 2.1Q14.05 21.8 12 21.8Zm0-1.65q3.425 0 5.788-2.363Q20.15 15.425 20.15 12t-2.362-5.788Q15.425 3.85 12 3.85q-3.425 0-5.787 2.362Q3.85 8.575 3.85 12q0 3.425 2.363 5.787Q8.575 20.15 12 20.15ZM12 12Z"/></svg>';

  // Map each injected button to its target getter; handled in document capture phase so clicks run before React's
  // #root capture listener (Weverse uses onClickCapture on photo wrappers to open its lightbox).
  const buttonActions = new WeakMap();

  function makeButton(kind, postId, getTarget, style, title) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = BTN;
    btn.dataset.mdKind = kind;
    btn.dataset.mdPostId = postId;
    btn.title = title;
    btn.setAttribute("aria-label", title);
    btn.innerHTML = ICON; // fixed markup of this file, no page data
    Object.assign(btn.style, {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      width: "32px",
      height: "32px",
      padding: "0",
      flexShrink: "0",
      border: "none",
      borderRadius: "999px",
      background: "rgba(255,255,255,.92)",
      color: "#222",
      boxShadow: "0 1px 4px rgba(0,0,0,.3)",
      cursor: "pointer",
      transition: "transform .15s ease, opacity .15s ease",
      ...style,
    });
    btn.addEventListener("mouseenter", () => (btn.style.transform = "scale(1.08)"));
    btn.addEventListener("mouseleave", () => (btn.style.transform = ""));
    buttonActions.set(btn, getTarget);
    return btn;
  }

  // Intercept pointer/click events on our buttons in document capture phase (above React's #root capture listener).
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "touchstart", "touchend"]) {
    document.addEventListener(
      type,
      (e) => {
        const btn = e.target instanceof Element ? e.target.closest(`.${BTN}`) : null;
        if (!btn || !buttonActions.has(btn)) return;
        e.stopPropagation();
        e.stopImmediatePropagation();
      },
      true
    );
  }
  document.addEventListener(
    "click",
    (e) => {
      const btn = e.target instanceof Element ? e.target.closest(`.${BTN}`) : null;
      const getTarget = btn && buttonActions.get(btn);
      if (!getTarget) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      download(getTarget, btn);
    },
    true
  );

  function removeAll() {
    document.querySelectorAll(`.${BTN}`).forEach((b) => b.remove());
  }

  function removeStale(postId) {
    for (const b of document.querySelectorAll(`.${BTN}`)) {
      if (b.dataset.mdPostId !== postId) b.remove();
    }
  }

  function injectPhotoButtons(items, photos, route, useParentHolder = false) {
    for (const item of items) {
      const holder = useParentHolder && item.parentElement?.children.length <= 2 ? item.parentElement : item;
      if (holder.querySelector(`:scope > .${BTN}[data-md-post-id="${route.postId}"]`)) continue;
      const img = item.querySelector("img");
      const src = img?.getAttribute("src") || img?.src || "";
      const idx = matchPhotoIndex(photos, src);
      if (idx === null) continue;
      if (getComputedStyle(holder).position === "static") holder.style.position = "relative";
      const title = photos.length > 1 ? `Download photo ${idx + 1} of ${photos.length}` : "Download this photo";
      holder.append(
        makeButton(
          "image",
          route.postId,
          () => ({ kind: "image", postId: route.postId, imgSrc: img.getAttribute("src") || img.src || "", anchor: item }),
          { position: "absolute", top: "8px", right: "8px", zIndex: "3" },
          title
        )
      );
    }
  }

  function injectAll() {
    const route = parseRoute(location.pathname);
    if (!enabled() || !route) return removeAll();
    removeStale(route.postId);

    let post = null;
    try {
      const anchor =
        document.querySelector('[class*="media-post-header-_-title"]') ||
        document.querySelector('[class*="post-header-_-container"]') ||
        document.querySelector('[class*="moment-list-view-_-moment_item"]') ||
        document.documentElement;
      post = readPost(route.postId, anchor);
    } catch (err) {
      diag("post read during inject:", err.message);
      return;
    }
    if (!post) return;

    const photos = extractPhotos(post, route.kind);
    if (!photos.length) return removeAll();

    const allTitle = photos.length === 1 ? "Download photo" : `Download all ${photos.length} photos`;

    if (route.kind === "media") {
      const reactionWrap = document.querySelector('[class*="media-post-header-_-reaction_wrap"]');
      if (reactionWrap && !reactionWrap.querySelector(`.${BTN}[data-md-kind="post"]`)) {
        reactionWrap.prepend(
          makeButton(
            "post",
            route.postId,
            () => ({ kind: "post", postId: route.postId, anchor: reactionWrap }),
            { alignSelf: "center" },
            allTitle
          )
        );
      }
      injectPhotoButtons(document.querySelectorAll('[class*="media-image-simple-list-_-link"]'), photos, route, true);
    } else if (route.kind === "artist") {
      const header = document.querySelector('[class*="community-artist-postId-_-header"]');
      if (header && !header.querySelector(`.${BTN}[data-md-kind="post"]`)) {
        if (getComputedStyle(header).display !== "flex") {
          header.style.display = "flex";
          header.style.alignItems = "center";
          header.style.justifyContent = "space-between";
          header.style.gap = "12px";
        }
        header.append(
          makeButton(
            "post",
            route.postId,
            () => ({ kind: "post", postId: route.postId, anchor: header }),
            {},
            allTitle
          )
        );
      }
      injectPhotoButtons(document.querySelectorAll(".WidgetMedia.WidgetPhoto"), photos, route);
    } else if (route.kind === "moment") {
      const item = document.querySelector('[class*="moment-list-view-_-moment_item"]');
      if (item && !item.querySelector(`.${BTN}[data-md-kind="post"]`)) {
        if (getComputedStyle(item).position === "static") item.style.position = "relative";
        item.append(
          makeButton(
            "post",
            route.postId,
            () => ({ kind: "post", postId: route.postId, anchor: item }),
            { position: "absolute", top: "16px", right: "16px", zIndex: "20" },
            allTitle
          )
        );
      }
    }
  }

  // ---------------------------------------------------------------- start

  // A timer rather than requestAnimationFrame: rAF is paused in background tabs. Weverse hydrates and lazy-loads
  // images as you scroll, and navigates in-app without full reloads.
  let queued = 0;
  const schedule = () => {
    if (!queued) queued = setTimeout(() => ((queued = 0), injectAll()), 150);
  };
  const observer = new MutationObserver(schedule);
  window.addEventListener("popstate", schedule);
  window.addEventListener("hashchange", schedule);

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type !== "batchResult" || !pendingBatches.length) return;
    const { btn, nonDownloadable } = pendingBatches.shift();
    diag("batch result", msg, { nonDownloadable });
    const { kind, text } = applyDownloadableWarning(MDReport.summary(msg), msg.total, nonDownloadable);
    toast(text, kind);
    flash(btn, { success: "#0a7d2c", warning: "#b26a00", error: "#d93900" }[kind]);
  });

  chrome.storage.onChanged.addListener(async (_changes, area) => {
    if (area !== "sync") return;
    settings = await MDSettings.load();
    injectAll();
  });

  MDSettings.load().then((loaded) => {
    settings = loaded;
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    }
    injectAll();
  });
})();
