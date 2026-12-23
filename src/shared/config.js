const storageKey = "config";
const selectorTypes = ["images", "videos"];
const ruleTypes = [...selectorTypes, "rewrites"];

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
        || Object.keys(rule).some((key) => !["pattern", "replacement", "flags"].includes(key))
        || typeof rule.pattern !== "string" || !rule.pattern
        || typeof rule.replacement !== "string"
        || (Object.hasOwn(rule, "flags") && typeof rule.flags !== "string")) {
      throw new Error(name + " must have a nonempty pattern, a replacement string, and optional flags.");
    }
    const error = patternError(rule.pattern, rule.flags);
    if (error) {
      throw new Error(name + " has an invalid regular expression: " + error);
    }
    return rule;
  });
}

function validateRules(value, path, site = false) {
  const keys = site ? [...ruleTypes, "enabled"] : ruleTypes;
  if (!isObject(value) || Object.keys(value).some((key) => !keys.includes(key))) {
    throw new Error(path + " contains an unknown setting or is not an object.");
  }
  const result = Object.fromEntries(selectorTypes.map((type) => {
    const selectors = Object.hasOwn(value, type) ? value[type] : [];
    if (!Array.isArray(selectors)) {
      throw new Error(path + "." + type + " must be an array of CSS selector strings.");
    }
    return [type, [...new Set(selectors.map((selector) => {
      if (selectorError(selector)) {
        throw new Error(path + "." + type + " has an invalid CSS selector: " + selector);
      }
      return selector.trim();
    }))]];
  }));
  if (Object.hasOwn(value, "rewrites")) {
    result.rewrites = validateRewrites(value.rewrites, path + ".rewrites");
  }
  if (site && Object.hasOwn(value, "enabled")) {
    if (typeof value.enabled !== "boolean") {
      throw new Error(path + ".enabled must be true or false.");
    }
    result.enabled = value.enabled;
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

async function readConfig() {
  const managed = await browser.storage.managed.get(storageKey).catch(() => ({}));
  if (Object.hasOwn(managed, storageKey)) {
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
  const response = await fetch(browser.runtime.getURL("config.json"));
  return { config: validateConfig(await response.json()), managed: false };
}

function matchingSites(config, hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return Object.entries(config.sites)
    .filter(([pattern]) => pattern.startsWith("*.") ? host.endsWith(pattern.slice(1)) : host === pattern);
}

function isSiteEnabled(config, host) {
  const matches = matchingSites(config, host).filter(([, rules]) => rules.enabled !== undefined);
  const exact = matches.find(([pattern]) => pattern === host);
  const mostSpecific = exact ?? matches.sort(([a], [b]) => b.length - a.length)[0];
  return mostSpecific?.[1].enabled ?? true;
}

function rulesFor(config, hostname) {
  const siteRules = matchingSites(config, hostname).map(([, rules]) => rules);
  const scopes = [config.global, ...siteRules];
  return {
    images: [...new Set(scopes.flatMap((rules) => rules.images))],
    videos: [...new Set(scopes.flatMap((rules) => rules.videos))],
    rewrites: scopes.flatMap((rules) => rules.rewrites ?? [])
  };
}
