const articleVideoMarker = "data-clean-media-article-video";
const articleEmbedMarker = "data-clean-media-article-embed";
const articlePlayers = new WeakMap();
const onNYPost = /(?:^|\.)nypost\.com\.?$/.test(location.hostname);

function findArticleVideo(data, mediaId) {
  if (Array.isArray(data)) {
    for (const item of data) {
      const match = findArticleVideo(item, mediaId);
      if (match) {
        return match;
      }
    }
    return null;
  }
  if (!data || typeof data !== "object") {
    return null;
  }
  if ([data["@type"]].flat().includes("VideoObject") && typeof data.contentUrl === "string") {
    const url = URL.parse(data.contentUrl);
    const file = url?.pathname.match(/^\/videos\/([a-z0-9]+)-[a-z0-9]+\.mp4$/i);
    if (url?.origin === "https://cdn.jwplayer.com" && file?.[1] === mediaId) {
      return { url: url.href, title: typeof data.name === "string" ? data.name : "Article video" };
    }
  }
  return findArticleVideo(data.video, mediaId) ?? findArticleVideo(data["@graph"], mediaId);
}

function articlePlayerFor(target) {
  if (!onNYPost) {
    return null;
  }
  const wrapper = target.closest(".nyp-video-player");
  if (!wrapper) {
    return null;
  }
  if (articlePlayers.has(wrapper)) {
    return articlePlayers.get(wrapper);
  }
  const embed = wrapper.querySelector(":scope > .nyp-video-player__video-container");
  const placement = embed?.querySelector('[id^="jw-player-"]');
  const mediaId = placement?.id.match(/^jw-player-[a-z0-9]+-([a-z0-9]+)-[a-z0-9]+$/i)?.[1];
  if (!mediaId) {
    return null;
  }
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const clip = findArticleVideo(JSON.parse(script.textContent), mediaId);
      if (clip) {
        const article = { wrapper, embed, clip, attempted: false, video: null };
        articlePlayers.set(wrapper, article);
        return article;
      }
    } catch {
      // Publishers can include more than one metadata block.
    }
  }
  articlePlayers.set(wrapper, null);
  return null;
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

async function useArticleVideo(article, original) {
  if (article.attempted || original.paused || !article.embed.contains(original)) {
    return;
  }
  article.attempted = true;
  const source = original.currentSrc;

  const video = document.createElement("video");
  video.setAttribute(articleVideoMarker, "");
  video.setAttribute("aria-label", article.clip.title);
  video.preload = "auto";
  video.controls = true;
  video.playsInline = true;
  const loaded = waitForArticleMedia(video, "loadeddata");
  video.src = article.clip.url;

  let adopted = false;
  try {
    if (!await loaded || !video.videoWidth || !Number.isFinite(video.duration)
        || !Number.isFinite(original.duration) || original.currentSrc !== source
        || Math.abs(original.duration - video.duration) > 2) {
      return;
    }

    if (original.currentTime > 0) {
      const seeked = waitForArticleMedia(video, "seeked");
      video.currentTime = Math.min(original.currentTime, video.duration);
      if (video.seeking && !await seeked) {
        return;
      }
    }
    if (!article.wrapper.isConnected || !article.embed.contains(original) || original.currentSrc !== source
        || original.error || original.ended || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return;
    }

    const wasPlaying = !original.paused;
    const wasInert = article.embed.inert;
    const stopEmbeddedPlayback = (event) => {
      if (event.target instanceof HTMLMediaElement) {
        event.target.pause();
      }
    };
    video.muted = original.muted;
    video.volume = original.volume;
    video.playbackRate = original.playbackRate;
    video.addEventListener("error", () => {
      article.video = null;
      article.embed.removeEventListener("play", stopEmbeddedPlayback, true);
      article.embed.removeAttribute(articleEmbedMarker);
      article.embed.inert = wasInert;
      video.remove();
    }, { once: true });

    article.video = video;
    article.embed.addEventListener("play", stopEmbeddedPlayback, true);
    article.embed.setAttribute(articleEmbedMarker, "");
    article.embed.inert = true;
    article.wrapper.append(video);
    original.pause();
    adopted = true;
    if (wasPlaying) {
      // A browser may require another gesture for the replacement element.
      await video.play().catch(() => {});
    }
  } finally {
    if (!adopted) {
      video.removeAttribute("src");
      video.load();
    }
  }
}
