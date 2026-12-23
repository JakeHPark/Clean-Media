const storageKey = "config";
const ruleTypes = ["images", "videos", "rewrites"];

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

function validateEnhancedVideoControls(value, path) {
  if (value === false) {
    return false;
  }
  const selectors = ["videoSelector", "overlayParentSelector"];
  const steps = ["arrowSeekSeconds", "jlSeekSeconds", "volumeStep"];
  if (!isObject(value) || Object.keys(value).some((key) => ![...selectors, ...steps, "saveKey"].includes(key))) {
    throw new Error(path + " must be false or an enhanced video controls object.");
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

function validateRules(value, path, site = false) {
  const booleans = site ? ["preferVideoSources", "enabled"] : ["preferVideoSources"];
  const keys = [...ruleTypes, ...booleans, "enhancedVideoControls"];
  if (!isObject(value) || Object.keys(value).some((key) => !keys.includes(key))) {
    throw new Error(path + " contains an unknown setting or is not an object.");
  }
  const videos = Object.hasOwn(value, "videos") ? value.videos : [];
  if (!Array.isArray(videos)) {
    throw new Error(path + ".videos must be an array of CSS selector strings.");
  }
  const result = {
    images: validateImageRules(Object.hasOwn(value, "images") ? value.images : [], path + ".images"),
    videos: [...new Set(videos.map((selector) => {
      if (selectorError(selector)) {
        throw new Error(path + ".videos has an invalid CSS selector: " + selector);
      }
      return selector.trim();
    }))]
  };
  if (Object.hasOwn(value, "rewrites")) {
    result.rewrites = validateRewrites(value.rewrites, path + ".rewrites");
  }
  if (Object.hasOwn(value, "enhancedVideoControls")) {
    result.enhancedVideoControls = validateEnhancedVideoControls(value.enhancedVideoControls, path + ".enhancedVideoControls");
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
  if (!isObject(value) || Object.keys(value).some((key) => key !== "global" && key !== "sites")) {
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

function parseConfig(value) {
  return validateConfig(typeof value === "string" ? JSON.parse(value) : value);
}

async function readBundledConfig() {
  const response = await fetch(browser.runtime.getURL("config.json"));
  return validateConfig(await response.json());
}

async function readConfig() {
  const managed = await browser.storage.managed?.get(storageKey).catch(() => null);
  if (managed && Object.hasOwn(managed, storageKey)) {
    try {
      return { config: parseConfig(managed[storageKey]), managed: true };
    } catch (error) {
      return { config: null, managed: true, error: error.message };
    }
  }
  const local = await browser.storage.local.get(storageKey);
  if (Object.hasOwn(local, storageKey)) {
    return { config: parseConfig(local[storageKey]), managed: false };
  }
  return { config: await readBundledConfig(), managed: false };
}

function matchingSites(config, hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return Object.entries(config.sites)
    .filter(([pattern]) => pattern.startsWith("*.") ? host.endsWith(pattern.slice(1)) : host === pattern);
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

function rulesFor(config, hostname) {
  const sites = matchingSites(config, hostname);
  const scopes = [config.global, ...sites.map(([, rules]) => rules)];
  const imageScopes = sites.slice().sort(([a], [b]) => {
    return Number(a.startsWith("*.")) - Number(b.startsWith("*.")) || b.length - a.length;
  });
  return {
    images: [...imageScopes.flatMap(([, rules]) => rules.images), ...config.global.images],
    videos: [...new Set(scopes.flatMap((rules) => rules.videos))],
    rewrites: scopes.flatMap((rules) => rules.rewrites ?? []),
    preferVideoSources: siteOverride(config, hostname, "preferVideoSources") ?? config.global.preferVideoSources ?? true,
    enhancedVideoControls: siteOverride(config, hostname, "enhancedVideoControls") ?? config.global.enhancedVideoControls ?? false
  };
}
