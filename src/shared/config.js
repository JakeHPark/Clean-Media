const storageKey = "config";
const ruleTypes = ["images", "imageLinks", "videos", "rewrites"];
const imageLinkStyleKeys = ["hide", "restoreBrightness", "clearShadow", "clearBackdrop", "stopMotion"];
const videoToggleDefaults = { useNativeVideoControls: true, keepOriginalVideo: false, preferVideoSources: true };
const videoRuleToggleDefaults = { ...videoToggleDefaults, showNativeControlsEarly: false };
const videoSelectors = ["selector", "hideControls", "leaveSiteControlsOnWhen"];
const publishedFileFields = ["clipIdSelector", "clipIdAttribute", "clipIdPattern", "fileUrlPattern"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalizeHostname(value) {
  if (typeof value !== "string") {
    throw new Error("Enter a hostname such as example.org or *.example.org.");
  }
  const host = value.trim().toLowerCase().replace(/\.$/, "");
  if (!/^(?:\*\.)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(host)
      && !(/^\[[0-9a-f:]+\]$/.test(host) && URL.parse("http://" + host))) {
    throw new Error("Enter a hostname such as example.org or *.example.org, without a URL or port.");
  }
  return host;
}

function pageHostname(url) {
  const page = url && URL.parse(url);
  return page && ["http:", "https:"].includes(page.protocol) ? page.hostname.replace(/\.$/, "") : null;
}

function selectorError(value) {
  if (typeof value !== "string" || !value.trim()) {
    return "Enter a CSS selector.";
  }
  try {
    document.createDocumentFragment().querySelector(value);
    return "";
  } catch {
    return "Enter a valid CSS selector.";
  }
}

function patternError(pattern, flags) {
  if (!pattern) {
    return "Enter a regular expression.";
  }
  try {
    new RegExp(pattern, flags);
    return "";
  } catch (error) {
    return error.message;
  }
}

function hoverSelectorError(value) {
  if (typeof value !== "string" || !value.includes("&")) {
    return "Use & to refer to the matched image link.";
  }
  return selectorError(value.replaceAll("&", "[data-clean-media-direct-image-link]"));
}

function validateRewrites(value, path) {
  if (!Array.isArray(value)) {
    throw new Error(path + " must be an array of URL rewrite rules.");
  }
  return value.map((rule, index) => {
    const name = path + "[" + index + "]";
    if (!isObject(rule)
        || Object.keys(rule).some((key) => !["pattern", "replacement", "flags", "resizeWrapper", "excludeSelector"].includes(key))
        || typeof rule.pattern !== "string" || !rule.pattern
        || typeof rule.replacement !== "string"
        || (Object.hasOwn(rule, "flags") && typeof rule.flags !== "string")) {
      throw new Error(name + " must have a nonempty pattern, a replacement string, and optional flags.");
    }
    if (Object.hasOwn(rule, "resizeWrapper") && typeof rule.resizeWrapper !== "boolean") {
      throw new Error(name + ".resizeWrapper must be true or false.");
    }
    if (Object.hasOwn(rule, "excludeSelector") && selectorError(rule.excludeSelector)) {
      throw new Error(name + ".excludeSelector must be a valid CSS selector.");
    }
    const error = patternError(rule.pattern, rule.flags);
    if (error) {
      throw new Error(name + " has an invalid regular expression: " + error);
    }
    return rule;
  });
}

function playbackKeyError(value) {
  return typeof value !== "string" || (value.trim().startsWith("q:") && !value.trim().slice(2).trim())
    ? "Enter a name or put a query parameter name after q:."
    : "";
}

function validateEnhancedVideoControls(value, path, legacy = false) {
  if (value === false || (!legacy && value === true)) {
    return value;
  }
  const selectors = legacy ? ["videoSelector", "overlayParentSelector"] : ["overlayParentSelector"];
  const steps = ["arrowSeekSeconds", "jlSeekSeconds", "volumeStep"];
  if (!isObject(value) || Object.keys(value).some((key) => ![...selectors, ...steps, "saveKey"].includes(key))) {
    throw new Error(path + " must be a boolean or an enhanced video controls object.");
  }
  const result = {};
  for (const key of selectors) {
    if (key === "videoSelector" || Object.hasOwn(value, key)) {
      if (selectorError(value[key])) {
        throw new Error(path + "." + key + " must be a valid CSS selector.");
      }
      result[key] = value[key].trim();
    }
  }
  if (Object.hasOwn(value, "saveKey")) {
    const error = playbackKeyError(value.saveKey);
    if (error) {
      throw new Error(path + ".saveKey is invalid. " + error);
    }
    result.saveKey = value.saveKey.trim();
  }
  for (const key of steps) {
    if (Object.hasOwn(value, key)) {
      if (!Number.isFinite(value[key]) || value[key] <= 0 || (key === "volumeStep" && value[key] > 1)) {
        throw new Error(path + "." + key + (key === "volumeStep" ? " must be greater than 0 and at most 1." : " must be greater than 0."));
      }
      result[key] = value[key];
    }
  }
  return result;
}

function validateImageRules(value, path) {
  if (!Array.isArray(value)) {
    throw new Error(path + " must be an array of image rules.");
  }
  return value.map((entry, index) => {
    const name = path + "[" + index + "]";
    const rule = typeof entry === "string" ? { selector: entry } : entry;
    if (!isObject(rule) || Object.keys(rule).some((key) => !["selector", "wrapper"].includes(key))
        || selectorError(rule.selector)) {
      throw new Error(name + " must have a valid image selector.");
    }
    const wrapper = Object.hasOwn(rule, "wrapper") ? rule.wrapper : "auto";
    if (wrapper === "auto" || wrapper === "off") {
      return { selector: rule.selector.trim(), wrapper };
    }
    if (!isObject(wrapper) || Object.keys(wrapper).length !== 1 || selectorError(wrapper.selector)) {
      throw new Error(name + '.wrapper must be "auto", "off", or an object with a valid wrapper selector.');
    }
    return { selector: rule.selector.trim(), wrapper: { selector: wrapper.selector.trim() } };
  });
}

function validateVideoRules(videos, path) {
  if (!Array.isArray(videos)) {
    throw new Error(path + " must be an array of video rules.");
  }
  return videos.map((entry, index) => {
    const rule = typeof entry === "string" ? { selector: entry } : entry;
    const name = path + "[" + index + "]";
    if (!isObject(rule) || Object.keys(rule).some((key) =>
      ![...videoSelectors, "publishedFile", "enhancedVideoControls", ...Object.keys(videoRuleToggleDefaults)].includes(key))) {
      throw new Error(name + " contains an unknown video setting.");
    }
    for (const key of Object.keys(videoRuleToggleDefaults)) {
      if (Object.hasOwn(rule, key) && typeof rule[key] !== "boolean") {
        throw new Error(name + "." + key + " must be true or false.");
      }
    }
    for (const key of videoSelectors) {
      if ((key === "selector" || Object.hasOwn(rule, key)) && selectorError(rule[key])) {
        throw new Error(name + "." + key + " must be a valid CSS selector.");
      }
    }
    if (Object.hasOwn(rule, "publishedFile")) {
      const file = rule.publishedFile;
      if (!isObject(file) || Object.keys(file).some((key) => !publishedFileFields.includes(key))
          || selectorError(file.clipIdSelector)
          || (Object.hasOwn(file, "clipIdAttribute") && (typeof file.clipIdAttribute !== "string" || !file.clipIdAttribute.trim()))
          || [file.clipIdPattern, file.fileUrlPattern].some((pattern) => typeof pattern !== "string" || patternError(pattern))) {
        throw new Error(name + ".publishedFile needs a valid clip ID selector and two regular expressions.");
      }
    }
    const result = { ...rule, selector: rule.selector.trim() };
    if (Object.hasOwn(rule, "enhancedVideoControls")) {
      result.enhancedVideoControls = validateEnhancedVideoControls(rule.enhancedVideoControls, name + ".enhancedVideoControls");
    }
    return result;
  });
}

function validateRules(value, path, site = false) {
  const booleans = [...Object.keys(videoToggleDefaults), ...(site ? ["enabled"] : [])];
  // Ignore player profiles saved by the development build.
  const keys = [...ruleTypes, ...booleans, "enhancedVideoControls", "videoProfiles"];
  if (!isObject(value) || Object.keys(value).some((key) => !keys.includes(key))) {
    throw new Error(path + " contains an unknown setting or is not an object.");
  }
  const result = {
    images: validateImageRules(Object.hasOwn(value, "images") ? value.images : [], path + ".images"),
    videos: validateVideoRules(Object.hasOwn(value, "videos") ? value.videos : [], path + ".videos")
  };
  if (Object.hasOwn(value, "imageLinks")) {
    if (!Array.isArray(value.imageLinks)) {
      throw new Error(path + ".imageLinks must be an array of link rules.");
    }
    result.imageLinks = value.imageLinks.map((rule, index) => {
      if (!isObject(rule) || Object.keys(rule).some((key) => !["selector", "hoverStyles"].includes(key))
          || selectorError(rule.selector)) {
        throw new Error(path + ".imageLinks[" + index + "] must have a valid link selector.");
      }
      if (Object.hasOwn(rule, "hoverStyles")) {
        if (!isObject(rule.hoverStyles) || Object.entries(rule.hoverStyles).some(([key, value]) =>
          !imageLinkStyleKeys.includes(key) || hoverSelectorError(value))) {
          throw new Error(path + ".imageLinks[" + index + "] has invalid hover styles.");
        }
        return { selector: rule.selector.trim(), hoverStyles: rule.hoverStyles };
      }
      return { selector: rule.selector.trim() };
    });
  }
  if (Object.hasOwn(value, "rewrites")) {
    result.rewrites = validateRewrites(value.rewrites, path + ".rewrites");
  }
  if (Object.hasOwn(value, "enhancedVideoControls")) {
    result.enhancedVideoControls = validateEnhancedVideoControls(value.enhancedVideoControls, path + ".enhancedVideoControls", true);
  }
  for (const key of booleans) {
    if (Object.hasOwn(value, key)) {
      if (typeof value[key] !== "boolean") {
        throw new Error(path + "." + key + " must be true or false.");
      }
      result[key] = value[key];
    }
  }
  return result;
}

function validateConfig(value) {
  if (!isObject(value) || Object.keys(value).some((key) => !["global", "sites", "disabledDefaults", "playerCompatibility"].includes(key))) {
    throw new Error("The configuration must be an object with global and/or sites rules.");
  }
  const global = validateRules(Object.hasOwn(value, "global") ? value.global : {}, "global");
  const sites = Object.hasOwn(value, "sites") ? value.sites : {};
  if (!isObject(sites)) {
    throw new Error("sites must be an object keyed by hostname.");
  }
  return {
    global,
    sites: Object.fromEntries(Object.entries(sites).map(([host, rules]) => [
      normalizeHostname(host), validateRules(rules, "sites." + host, true)
    ]))
  };
}

function ruleScopes(config) {
  return [["", config.global], ...Object.entries(config.sites)];
}

async function readBundledConfig() {
  const response = await fetch(browser.runtime.getURL("config.json"));
  const source = await response.json();
  const { imageLayout, ...config } = source;
  const ids = new Set();
  const idsByScope = new Map();
  for (const [host, scope] of ruleScopes(source)) {
    const scopeIds = {};
    idsByScope.set(host, scopeIds);
    for (const type of ruleTypes) {
      scopeIds[type] = (scope[type] ?? []).map(({ id }) => {
        if (typeof id !== "string" || !id || ids.has(id)) {
          throw new Error("Every bundled rule needs a unique ID.");
        }
        ids.add(id);
        return id;
      });
      if (scope[type]) scope[type] = scope[type].map(({ id, ...rule }) => rule);
    }
  }
  const rules = validateConfig(config);
  const layout = imageLayout ?? {};
  if (!isObject(layout)
      || ["captionSelector", "wrapperSelector", "autoHeightSelector"].some((key) =>
        Object.hasOwn(layout, key) && selectorError(layout[key]))
      || (Object.hasOwn(layout, "partialGalleries") && (!Array.isArray(layout.partialGalleries)
        || layout.partialGalleries.some((gallery) =>
          !isObject(gallery) || selectorError(gallery.selector) || selectorError(gallery.itemSelector))))) {
    throw new Error("Invalid built-in image layout settings.");
  }
  rules.imageLayout = layout;
  for (const [host, scope] of ruleScopes(rules)) {
    for (const type of ruleTypes) {
      (scope[type] ?? []).forEach((rule, index) => { rule.id = idsByScope.get(host)[type][index]; });
    }
  }
  return rules;
}

async function readSavedConfig(value) {
  const saved = typeof value === "string" ? JSON.parse(value) : value;
  const config = validateConfig(saved);
  if (Object.hasOwn(saved, "disabledDefaults")) {
    if (!Array.isArray(saved.disabledDefaults)
        || saved.disabledDefaults.some((id) => typeof id !== "string" || !id)) {
      throw new Error("Disabled built-in rules must be listed by ID.");
    }
    config.disabledDefaults = [...new Set(saved.disabledDefaults)];
    migrateVideoToggles(config);
    migrateEnhancedVideoControls(config);
    return config;
  }

  const response = await fetch(browser.runtime.getURL("legacy-defaults.json"));
  const defaults = validateConfig(await response.json());
  function upgradeVideos(rules, original, bundled) {
    const legacySelectors = new Set(original.videos?.filter((entry) => typeof entry === "string").map((entry) => entry.trim()));
    rules.videos = rules.videos.map((rule) => {
      const replacement = legacySelectors.has(rule.selector) && bundled.videos.find(({ selector }) => selector === rule.selector);
      if (!replacement) return rule;
      const upgraded = { ...replacement };
      for (const key of Object.keys(videoToggleDefaults)) {
        if (Object.hasOwn(rules, key)) delete upgraded[key];
      }
      return upgraded;
    });
  }
  upgradeVideos(config.global, saved.global ?? {}, defaults.global);
  const originalSites = Object.fromEntries(Object.entries(saved.sites ?? {}).map(([host, rules]) => [normalizeHostname(host), rules]));
  for (const [host, rules] of Object.entries(config.sites)) {
    const builtIn = [host, "*." + host].find((pattern) => Object.hasOwn(defaults.sites, pattern));
    if (builtIn) {
      upgradeVideos(rules, originalSites[host], defaults.sites[builtIn]);
    }
  }
  migrateVideoToggles(config);
  migrateEnhancedVideoControls(config);
  separateLegacyDefaults(config, defaults);
  return config;
}

function canonicalRule(rule, type) {
  const normalized = type === "videos" ? { ...videoRuleToggleDefaults, enhancedVideoControls: false, ...rule }
    : type === "rewrites" ? { resizeWrapper: true, ...rule, flags: [...(rule.flags ?? "")].sort().join("") }
    : rule;
  return JSON.stringify(normalized, function (key, value) {
    return isObject(value) ? Object.fromEntries(Object.keys(value).sort().map((name) => [name, value[name]])) : value;
  });
}

function separateLegacyDefaults(config, defaults) {
  config.disabledDefaults = [];
  for (const [host, scope] of ruleScopes(config)) {
    const bundled = host ? defaults.sites[host] : defaults.global;
    if (!bundled) continue;
    for (const type of ruleTypes) {
      if (!scope[type] || !bundled[type]) continue;
      const signatures = new Set(bundled[type].map((rule) => canonicalRule(rule, type)));
      scope[type] = scope[type].filter((rule) => !signatures.has(canonicalRule(rule, type)));
    }
  }
}

function migrateEnhancedVideoControls(config) {
  const sites = Object.entries(config.sites).sort(([a], [b]) =>
    Number(b.startsWith("*.")) - Number(a.startsWith("*.")) || a.length - b.length);
  for (const [host, scope] of [["", config.global], ...sites]) {
    if (!Object.hasOwn(scope, "enhancedVideoControls")) continue;
    const legacy = scope.enhancedVideoControls;
    delete scope.enhancedVideoControls;
    const hostname = host.replace(/^\*\./, "");
    const inherited = host ? matchingSites(config, hostname)
      .filter(([pattern]) => pattern.startsWith("*.") && pattern !== host)
      .sort(([a], [b]) => b.length - a.length)
      .flatMap(([, site]) => site.videos)
      .concat(config.global.videos) : [];
    if (legacy) {
      const { videoSelector: selector, ...settings } = legacy;
      const existing = scope.videos.find((rule) => rule.selector === selector);
      if (existing) {
        existing.enhancedVideoControls ??= settings;
      } else {
        const base = inherited.find((rule) => rule.selector === selector) ?? { selector, useNativeVideoControls: false };
        scope.videos.push({ ...base, enhancedVideoControls: settings });
      }
    }
    for (const rule of inherited) {
      if (rule.enhancedVideoControls && !scope.videos.some(({ selector }) => selector === rule.selector)) {
        scope.videos.push({ ...rule, enhancedVideoControls: false });
      }
    }
  }
}

function migrateVideoToggles(config) {
  const keys = Object.keys(videoToggleDefaults);
  const scopes = [["", config.global], ...Object.entries(config.sites)];
  if (!scopes.some(([, scope]) => keys.some((key) => Object.hasOwn(scope, key)))) return;
  if (scopes.some(([, scope]) => Object.hasOwn(scope, "preferVideoSources"))
      && !config.global.videos.some(({ selector }) => selector === "video")) {
    config.global.videos.push({ selector: "video", useNativeVideoControls: false });
  }
  const upgrades = scopes.map(([host, scope]) => {
    const localKeys = keys.filter((key) => Object.hasOwn(scope, key));
    let videos = scope.videos;
    if (host && localKeys.length) {
      const firstMatch = new Map();
      for (const rule of rulesFor(config, host).videos) {
        if (!firstMatch.has(rule.selector)) firstMatch.set(rule.selector, rule);
      }
      videos = [...firstMatch.values()];
    }
    return videos.map((rule) => {
      const ownRule = scope.videos.includes(rule);
      const values = { ...rule };
      for (const key of keys) {
        if (Object.hasOwn(scope, key) && (!ownRule || !Object.hasOwn(rule, key))) {
          values[key] = scope[key];
        } else if (!Object.hasOwn(rule, key)) {
          const legacy = siteOverride(config, host, key) ?? config.global[key];
          if (legacy !== undefined) values[key] = legacy;
        }
      }
      return values;
    });
  });
  for (const [index, [, scope]] of scopes.entries()) {
    scope.videos = upgrades[index];
    for (const key of keys) delete scope[key];
  }
}

async function readConfig() {
  const managed = await browser.storage.managed?.get(storageKey).catch(() => null);
  if (managed && Object.hasOwn(managed, storageKey)) {
    try {
      return { config: await readSavedConfig(managed[storageKey]), managed: true };
    } catch (error) {
      return { config: null, managed: true, error: error.message };
    }
  }
  const local = await browser.storage.local.get(storageKey);
  if (Object.hasOwn(local, storageKey)) {
    return { config: await readSavedConfig(local[storageKey]), managed: false };
  }
  return { config: { ...validateConfig({}), disabledDefaults: [] }, managed: false };
}

function matchingSites(config, hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return Object.entries(config.sites)
    .filter(([pattern]) => pattern.startsWith("*.")
      ? host === pattern.slice(2) || host.endsWith(pattern.slice(1))
      : host === pattern);
}

function siteOverride(config, host, key) {
  const matches = matchingSites(config, host).filter(([, rules]) => rules[key] !== undefined);
  const exact = matches.find(([pattern]) => pattern === host);
  const mostSpecific = exact ?? matches.sort(([a], [b]) => b.length - a.length)[0];
  return mostSpecific?.[1][key];
}

function isSiteEnabled(config, host) {
  return siteOverride(config, host, "enabled") ?? true;
}

function rulesFor(config, hostname, defaults = { global: {}, sites: {} }) {
  const sites = matchingSites(config, hostname);
  const builtinSites = matchingSites(defaults, hostname);
  const priorities = [...new Set([...sites, ...builtinSites].map(([host]) => host))].sort((a, b) => {
    return Number(a.startsWith("*.")) - Number(b.startsWith("*.")) || b.length - a.length;
  });
  const disabled = new Set(config.disabledDefaults);
  const rules = (type, own, bundled) => [
    ...(own?.[type] ?? []),
    ...(bundled?.[type] ?? []).filter(({ id }) => !disabled.has(id)).map(({ id, ...rule }) => rule)
  ];
  const siteRules = (type, hosts) => hosts.flatMap((host) => rules(type, config.sites[host], defaults.sites[host]));
  return {
    images: [...siteRules("images", priorities), ...rules("images", config.global, defaults.global)],
    imageLayout: defaults.imageLayout ?? {},
    imageLinks: [...siteRules("imageLinks", priorities), ...rules("imageLinks", config.global, defaults.global)],
    videos: [...siteRules("videos", priorities), ...rules("videos", config.global, defaults.global)],
    rewrites: [...rules("rewrites", config.global, defaults.global),
      ...siteRules("rewrites", [...new Set([...sites, ...builtinSites].map(([host]) => host))])]
  };
}
