const videoFeedbackMarker = "data-clean-media-video-feedback";

function enhanceVideoControls() {
  const keys = new Set(["arrowleft", "arrowright", "j", "l", "k", " ", "m", "arrowup", "arrowdown"]);
  let video;
  let rule;
  let listeners;
  let positionKey;
  let lastSavedTime;
  let overlay;
  let overlayTimer;

  function hideOverlay() {
    clearTimeout(overlayTimer);
    overlay?.remove();
    overlay = undefined;
  }

  function showOverlay(message) {
    const { overlayParentSelector } = rule.enhancedVideoControls;
    const fullscreen = document.fullscreenElement;
    const parent = fullscreen ?? (overlayParentSelector && document.querySelector(overlayParentSelector));
    const { left, top, width, height } = (parent || video).getBoundingClientRect();
    const container = fullscreen || document.documentElement;
    if (overlay?.parentElement !== container) {
      hideOverlay();
      overlay = document.createElement("div");
      overlay.setAttribute(videoFeedbackMarker, "");
      overlay.setAttribute("role", "status");
      container.append(overlay);
    }
    overlay.style.left = `${left + width / 2}px`;
    overlay.style.top = `${top + height / 2}px`;
    overlay.textContent = message;
    clearTimeout(overlayTimer);
    overlayTimer = setTimeout(hideOverlay, 1000);
  }

  function currentPositionKey() {
    const { saveKey } = rule.enhancedVideoControls;
    const videoSelector = rule.selector;
    if (saveKey?.startsWith("q:")) {
      const param = saveKey.slice(2).trim();
      const value = new URLSearchParams(location.search).get(param);
      if (value) {
        return `cm-evc::q:${param}=${value}`;
      }
    } else if (saveKey) {
      return `cm-evc::${saveKey}`;
    }
    const source = video.currentSrc || video.src || videoSelector;
    return `cm-evc::${location.origin}${location.pathname}::${videoSelector}::${source}`;
  }

  function restorePosition() {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) {
      return;
    }
    const key = currentPositionKey();
    if (key === positionKey) {
      return;
    }
    positionKey = key;
    lastSavedTime = undefined;
    try {
      const saved = Number.parseFloat(localStorage.getItem(key));
      if (Number.isFinite(saved) && saved >= 0 && Number.isFinite(video.duration)) {
        video.currentTime = Math.min(saved, Math.max(video.duration - 1, 0));
      }
    } catch {
      // Playback controls still work when site storage is unavailable.
    }
  }

  function savePosition() {
    if (!video || !positionKey || video.readyState < HTMLMediaElement.HAVE_METADATA
        || positionKey !== currentPositionKey()) {
      return;
    }
    const time = video.currentTime;
    if (!Number.isFinite(time) || time < 0 || time === lastSavedTime) {
      return;
    }
    try {
      localStorage.setItem(positionKey, String(time));
      lastSavedTime = time;
    } catch {
      // The site can have storage disabled or be over quota.
    }
  }

  function refreshTarget(target, targetRule) {
    if (video === target && rule === targetRule) {
      return;
    }
    listeners?.abort();
    hideOverlay();
    video = target;
    rule = targetRule;
    positionKey = undefined;
    if (!video) {
      return;
    }
    listeners = new AbortController();
    const { signal } = listeners;
    video.addEventListener("loadedmetadata", restorePosition, { signal });
    video.addEventListener("emptied", () => { positionKey = undefined; }, { signal });
    for (const name of ["timeupdate", "seeked", "pause", "ended", "ratechange"]) {
      video.addEventListener(name, savePosition, { signal });
    }
    restorePosition();
  }

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (!keys.has(key) || event.defaultPrevented || event.isComposing
        || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
        || event.composedPath().some((node) => node instanceof HTMLElement
          && (node.isContentEditable || node.matches("input, textarea, select, button, [role=textbox]")))) {
      return;
    }
    if (!video?.isConnected) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    restorePosition();

    const { arrowSeekSeconds = 5, jlSeekSeconds = 10, volumeStep = 0.1 } = rule.enhancedVideoControls;
    const seeks = {
      arrowleft: -arrowSeekSeconds,
      arrowright: arrowSeekSeconds,
      j: -jlSeekSeconds,
      l: jlSeekSeconds
    };
    if (Object.hasOwn(seeks, key)) {
      const delta = seeks[key];
      const max = Number.isFinite(video.duration) ? video.duration : Infinity;
      video.currentTime = Math.max(0, Math.min(max, video.currentTime + delta));
      showOverlay(`${delta < 0 ? "⏪" : "⏩"} ${Math.abs(delta)}s`);
    } else if (key === "k" || key === " ") {
      if (!event.repeat) {
        if (video.paused) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      }
    } else if (key === "m") {
      if (!event.repeat) {
        video.muted = !video.muted;
        showOverlay(video.muted ? "🔇 Muted" : `🔊 ${Math.round(video.volume * 100)}%`);
      }
    } else {
      const delta = key === "arrowup" ? volumeStep : -volumeStep;
      video.volume = Math.max(0, Math.min(1, video.volume + delta));
      showOverlay(`${delta < 0 ? "🔉" : "🔊"} ${Math.round(video.volume * 100)}%`);
    }
  }, true);
  window.addEventListener("pagehide", savePosition);
  document.addEventListener("fullscreenchange", hideOverlay);
  return refreshTarget;
}
