let pendingWrite = Promise.resolve();

function queueConfigChange(change) {
  const write = pendingWrite.then(async () => {
    const { config, managed, error } = await readConfig();
    if (managed || !config) {
      throw new Error(error ?? "These settings are managed by a Firefox configuration file.");
    }
    return change(config);
  });
  pendingWrite = write.catch(() => {});
  return write;
}

function updateConfig(change) {
  return queueConfigChange(async (config) => {
    const updated = await change(config) ?? config;
    await browser.storage.local.set({ [storageKey]: JSON.stringify(updated, null, 2) + "\n" });
    return updated;
  });
}

async function mediaRules(sender) {
  const { config, error } = await readConfig();
  if (error) {
    console.error("Clean Media managed configuration:", error);
  }
  if (!config) {
    return null;
  }
  const host = new URL(sender.url).hostname.replace(/\.$/, "");
  const topHost = pageHostname(sender.tab?.url);
  if ((topHost && !isSiteEnabled(config, topHost)) || !isSiteEnabled(config, host)) {
    return null;
  }
  return rulesFor(config, host, await readBundledConfig());
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (message === "get-media-rules" && sender.url) {
    return mediaRules(sender);
  }
  if (!sender.url?.startsWith(browser.runtime.getURL(""))) {
    return undefined;
  }
  if (message?.type === "import-media-config") {
    return updateConfig(() => readSavedConfig(message.json));
  }
  if (message?.type === "reset-media-config") {
    return queueConfigChange(async () => {
      await browser.storage.local.remove(storageKey);
      return { ...validateConfig({}), disabledDefaults: [] };
    });
  }
  if (message?.type === "save-media-rules") {
    return updateConfig(async (config) => {
      const rules = validateRules(message.rules, "Rules");
      const changes = message.defaultChanges ?? {};
      if (!isObject(changes)) throw new Error("Invalid built-in rule settings.");
      if (Object.keys(changes).length) {
        const defaults = await readBundledConfig();
        const ids = new Set(ruleScopes(defaults).flatMap(([, scope]) =>
          ruleTypes.flatMap((type) => (scope[type] ?? []).map(({ id }) => id))));
        const disabled = new Set(config.disabledDefaults);
        for (const [id, enabled] of Object.entries(changes)) {
          if (!ids.has(id) || typeof enabled !== "boolean") {
            throw new Error("Invalid built-in rule setting.");
          }
          if (enabled) disabled.delete(id);
          else disabled.add(id);
        }
        config.disabledDefaults = [...disabled];
      }
      if (message.host === "") {
        config.global = rules;
      } else {
        const host = normalizeHostname(message.host);
        const previous = config.sites[host];
        if (previous?.enabled !== undefined) {
          rules.enabled = previous.enabled;
        }
        config.sites = { ...config.sites, [host]: rules };
      }
    });
  }
  if (message?.type === "set-media-enabled") {
    return updateConfig((config) => {
      const host = normalizeHostname(message.host);
      if (host.startsWith("*.") || typeof message.enabled !== "boolean") {
        throw new Error("Choose an exact hostname and an enabled state.");
      }
      const previous = Object.hasOwn(config.sites, host) ? config.sites[host] : {};
      config.sites = { ...config.sites, [host]: { ...previous, enabled: message.enabled } };
    });
  }
  return undefined;
});
