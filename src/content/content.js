(() => {
  const imageMarker = "data-clean-media-image";
  const imageWrapperMarker = "data-clean-media-image-wrapper";
  const galleryMarker = "data-clean-media-gallery";
  const galleryItemMarker = "data-clean-media-gallery-item";
  const videoMarker = "data-clean-media-video";
  const videoPathMarker = "data-clean-media-video-path";
  const overlayMarker = "data-clean-media-overlay";
  const playerControlsMarker = "data-clean-media-player-controls";
  const playbackElements = "video, audio, iframe, object, embed";
  const imageExtension = /\.(?:apng|avif|bmp|cur|gif|ico|jfif|jpe?g|jxl|png|svgz?|webp)$/i;
  const maxConcurrentImageProbes = 4;
  const imageStates = new Map();
  const nearbyImages = new WeakSet();
  const guardedVideos = new WeakSet();
  const startedVideos = new WeakSet();
  const originalControls = new WeakMap();
  let lazyImages;
  let activeImageProbes = 0;
  let activeImageWrappers = new Set();
  let activeGalleries = new Set();
  let activeGalleryItems = new Set();
  let activeVideos = new Set();
  let activeVideoPaths = new Set();
  let hiddenOverlays = new Set();
  let hiddenPlayerControls = new Set();

  function linkedImage(url, link) {
    if (!url || !link) {
      return null;
    }
    const imageType = /^image\//i.test(link.type);
    const webURL = url.protocol === "https:" || url.protocol === "http:";
    const fileURL = url.protocol === "file:" && location.protocol === "file:";
    const knownImage = (webURL || fileURL) && (imageExtension.test(url.pathname) || imageType)
      || (url.protocol === "data:" && /^data:image\//i.test(url.href))
      || (url.protocol === "blob:" && url.origin === location.origin);
    if (knownImage || (webURL && url.origin === location.origin && !url.username && !url.password)) {
      return { href: url.href, knownImage };
    }
    return null;
  }

  function rewriteURL(url, rewrites) {
    if (!url || !["http:", "https:"].includes(url.protocol)) {
      return null;
    }
    let current = url;
    let resizeWrapper;
    for (const rule of rewrites) {
      const { pattern, replacement } = rule;
      const result = current.href.replace(pattern, replacement);
      if (result !== current.href) {
        const next = URL.parse(result, current);
        if (next && ["http:", "https:"].includes(next.protocol) && !next.username && !next.password) {
          current = next;
          resizeWrapper = rule.resizeWrapper;
        }
      }
    }
    return current.href === url.href ? null : { href: current.href, knownImage: true, resizeWrapper };
  }

  function imageTargets(img, matchedRule, rewrites, previous) {
    const link = img.closest("a[href]");
    const rawHref = link?.getAttribute("href").trim();
    const url = rawHref ? URL.parse(rawHref, link.baseURI) : null;
    const linkHref = url?.href;
    const rule = matchedRule ?? (previous?.linkHref === linkHref ? previous?.rule : undefined);
    const src = img.getAttribute("src");
    // Once promoted, match rules against the original sources instead of our replacement.
    const sources = previous?.ready && src === previous.href
      ? previous.sources
      : [img.currentSrc, src].filter((source) => source?.trim() && source !== previous?.href);
    const dataSrc = img.getAttribute("data-src");
    const previouslyPromotedLazySource = previous?.ready && previous.dataSrcHref === previous.href;
    const originalDataSrc = previouslyPromotedLazySource
        && (dataSrc === previous.href || (dataSrc === null && src === previous.href))
      ? previous.originalDataSrc
      : dataSrc;
    const targets = new Map();
    let dataSrcHref;
    const applicableRewrites = rewrites.filter(({ excludeSelector }) => !excludeSelector || !img.matches(excludeSelector));
    if (applicableRewrites.length) {
      const candidates = [rewriteURL(url, applicableRewrites)];
      for (const source of sources) {
        candidates.push(rewriteURL(URL.parse(source, img.baseURI), applicableRewrites));
      }
      if (originalDataSrc?.trim()) {
        const lazyTarget = rewriteURL(URL.parse(originalDataSrc, img.baseURI), applicableRewrites);
        dataSrcHref = lazyTarget?.href;
        candidates.push(lazyTarget);
      }
      for (const target of candidates) {
        if (target && !targets.has(target.href)) {
          targets.set(target.href, target);
        }
      }
    }
    const linked = rule ? linkedImage(url, link) : null;
    if (linked && !targets.has(linked.href)) {
      targets.set(linked.href, linked);
    }
    return { targets: [...targets.values()], sources, rule, linkHref, originalDataSrc, dataSrcHref };
  }

  async function canLoadImage(img, target) {
    try {
      if (!target.knownImage) {
        const response = await fetch(target.href, { method: "HEAD", signal: AbortSignal.timeout(8000) });
        if (!response.ok || !/^image\//i.test(response.headers.get("content-type") ?? "")) {
          return false;
        }
      }
      const probe = new Image();
      probe.crossOrigin = img.crossOrigin;
      probe.referrerPolicy = img.referrerPolicy;
      probe.src = target.href;
      await probe.decode();
      return true;
    } catch {
      return false;
    }
  }

  function restoreImage(img, state) {
    if (state.waitForViewport) {
      lazyImages.unobserve(img);
      nearbyImages.delete(img);
    }
    if (state.ready) {
      if (img.getAttribute("src") === state.href) {
        if (state.originalSrc === null) {
          img.removeAttribute("src");
        } else {
          img.setAttribute("src", state.originalSrc);
        }
      }
      if (state.dataSrcHref === state.href && img.getAttribute("data-src") === state.href) {
        img.setAttribute("data-src", state.originalDataSrc);
      }
      for (const [source, srcset] of state.originalSrcsets) {
        if (!source.hasAttribute("srcset")) {
          source.setAttribute("srcset", srcset);
        }
      }
      img.removeAttribute(imageMarker);
    }
    imageStates.delete(img);
  }

  function promoteImage(img, state) {
    const sources = img.parentElement?.localName === "picture"
      ? [...img.parentElement.querySelectorAll(":scope > source"), img]
      : [img];

    for (const [source, srcset] of state.originalSrcsets) {
      if (!sources.includes(source)) {
        if (!source.hasAttribute("srcset")) {
          source.setAttribute("srcset", srcset);
        }
        state.originalSrcsets.delete(source);
      }
    }
    for (const source of sources) {
      if (source.hasAttribute("srcset")) {
        state.originalSrcsets.set(source, source.getAttribute("srcset"));
        source.removeAttribute("srcset");
      }
    }
    if (img.getAttribute("src") !== state.href) {
      state.originalSrc = img.getAttribute("src");
      img.src = state.href;
    }
    if (state.dataSrcHref === state.href
        && img.hasAttribute("data-src") && img.getAttribute("data-src") !== state.href) {
      img.setAttribute("data-src", state.href);
    }
    if (!img.hasAttribute(imageMarker)) {
      img.setAttribute(imageMarker, "");
    }
  }

  function galleryChildren(element) {
    return [...element.childNodes].filter((child) => {
      if (child instanceof Element) {
        return child.localName !== "br"
          && !(element.localName === "figure" && child.localName === "figcaption")
          && !(element.classList.contains("wp-caption") && child.classList.contains("wp-caption-text"))
          && !(element.matches("li.gallerybox") && child.classList.contains("gallerytext"))
          && getComputedStyle(child).display !== "none";
      }
      return child.nodeType === Node.TEXT_NODE && child.textContent.trim() !== "";
    });
  }

  function addImageWrappers(wrappers, start, setting, layoutChildren) {
    const matched = setting?.selector && start.parentElement?.closest(setting.selector);
    if (matched && !matched.matches("html, body")) {
      wrappers.add(matched);
    }
    for (let item = start; item.parentElement && item.parentElement !== matched; item = item.parentElement) {
      const parent = item.parentElement;
      if (!parent.matches(":is(div, figure, span, li.gallerybox):not([role]:not([role=figure], [role=presentation], [role=none]))")) {
        break;
      }
      const children = layoutChildren(parent);
      if (children.length !== 1 || children[0] !== item
          || /flex|grid|table/.test(getComputedStyle(parent).display)) {
        break;
      }
      const container = parent.parentElement;
      if (container?.childElementCount > 1 && /flex|grid/.test(getComputedStyle(container).display)) {
        break;
      }
      wrappers.add(parent);
    }
  }

  function patchImageLayout() {
    const wrappers = new Set();
    const candidates = new Map();
    const childrenByParent = new Map();
    function layoutChildren(parent) {
      if (!childrenByParent.has(parent)) {
        childrenByParent.set(parent, galleryChildren(parent));
      }
      return childrenByParent.get(parent);
    }

    for (const [img, state] of imageStates) {
      const link = img.closest("a[href]");
      const setting = state.resizeWrapper === false ? "off" : state.rule?.wrapper;
      const off = setting === "off";
      const start = link ?? img.closest("picture") ?? img;
      if (state.ready && !off && (link || state.rule || state.resizeWrapper)) {
        addImageWrappers(wrappers, start, setting, layoutChildren);
      }
      const path = [];
      for (let item = link; item?.parentElement; item = item.parentElement) {
        const parent = item.parentElement;
        if (parent.matches("html, body, main, article, aside, nav, header, footer")) {
          break;
        }
        const children = layoutChildren(parent);
        if (!children.includes(item)) {
          break;
        }
        path.push(item);
        if (children.length === 1) {
          continue;
        }
        if (!candidates.has(parent)) {
          candidates.set(parent, new Map());
        }
        const items = candidates.get(parent);
        const current = items.get(item);
        items.set(item, { path, ready: state.ready || current?.ready, off: off || current?.off });
        break;
      }
    }

    const galleries = new Set();
    const galleryItems = new Set();
    for (const [parent, paths] of candidates) {
      const children = layoutChildren(parent);
      const mediaWikiGallery = parent.matches("ul.gallery")
        && children.every((child) => child instanceof Element && child.matches("li.gallerybox"));
      if (!mediaWikiGallery && (paths.size < 2 || !children.every((child) => paths.has(child) && !paths.get(child).off))) {
        continue;
      }
      for (const { path, ready, off } of paths.values()) {
        if (!ready || off) {
          continue;
        }
        galleries.add(parent);
        for (const item of path) {
          galleryItems.add(item);
        }
      }
    }
    updateMarkers(activeImageWrappers, wrappers, imageWrapperMarker);
    updateMarkers(activeGalleries, galleries, galleryMarker);
    updateMarkers(activeGalleryItems, galleryItems, galleryItemMarker);
    activeImageWrappers = wrappers;
    activeGalleries = galleries;
    activeGalleryItems = galleryItems;
  }

  function probeImages(schedulePatch) {
    for (const [img, state] of imageStates) {
      if (activeImageProbes >= maxConcurrentImageProbes) {
        break;
      }
      if (state.probed || (state.waitForViewport && !nearbyImages.has(img))) {
        continue;
      }
      state.probed = true;
      if (state.waitForViewport) {
        lazyImages.unobserve(img);
        nearbyImages.delete(img);
      }
      activeImageProbes++;
      void (async () => {
        try {
          for (const target of state.targets) {
            const loaded = await canLoadImage(img, target);
            if (imageStates.get(img) !== state || !img.isConnected) {
              return;
            }
            if (loaded) {
              state.href = target.href;
              state.resizeWrapper = target.resizeWrapper;
              state.ready = true;
              return;
            }
          }
        } finally {
          activeImageProbes--;
          schedulePatch();
        }
      })();
    }
  }

  function patchImages(rules, selectors, rewrites, schedulePatch) {
    for (const [img, state] of imageStates) {
      if (!img.isConnected) {
        restoreImage(img, state);
      }
    }
    const selected = new Set(selectors ? document.querySelectorAll(selectors) : []);
    const images = new Set([...imageStates.keys(), ...selected]);
    if (rewrites.length) {
      for (const img of document.images) {
        images.add(img);
      }
    }
    for (const img of images) {
      if (!(img instanceof HTMLImageElement)) {
        continue;
      }
      const previous = imageStates.get(img);
      const rule = selected.has(img) ? rules.find(({ selector }) => img.matches(selector)) : undefined;
      const { targets, ...inputs } = imageTargets(img, rule, rewrites, previous);
      const targetKey = JSON.stringify(targets);
      if (previous?.targetKey === targetKey) {
        Object.assign(previous, inputs);
        if (previous.ready) {
          promoteImage(img, previous);
        }
        continue;
      }
      if (previous) {
        restoreImage(img, previous);
      }
      if (!targets.length) {
        continue;
      }
      const state = {
        targetKey,
        targets,
        ...inputs,
        waitForViewport: img.loading === "lazy" && targets.some((target) => target.resizeWrapper !== undefined),
        ready: false,
        originalSrc: img.getAttribute("src"),
        originalSrcsets: new Map()
      };
      imageStates.set(img, state);
      if (state.waitForViewport) {
        lazyImages.observe(img);
      }
    }
    patchImageLayout();
    probeImages(schedulePatch);
  }

  function guardVideo(video) {
    if (guardedVideos.has(video)) {
      return;
    }
    guardedVideos.add(video);
    for (const name of ["touchstart", "click", "mousedown", "pointerdown"]) {
      video.addEventListener(name, (event) => {
        if (video.hasAttribute(videoMarker)
            && (name === "click" || video.parentElement?.hasAttribute(videoPathMarker))) {
          event.stopPropagation();
        }
      });
    }
  }

  function updateMarkers(previous, next, marker) {
    for (const element of previous) {
      if (!next.has(element)) {
        element.removeAttribute(marker);
      }
    }
    for (const element of next) {
      if (!element.hasAttribute(marker)) {
        element.setAttribute(marker, "");
      }
    }
  }

  function canStripVideo(video, root, rule, showControlsEarly = false) {
    if (video.error) {
      return false;
    }
    const hasFrame = video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
    const started = startedVideos.has(video) || video.played.length > 0 || (!video.paused && hasFrame);
    const hold = rule.leaveSiteControlsOnWhen;
    if (hold && (video.closest(hold) || [...root.querySelectorAll("video, audio")].some((media) =>
      media !== video && !media.paused && !media.ended && media.closest(hold)))) {
      return false;
    }
    if (!showControlsEarly && (hold || rule.hideControls)) {
      return started && hasFrame && Boolean(video.videoWidth) && !video.ended;
    }
    const hasSource = Boolean(video.currentSrc || video.srcObject || video.getAttribute("src")?.trim()
      || video.querySelector('source[src]:not([src=""])'));
    return showControlsEarly ? hasSource && video.getClientRects().length > 0 : started || hasSource;
  }

  function patchPlayerControls(scopes) {
    const controls = new Set();
    for (const [root, rule] of scopes) {
      for (const element of root.querySelectorAll(rule.hideControls)) {
        if (element.matches(playbackElements) || element.querySelector(playbackElements)
            || element.shadowRoot?.querySelector(playbackElements)) {
          continue;
        }
        controls.add(element);
      }
    }
    updateMarkers(hiddenPlayerControls, controls, playerControlsMarker);
    hiddenPlayerControls = controls;
  }

  function patchVideos({ videos: rules }, schedulePatch, refreshEnhancedVideo) {
    const videos = new Set();
    const paths = new Set();
    const keep = new Set();
    const overlays = new Set();
    const scopes = new Map();
    const seen = new Set();
    const playerRules = rules.filter((rule) => rule.useNativeVideoControls !== false
      && (rule.hideControls || rule.showNativeControlsEarly || rule.leaveSiteControlsOnWhen));
    let enhancedVideo;
    let enhancedRule;
    for (const rule of rules) {
      for (const target of document.querySelectorAll(rule.selector)) {
        const direct = target instanceof HTMLVideoElement;
        const root = direct ? target.parentElement : target;
        if (!root) {
          continue;
        }
        const article = hasArticleVideo(root) && articlePlayers.get(root);
        const players = direct ? [target] : target.querySelectorAll("video");
        for (const video of players) {
          const replacement = article?.original === video && article.video;
          if (seen.has(video) || (!replacement && (
            article || video.hasAttribute(articleVideoMarker) || video.closest("[" + articleEmbedMarker + "]")
          ))) {
            continue;
          }
          seen.add(video);
          if (!enhancedVideo && rule.enhancedVideoControls) {
            enhancedVideo = replacement || video;
            enhancedRule = rule;
          }
          if (replacement) {
            continue;
          }
          if (rule.preferVideoSources !== false && video.matches("video[src]:has(> source[src])")) {
            preferChildVideoSource(video);
          }
          if (rule.keepOriginalVideo && canStripVideo(video, root, rule)) {
            tryArticleVideo(root, rule.publishedFile, video, () => canStripVideo(video, root, rule), schedulePatch);
          }
          if (rule.useNativeVideoControls === false) {
            continue;
          }
          let controlsRoot = root;
          let controlsRule = rule;
          if (direct && !rule.hideControls && !rule.showNativeControlsEarly && !rule.leaveSiteControlsOnWhen) {
            // A rule targeting the video itself can use the enclosing player's cleanup settings.
            for (const playerRule of playerRules) {
              const player = root.closest(playerRule.selector);
              if (player) {
                controlsRoot = player;
                controlsRule = playerRule;
                break;
              }
            }
          }
          const ready = canStripVideo(video, controlsRoot, controlsRule, controlsRule.showNativeControlsEarly);
          if (ready) {
            videos.add(video);
            if (controlsRule.hideControls) {
              scopes.set(controlsRoot, controlsRule);
            }
          }
          for (let child = video; child !== target; child = child.parentElement) {
            keep.add(child);
            if (ready && !controlsRule.hideControls && !controlsRule.leaveSiteControlsOnWhen) {
              paths.add(child.parentElement);
            }
          }
        }
      }
    }
    for (const parent of paths) {
      for (const sibling of parent.children) {
        if (!keep.has(sibling) && !videos.has(sibling) && !sibling.hasAttribute(videoFeedbackMarker)
            && !sibling.matches(playbackElements) && !sibling.querySelector(playbackElements)) {
          overlays.add(sibling);
        }
      }
    }
    updateMarkers(activeVideos, videos, videoMarker);
    updateMarkers(activeVideoPaths, paths, videoPathMarker);
    updateMarkers(hiddenOverlays, overlays, overlayMarker);
    patchPlayerControls(scopes);
    for (const video of activeVideos) {
      if (!videos.has(video) && !originalControls.get(video) && video.controls) {
        video.controls = false;
      }
    }
    for (const video of videos) {
      if (!activeVideos.has(video)) {
        originalControls.set(video, video.controls);
      }
      guardVideo(video);
      if (!video.controls) {
        video.controls = true;
      }
    }
    activeVideos = videos;
    activeVideoPaths = paths;
    hiddenOverlays = overlays;
    refreshEnhancedVideo?.(enhancedVideo, enhancedRule);
  }

  async function start() {
    const rules = await browser.runtime.sendMessage("get-media-rules");
    if (!rules) {
      return;
    }
    const imageSelectors = rules.images.map(({ selector }) => selector).join(", ");
    const hasVideoRules = rules.videos.some((rule) =>
      rule.useNativeVideoControls !== false || rule.keepOriginalVideo
      || rule.preferVideoSources !== false || rule.enhancedVideoControls);
    const rewrites = rules.rewrites.map(({ pattern, flags, replacement, resizeWrapper = true, excludeSelector }) => ({
      pattern: new RegExp(pattern, flags),
      replacement,
      resizeWrapper,
      excludeSelector
    }));
    if (!imageSelectors && !hasVideoRules && !rewrites.length) {
      return;
    }
    const refreshEnhancedVideo = rules.videos.some((rule) => rule.enhancedVideoControls) ? enhanceVideoControls() : null;

    let scheduled = false;
    function patch() {
      scheduled = false;
      if (imageSelectors || rewrites.length) {
        patchImages(rules.images, imageSelectors, rewrites, schedulePatch);
      }
      if (hasVideoRules) {
        patchVideos(rules, schedulePatch, refreshEnhancedVideo);
      }
    }
    function schedulePatch() {
      if (!scheduled) {
        scheduled = true;
        if (document.hidden) {
          setTimeout(patch, 0);
        } else {
          requestAnimationFrame(patch);
        }
      }
    }
    const markers = new Set([
      imageMarker, imageWrapperMarker, galleryMarker, galleryItemMarker, videoMarker, videoPathMarker, overlayMarker, playerControlsMarker,
      articleWrapperMarker, articleEmbedMarker, articleVideoMarker
    ]);
    const observer = new MutationObserver((changes) => {
      if (changes.some(({ attributeName }) => !markers.has(attributeName))) {
        schedulePatch();
      }
    });
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
    if (imageSelectors || rewrites.length) {
      window.addEventListener("resize", schedulePatch);
      lazyImages = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) {
            nearbyImages.add(target);
          } else {
            nearbyImages.delete(target);
          }
        }
        schedulePatch();
      }, { rootMargin: "400px 0px" });
    }
    if (hasVideoRules) {
      document.addEventListener("fullscreenchange", schedulePatch);
      for (const name of ["play", "playing", "pause", "loadedmetadata", "loadeddata", "canplay", "resize", "waiting", "ended", "emptied", "error"]) {
        document.addEventListener(name, (event) => {
          const video = event.target;
          if (!(video instanceof HTMLVideoElement)) {
            return;
          }
          if (event.type === "playing") {
            startedVideos.add(video);
          } else if (event.type === "emptied" || event.type === "error") {
            startedVideos.delete(video);
          }
          schedulePatch();
        }, true);
      }
      window.addEventListener("contextmenu", (event) => {
        if (activeVideos.has(event.target)
            || (event.target instanceof HTMLVideoElement && event.target.hasAttribute(articleVideoMarker))) {
          // Stop player menus before their handlers can cancel Firefox's menu.
          event.stopImmediatePropagation();
        }
      }, true);
    }
    if (rewrites.length) {
      document.addEventListener("load", (event) => {
        if (event.target instanceof HTMLImageElement && !event.target.hasAttribute(imageMarker)) {
          schedulePatch();
        }
      }, true);
    }
    patch();
  }

  start().catch((error) => console.error("Clean Media:", error));
})();
