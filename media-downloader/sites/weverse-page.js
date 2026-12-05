// Runs in the page's own JavaScript world (manifest "world": "MAIN"), because only from here can we read the React
// Query cache and React fiber tree where Weverse keeps the opened post's data (all photo URLs, publish time,
// community path and downloadable flags). The isolated content script asks by dispatching "md:weverse-post" on an
// element (data-md-want="<postId>"); we answer synchronously by writing a small sanitized object (or {error}) to the
// element's data-md-post attribute. Nothing here calls Weverse or the network.
(() => {
  const MAX_FIBER_NODES = 500;
  const MAX_PHOTOS = 500;
  const MAX_BODY = 100000;
  const POST_ID = /^\d+-\d+$/;

  const str = (v) => (typeof v === "string" ? v : "");

  function serializePhoto(raw) {
    if (!raw || typeof raw !== "object") return null;
    const url = str(raw.url);
    if (!url) return null;
    return {
      url,
      photoId: str(raw.photoId),
      downloadable: raw.downloadable === false ? false : true,
    };
  }

  function serializePhotoMap(rawMap) {
    const out = {};
    if (!rawMap || typeof rawMap !== "object" || Array.isArray(rawMap)) return out;
    let count = 0;
    for (const [key, val] of Object.entries(rawMap)) {
      if (count >= MAX_PHOTOS) break;
      const photo = serializePhoto(val);
      if (photo) {
        out[key] = photo;
        count++;
      }
    }
    return out;
  }

  // Only photo fields on Moment posts: never video.uploadInfo.imageUrl (that is a video thumbnail).
  function serializeMomentPhotos(ext) {
    const out = [];
    if (!ext || typeof ext !== "object") return out;
    for (const key of ["moment", "momentW2"]) {
      const m = ext[key];
      if (!m || typeof m !== "object") continue;
      const single = serializePhoto(m.photo);
      if (single) out.push(single);
      if (Array.isArray(m.photos)) {
        for (const item of m.photos.slice(0, MAX_PHOTOS)) {
          const photo = serializePhoto(item);
          if (photo) out.push(photo);
        }
      }
    }
    return out.slice(0, MAX_PHOTOS);
  }

  function serializePost(post, source) {
    if (!post || typeof post !== "object") return null;
    const mediaRaw = Array.isArray(post.extension?.image?.photos) ? post.extension.image.photos : [];
    const mediaPhotos = [];
    for (const item of mediaRaw.slice(0, MAX_PHOTOS)) {
      const photo = serializePhoto(item);
      if (photo) mediaPhotos.push(photo);
    }
    return {
      source: str(source),
      postId: str(post.postId),
      postType: str(post.postType),
      sectionType: str(post.sectionType),
      publishedAt: Number(post.publishedAt),
      locked: post.locked === true,
      membershipOnly: post.membershipOnly === true,
      communityUrlPath: str(post.community?.urlPath),
      body: str(post.body).slice(0, MAX_BODY),
      mediaPhotos,
      attachmentPhotos: serializePhotoMap(post.attachment?.photo),
      momentPhotos: serializeMomentPhotos(post.extension),
    };
  }

  const isFullPost = (obj, wantId) =>
    Boolean(obj && typeof obj === "object" && obj.postId === wantId && (obj.extension || obj.attachment));

  let cachedClient = null;

  function findQueryClient() {
    if (typeof cachedClient?.getQueryCache === "function") return cachedClient;
    cachedClient = null;
    const root = document.getElementById("root") || document.body?.firstElementChild;
    if (!root) return null;
    const key = Object.keys(root).find((k) => k.startsWith("__reactContainer") || k.startsWith("__reactFiber"));
    if (!key) return null;
    const start = root[key]?.current || root[key];
    const stack = [start];
    let visited = 0;
    while (stack.length && visited < MAX_FIBER_NODES) {
      const fiber = stack.pop();
      if (!fiber) continue;
      visited++;
      const client =
        (typeof fiber.memoizedProps?.client?.getQueryCache === "function" && fiber.memoizedProps.client) ||
        (typeof fiber.memoizedProps?.value?.getQueryCache === "function" && fiber.memoizedProps.value) ||
        null;
      if (client) return (cachedClient = client);
      if (fiber.sibling) stack.push(fiber.sibling);
      if (fiber.child) stack.push(fiber.child);
    }
    return null;
  }

  function findInQueryCache(wantId) {
    const client = findQueryClient();
    const queries = client?.getQueryCache?.()?.getAll?.();
    if (!Array.isArray(queries)) return null;
    // Direct post detail queries first.
    for (const q of queries) {
      const d = q?.state?.data;
      if (isFullPost(d, wantId)) return d;
    }
    // Fallback: list payloads that embed full post objects (e.g. authorMomentPosts).
    for (const q of queries) {
      const d = q?.state?.data;
      const lists = [d?.authorMomentPosts?.data, d?.data];
      for (const list of lists) {
        if (!Array.isArray(list)) continue;
        for (const item of list) {
          if (isFullPost(item, wantId)) return item;
        }
      }
    }
    return null;
  }

  function findInFiber(el, wantId) {
    if (!el) return null;
    const key = Object.keys(el).find((k) => k.startsWith("__reactFiber"));
    if (!key) return null;
    let fiber = el[key];
    for (let steps = 0; fiber && steps < 80; steps++, fiber = fiber.return) {
      const cands = [fiber.memoizedProps, fiber.pendingProps];
      let st = fiber.memoizedState;
      for (let s = 0; st && s < 25; s++, st = st.next) cands.push(st.memoizedState);
      for (const c of cands) {
        if (!c || typeof c !== "object") continue;
        for (const obj of [c, c.post, c.data, c.moment]) {
          if (isFullPost(obj, wantId)) return obj;
        }
      }
    }
    return null;
  }

  function lookup(wantId, target) {
    const fromCache = findInQueryCache(wantId);
    if (fromCache) return serializePost(fromCache, "queryCache");
    const anchors = [
      target,
      document.querySelector('[class*="media-post-header-_-title"]'),
      document.querySelector('[class*="post-header-_-container"]'),
      document.querySelector('[class*="moment-list-view-_-moment_item"]'),
    ];
    for (const el of anchors) {
      const fromFiber = findInFiber(el, wantId);
      if (fromFiber) return serializePost(fromFiber, "fiber");
    }
    return { error: "post not in page state yet" };
  }

  // Unit tests load this file with a `module.exports.forTest` marker; the page's own globals never have one.
  if (typeof module !== "undefined" && module.exports?.forTest === true) {
    Object.assign(module.exports, { serializePhoto, serializePhotoMap, serializeMomentPhotos, serializePost });
    return;
  }

  document.addEventListener(
    "md:weverse-post",
    (e) => {
      if (!(e.target instanceof Element)) return;
      let reply;
      try {
        const want = e.target.getAttribute("data-md-want") || "";
        reply = POST_ID.test(want) ? lookup(want, e.target) : { error: "bad post id" };
      } catch (err) {
        reply = { error: String(err?.message || err) };
      }
      e.target.setAttribute("data-md-post", JSON.stringify(reply));
    },
    true
  );
})();
