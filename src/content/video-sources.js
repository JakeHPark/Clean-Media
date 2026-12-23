const videoFallbackMarker = "data-clean-media-video-fallback";
const videoSourceChanges = new WeakMap();

function mediaSourceURL(element) {
  const src = element.getAttribute("src")?.trim();
  return src ? URL.parse(src, element.baseURI) : null;
}

function preferChildVideoSources() {
  for (const video of document.querySelectorAll("video[src]:has(> source[src])")) {
    const original = mediaSourceURL(video);
    if (video.srcObject || video.mediaKeys || original?.protocol === "blob:") {
      continue;
    }
    const sources = [...video.children].filter((child) =>
      child instanceof HTMLSourceElement && !child.hasAttribute(videoFallbackMarker));
    const preferred = sources.find((source) => mediaSourceURL(source)
      && (!source.type || video.canPlayType(source.type))
      && (!source.media || matchMedia(source.media).matches));
    const destination = preferred && mediaSourceURL(preferred);
    const previous = videoSourceChanges.get(video);
    if (!destination || destination.protocol === "blob:" || original?.href === destination.href
        || (previous?.original === original?.href && previous?.preferred === destination.href)) {
      previous?.fallback?.remove();
      continue;
    }

    // Let Firefox try the child sources in order, with the original URL as a final fallback.
    previous?.fallback?.remove();
    let fallback = null;
    if (original) {
      fallback = document.createElement("source");
      fallback.src = original.href;
      fallback.setAttribute(videoFallbackMarker, "");
      sources.at(-1).after(fallback);
    }
    videoSourceChanges.set(video, { original: original?.href, preferred: destination.href, fallback });
    const wasPlaying = !video.paused;
    video.removeAttribute("src");
    video.load();
    if (wasPlaying) {
      void video.play().catch(() => {});
    }
  }
}
