const articleVideoMarker = "data-clean-media-article-video";
const articleEmbedMarker = "data-clean-media-article-embed";
const articleWrapperMarker = "data-clean-media-article-wrapper";
const articlePlayers = new WeakMap();

function hasArticleVideo(wrapper) {
  const article = articlePlayers.get(wrapper);
  if (article?.video && !wrapper.contains(article.video)) {
    article.restore();
  }
  return Boolean(article?.video);
}

function findPublishedClip(matches) {
  const clips = new Map();
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    let pending;
    try {
      pending = [JSON.parse(script.textContent)];
    } catch {
      continue;
    }
    while (pending.length) {
      const data = pending.pop();
      if (!data || typeof data !== "object") {
        continue;
      }
      if ([data["@type"]].flat().includes("VideoObject") && typeof data.contentUrl === "string") {
        const url = URL.parse(data.contentUrl, document.baseURI);
        if (url && ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && matches(url.href)) {
          clips.set(url.href, { url: url.href, title: typeof data.name === "string" ? data.name : "Article video" });
        }
      }
      for (const entry of Object.values(data)) {
        if (entry && typeof entry === "object") {
          pending.push(entry);
        }
      }
    }
  }
  return clips.size === 1 ? clips.values().next().value : null;
}

function tryArticleVideo(wrapper, publishedFile, original, stillReady, schedulePatch) {
  const isFullscreen = () => document.fullscreenElement?.contains(original);
  if (original.paused || !original.currentSrc || !Number.isFinite(original.duration) || isFullscreen()
      || wrapper.matches("html, body, main")) {
    return;
  }
  const source = original.currentSrc;
  const previous = articlePlayers.get(wrapper);
  if (previous?.video || previous?.pending || (previous?.original === original && previous.source === source)) {
    return;
  }
  let embed = original;
  while (embed.parentElement !== wrapper) {
    embed = embed.parentElement;
  }

  const article = { wrapper, embed, original, source, pending: true, video: null };
  articlePlayers.set(wrapper, article);
  const isCurrent = () => articlePlayers.get(wrapper) === article
    && wrapper.isConnected && wrapper.contains(embed) && embed.contains(original)
    && !original.error && !original.ended && original.currentSrc === source;
  let interrupted = false;
  const canSwitch = () => {
    const ready = !isFullscreen() && stillReady();
    interrupted ||= !ready;
    return ready;
  };
  void (async () => {
    const direct = URL.parse(source);
    if (direct && ["http:", "https:", "blob:"].includes(direct.protocol) && !direct.username && !direct.password) {
      const title = original.getAttribute("aria-label") || "Video";
      if (await useArticleVideo(article, { url: direct.href, title }, isCurrent, canSwitch)) {
        return;
      }
    }
    if (!publishedFile || !isCurrent() || !canSwitch()) {
      return;
    }
    const idPattern = new RegExp(publishedFile.clipIdPattern);
    const urlPattern = new RegExp(publishedFile.fileUrlPattern);
    const readId = () => wrapper.querySelector(publishedFile.clipIdSelector)
      ?.getAttribute(publishedFile.clipIdAttribute ?? "id")?.match(idPattern)?.[1];
    const id = readId();
    const clip = id && findPublishedClip((url) => url !== source && url.match(urlPattern)?.[1] === id);
    if (clip) {
      await useArticleVideo(article, clip, () => isCurrent() && readId() === id, canSwitch);
    }
  })().catch((error) => {
    console.warn("Clean Media could not open a separate video player:", error);
  }).finally(() => {
    article.pending = false;
    // A temporary player state can block the handoff without invalidating the source.
    if (interrupted && !article.video && articlePlayers.get(wrapper) === article) {
      articlePlayers.delete(wrapper);
    }
    schedulePatch();
  });
}

function waitForArticleMedia(video, type) {
  return new Promise((resolve) => {
    const timeout = AbortSignal.timeout(8000);
    function finish(event) {
      timeout.removeEventListener("abort", finish);
      video.removeEventListener(type, finish);
      video.removeEventListener("error", finish);
      resolve(event.type === type);
    }
    timeout.addEventListener("abort", finish);
    video.addEventListener(type, finish);
    video.addEventListener("error", finish);
  });
}

async function useArticleVideo(article, clip, isCurrent, stillReady) {
  const { wrapper, embed, original } = article;
  const video = document.createElement("video");
  video.setAttribute(articleVideoMarker, "");
  video.setAttribute("aria-label", clip.title);
  video.preload = "auto";
  video.controls = true;
  video.playsInline = true;
  // Keep native control interactions from reaching the old player's delegated handlers.
  for (const name of ["input", "change", "click", "pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend"]) {
    video.addEventListener(name, (event) => event.stopPropagation());
  }
  const loaded = waitForArticleMedia(video, "loadeddata");
  video.src = clip.url;

  let adopted = false;
  try {
    if (!await loaded || !isCurrent() || !stillReady() || !video.videoWidth || !Number.isFinite(video.duration)
        || !video.seekable.length || Math.abs(original.duration - video.duration) > 2) {
      return;
    }

    if (original.currentTime > 0) {
      const seeked = waitForArticleMedia(video, "seeked");
      video.currentTime = Math.min(original.currentTime, video.duration);
      if (video.seeking && !await seeked) {
        return;
      }
    }
    if (!isCurrent() || !stillReady() || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return;
    }

    const wasPlaying = !original.paused;
    const wasInert = embed.inert;
    const stopEmbeddedPlayback = (event) => {
      if (event.target instanceof HTMLMediaElement && event.target !== video) {
        event.target.pause();
      }
    };
    const restoreEmbed = () => {
      if (article.video !== video) {
        return;
      }
      article.video = null;
      wrapper.removeEventListener("play", stopEmbeddedPlayback, true);
      embed.removeAttribute(articleEmbedMarker);
      embed.inert = wasInert;
      wrapper.removeAttribute(articleWrapperMarker);
      video.remove();
      video.removeAttribute("src");
      video.load();
      if (wasPlaying && isCurrent()) {
        original.play().catch(() => {});
      }
    };
    video.muted = original.muted;
    video.volume = original.volume;
    video.playbackRate = original.playbackRate;
    video.addEventListener("error", restoreEmbed, { once: true });

    article.restore = restoreEmbed;
    article.video = video;
    wrapper.addEventListener("play", stopEmbeddedPlayback, true);
    embed.setAttribute(articleEmbedMarker, "");
    embed.inert = true;
    wrapper.setAttribute(articleWrapperMarker, getComputedStyle(wrapper).position);
    wrapper.append(video);
    original.pause();
    adopted = true;
    if (wasPlaying) {
      try {
        await video.play();
      } catch {
        restoreEmbed();
      }
    }
    return true;
  } finally {
    if (!adopted) {
      video.removeAttribute("src");
      video.load();
    }
  }
}
