const scope = document.querySelector("#scope");
const form = document.querySelector("#settings");
const addSite = document.querySelector("#add-site");
const siteHost = document.querySelector("#site-host");
const ruleEditor = document.querySelector("#rule-editor");
const status = document.querySelector("#status");
const saveStatus = document.querySelector("#save-status");
const configFile = document.querySelector("#config-file");
const importButton = document.querySelector("#import-config");
const exportButton = document.querySelector("#export-config");
const resetButton = document.querySelector("#reset-config");
const resetDialog = document.querySelector("#reset-confirmation");
const transferStatus = document.querySelector("#transfer-status");
const drafts = new Map();
let config;
let defaults;
let managed = false;

function setBusy(busy) {
  ruleEditor.disabled = busy || managed;
  scope.disabled = busy;
  siteHost.disabled = busy;
  importButton.disabled = busy || managed;
  exportButton.disabled = busy;
  resetButton.disabled = busy || managed;
}

function draftFor(host) {
  if (!drafts.has(host)) {
    const saved = host ? Object.hasOwn(config.sites, host) && config.sites[host] : config.global;
    const draft = {
      defaultChanges: {},
      images: (saved?.images ?? []).map((rule) => ({ ...rule })),
      imageLinks: (saved?.imageLinks ?? []).map((rule) => ({ ...rule })),
      videos: (saved?.videos ?? []).map((rule) => ({ ...rule })),
      rewrites: (saved?.rewrites ?? []).map((rule) => ({ ...rule }))
    };
    drafts.set(host, draft);
  }
  return drafts.get(host);
}

function renderScope(host) {
  const hosts = new Set([...Object.keys(defaults.sites), ...Object.keys(config.sites), ...drafts.keys()]);
  if (host) {
    hosts.add(host);
  }
  hosts.delete("");
  scope.replaceChildren(new Option("Global settings", ""), ...[...hosts].sort().map((host) => new Option(host, host)));
  scope.value = host;
  const url = new URL(location.href);
  if (host) {
    url.searchParams.set("site", host);
  } else {
    url.searchParams.delete("site");
  }
  history.replaceState(null, "", url);

  document.querySelector("#scope-title").textContent = host || "Global rules";
  document.querySelector("#scope-help").textContent = host
    ? "Edit custom rules or turn built-in rules on and off. Open Global settings to see built-in rules that apply across sites."
    : "Built-in rules update with Clean Media. Copy a rule to make an editable version.";
  saveStatus.textContent = "";
  for (const type of ruleTypes) {
    renderList(type);
    renderBundledRules(type);
  }
}

function readEnhancedControlSettings(inputs) {
  const settings = {};
  for (const input of inputs) {
    const value = input.value.trim();
    let error = "";
    if (input.name === "overlayParentSelector" && value) {
      error = selectorError(value);
    } else if (input.name === "saveKey") {
      error = playbackKeyError(value);
    } else if (input.type === "number" && value && input.valueAsNumber <= 0) {
      error = "Enter a number greater than zero.";
    }
    input.setCustomValidity(error);
    if (value) {
      settings[input.name] = input.name === "volumeStep" ? input.valueAsNumber / 100
        : input.type === "number" ? input.valueAsNumber : value;
    }
  }
  return Object.keys(settings).length ? settings : true;
}

function removeRule(type, index) {
  draftFor(scope.value)[type].splice(index, 1);
  renderList(type);
  const nextRow = document.querySelector("#" + type).children[index];
  (nextRow?.querySelector("input") ?? document.querySelector('[data-type="' + type + '"]')).focus();
}

function videoRow(items, index) {
  const row = document.querySelector("#video-row").content.firstElementChild.cloneNode(true);
  const rule = items[index];
  const toggles = Object.keys(videoRuleToggleDefaults);
  const advanced = row.querySelector("details");
  const nativeFields = row.querySelector(".native-video-settings");
  const fields = row.querySelector(".published-file");
  const enhancedFields = row.querySelector(".enhanced-video-settings");
  const enhancedInputs = enhancedFields.querySelectorAll("input");
  const enabled = row.elements.enhancedVideoControls;
  row.querySelector("legend").textContent = "Video rule " + (index + 1);
  for (const key of videoSelectors) {
    row.elements[key].value = rule[key] ?? "";
  }
  for (const key of toggles) {
    row.elements[key].checked = rule[key] ?? videoRuleToggleDefaults[key];
  }
  enabled.checked = Boolean(rule.enhancedVideoControls);
  for (const input of enhancedInputs) {
    const value = rule.enhancedVideoControls?.[input.name];
    input.value = input.name === "volumeStep" && value !== undefined ? value * 100 : value ?? "";
  }
  for (const key of publishedFileFields) {
    row.elements[key].value = rule.publishedFile?.[key] ?? "";
  }
  function syncRule() {
    for (const key of toggles) {
      rule[key] = row.elements[key].checked;
    }
    nativeFields.hidden = nativeFields.disabled = !rule.useNativeVideoControls;
    advanced.hidden = !rule.useNativeVideoControls && !enabled.checked;
    for (const key of videoSelectors) {
      if (key !== "selector" && nativeFields.disabled) {
        continue;
      }
      const input = row.elements[key];
      const value = input.value.trim();
      const error = key === "selector" || value ? selectorError(value) : "";
      input.setCustomValidity(error);
      if (key === "selector" || (value && !error)) {
        rule[key] = value;
      } else if (!value) {
        delete rule[key];
      }
    }
    enhancedFields.hidden = enhancedFields.disabled = !enabled.checked;
    if (enabled.checked) {
      rule.enhancedVideoControls = readEnhancedControlSettings(enhancedInputs);
    } else {
      delete rule.enhancedVideoControls;
    }
    fields.hidden = fields.disabled = !rule.keepOriginalVideo;
    if (!rule.keepOriginalVideo) {
      return;
    }
    const hasFallback = publishedFileFields.some((key) => row.elements[key].value.trim());
    if (!hasFallback) {
      for (const input of fields.querySelectorAll("input")) {
        input.setCustomValidity("");
      }
      delete rule.publishedFile;
      return;
    }
    const file = {};
    for (const key of publishedFileFields) {
      const input = row.elements[key];
      const value = input.value.trim();
      if (key === "clipIdAttribute") {
        if (value) file[key] = value;
      } else {
        file[key] = value;
        input.setCustomValidity(key === "clipIdSelector" ? selectorError(value) : patternError(value));
      }
    }
    if (fields.checkValidity()) {
      rule.publishedFile = file;
    }
  }
  row.addEventListener("input", syncRule);
  row.addEventListener("invalid", (event) => {
    const details = event.target.closest("details");
    if (details) details.open = true;
  }, true);
  syncRule();
  setRuleOrder(row, "videos", items, index);
  return row;
}

function setRuleOrder(row, type, items, index) {
  for (const [button, offset] of [[".move-up", -1], [".move-down", 1]]) {
    const move = row.querySelector(button);
    move.disabled = !items[index + offset];
    move.addEventListener("click", () => {
      const next = index + offset;
      [items[index], items[next]] = [items[next], items[index]];
      renderList(type);
      document.querySelector("#" + type).children[next].querySelector("input").focus();
    });
  }
}

function imageRow(items, index) {
  const row = document.querySelector("#image-row").content.firstElementChild.cloneNode(true);
  const rule = items[index];
  const selector = row.elements.selector;
  const wrapper = row.elements.wrapper;
  const wrapperSelector = row.elements.wrapperSelector;
  row.querySelector("legend").textContent = "Image rule " + (index + 1);
  selector.value = rule.selector;
  wrapper.value = typeof rule.wrapper === "string" ? rule.wrapper : "match";
  wrapperSelector.value = rule.wrapper?.selector ?? "";
  function syncRule() {
    const match = wrapper.value === "match";
    wrapperSelector.disabled = wrapperSelector.closest("label").hidden = !match;
    rule.selector = selector.value;
    rule.wrapper = match ? { selector: wrapperSelector.value } : wrapper.value;
    selector.setCustomValidity(selectorError(selector.value));
    wrapperSelector.setCustomValidity(match ? selectorError(wrapperSelector.value) : "");
  }
  row.addEventListener("input", syncRule);
  syncRule();
  setRuleOrder(row, "images", items, index);
  return row;
}

function imageLinkRow(items, index) {
  const row = document.querySelector("#image-link-row").content.firstElementChild.cloneNode(true);
  const rule = items[index];
  const selector = row.elements.selector;
  row.querySelector("legend").textContent = "Image link rule " + (index + 1);
  selector.value = rule.selector;
  for (const key of imageLinkStyleKeys) row.elements[key].value = rule.hoverStyles?.[key] ?? "";
  function syncRule() {
    rule.selector = selector.value;
    selector.setCustomValidity(selectorError(selector.value));
    const styles = {};
    for (const key of imageLinkStyleKeys) {
      const input = row.elements[key];
      const value = input.value.trim();
      input.setCustomValidity(value ? hoverSelectorError(value) : "");
      if (value) styles[key] = value;
    }
    if (Object.keys(styles).length) rule.hoverStyles = styles;
    else delete rule.hoverStyles;
  }
  row.addEventListener("input", syncRule);
  row.addEventListener("invalid", (event) => {
    const details = event.target.closest("details");
    if (details) details.open = true;
  }, true);
  syncRule();
  return row;
}

function rewriteRow(items, index) {
  const row = document.querySelector("#rewrite-row").content.firstElementChild.cloneNode(true);
  const rule = items[index];
  row.querySelector(":scope > legend").textContent = "Replacement " + (index + 1);
  const pattern = row.querySelector('[name="pattern"]');
  const replacement = row.querySelector('[name="replacement"]');
  const excludeSelector = row.querySelector('[name="excludeSelector"]');
  const resizeWrapper = row.querySelector('[name="resizeWrapper"]');
  const unicode = row.querySelector('[name="unicode"]');
  const flags = [...row.querySelectorAll('.flag-list input[type="checkbox"]')];
  pattern.value = rule.pattern;
  replacement.value = rule.replacement;
  excludeSelector.value = rule.excludeSelector ?? "";
  resizeWrapper.checked = rule.resizeWrapper ?? true;
  unicode.value = ["u", "v"].find((value) => rule.flags?.includes(value)) ?? "";
  for (const flag of flags) {
    flag.checked = rule.flags?.includes(flag.value) ?? false;
  }
  row.addEventListener("input", () => {
    rule.pattern = pattern.value;
    rule.replacement = replacement.value;
    const excluded = excludeSelector.value.trim();
    if (excluded) {
      rule.excludeSelector = excluded;
    } else {
      delete rule.excludeSelector;
    }
    excludeSelector.setCustomValidity(excluded ? selectorError(excluded) : "");
    rule.resizeWrapper = resizeWrapper.checked;
    rule.flags = flags.filter((flag) => flag.checked).map((flag) => flag.value).join("") + unicode.value;
    pattern.setCustomValidity(patternError(rule.pattern, rule.flags));
  });

  setRuleOrder(row, "rewrites", items, index);
  return row;
}

const renderRows = { images: imageRow, imageLinks: imageLinkRow, videos: videoRow, rewrites: rewriteRow };

function renderList(type) {
  const list = document.querySelector("#" + type);
  const items = draftFor(scope.value)[type];
  list.replaceChildren(...items.map((item, index) => {
    const row = renderRows[type](items, index);
    const remove = row.querySelector(".remove-rule");
    const name = { images: "image rule", imageLinks: "image link rule", videos: "video rule", rewrites: "replacement" }[type];
    remove.setAttribute("aria-label", "Remove " + name + " " + (index + 1));
    remove.addEventListener("click", () => removeRule(type, index));
    return row;
  }));
}

function renderBundledRules(type) {
  const host = scope.value;
  const scopes = host ? matchingSites(defaults, host.replace(/^\*\./, "")) : [["", defaults.global]];
  const entries = scopes.flatMap(([, rules]) => rules[type] ?? []);
  const section = document.querySelector("#bundled-" + type);
  section.hidden = !entries.length;
  const draft = draftFor(host);
  section.querySelector(".rule-list").replaceChildren(...entries.map(({ id, ...rule }) => {
    const item = document.querySelector("#bundled-row").content.firstElementChild.cloneNode(true);
    const title = rule.selector ?? rule.pattern;
    item.querySelector("code").textContent = title;
    const toggle = item.querySelector("input");
    toggle.setAttribute("aria-label", "Enable built-in rule " + title);
    toggle.checked = draft.defaultChanges[id] ?? !config.disabledDefaults.includes(id);
    toggle.addEventListener("change", () => { draft.defaultChanges[id] = toggle.checked; });
    const reference = renderRows[type]([structuredClone(rule)], 0);
    reference.disabled = true;
    reference.querySelector(".row-actions").remove();
    reference.querySelector("legend").textContent = "Built-in settings";
    item.append(reference);
    item.querySelector("button").addEventListener("click", () => {
      draft[type].unshift(structuredClone(rule));
      renderList(type);
      document.querySelector("#" + type + " input")?.focus();
    });
    return item;
  }));
}

for (const button of document.querySelectorAll(".add-rule")) {
  button.addEventListener("click", () => {
    const { type } = button.dataset;
    const blank = { images: { selector: "", wrapper: "auto" }, imageLinks: { selector: "" }, videos: { selector: "" }, rewrites: { pattern: "", replacement: "" } };
    const items = draftFor(scope.value)[type];
    const catchAll = type === "videos" ? items.findIndex(({ selector }) => selector === "video") : -1;
    const index = catchAll < 0 ? items.length : catchAll;
    items.splice(index, 0, blank[type]);
    renderList(type);
    document.querySelector("#" + type).children[index].querySelector("input").focus();
  });
}

scope.addEventListener("change", () => renderScope(scope.value));
siteHost.addEventListener("input", () => siteHost.setCustomValidity(""));
addSite.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const host = normalizeHostname(siteHost.value);
    siteHost.value = "";
    renderScope(host);
  } catch (error) {
    siteHost.setCustomValidity(error.message);
    siteHost.reportValidity();
  }
});

form.addEventListener("input", () => {
  saveStatus.textContent = "";
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const host = scope.value;
  const { defaultChanges, ...draft } = draftFor(host);
  const patterns = document.querySelectorAll('#rewrites [name="pattern"]');
  for (const [index, input] of patterns.entries()) {
    const { pattern, flags } = draft.rewrites[index];
    input.setCustomValidity(patternError(pattern, flags));
  }
  if (!form.reportValidity()) {
    return;
  }
  setBusy(true);
  try {
    config = await browser.runtime.sendMessage({ type: "save-media-rules", host, rules: draft, defaultChanges });
    drafts.delete(host);
    renderScope(host);
    saveStatus.textContent = "Saved. Refresh open pages to apply your changes.";
  } catch (error) {
    saveStatus.textContent = error.message;
  } finally {
    setBusy(false);
  }
});

importButton.addEventListener("click", () => configFile.click());
configFile.addEventListener("change", async () => {
  const [file] = configFile.files;
  if (!file) {
    return;
  }
  setBusy(true);
  transferStatus.textContent = "";
  try {
    config = await browser.runtime.sendMessage({ type: "import-media-config", json: await file.text() });
    drafts.clear();
    renderScope(scope.value);
    transferStatus.textContent = "Settings imported. Refresh open pages to apply your changes.";
  } catch (error) {
    transferStatus.textContent = "Could not import settings. " + error.message;
  } finally {
    configFile.value = "";
    setBusy(false);
  }
});

exportButton.addEventListener("click", async () => {
  transferStatus.textContent = "";
  try {
    const { config, error } = await readConfig();
    if (error || !config) {
      throw new Error(error ?? "Settings are unavailable.");
    }
    const file = new Blob([JSON.stringify(config, null, 2) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "clean-media-config.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    transferStatus.textContent = "Exported saved settings.";
  } catch (error) {
    transferStatus.textContent = "Could not export settings. " + error.message;
  }
});

resetButton.addEventListener("click", () => {
  resetDialog.returnValue = "";
  resetDialog.showModal();
});
resetDialog.addEventListener("close", async () => {
  if (resetDialog.returnValue !== "reset") {
    return;
  }
  setBusy(true);
  transferStatus.textContent = "";
  try {
    config = await browser.runtime.sendMessage({ type: "reset-media-config" });
    drafts.clear();
    siteHost.value = "";
    siteHost.setCustomValidity("");
    renderScope("");
    transferStatus.textContent = "Defaults restored. Refresh open pages to apply the change.";
  } catch (error) {
    transferStatus.textContent = "Could not reset settings. " + error.message;
  } finally {
    setBusy(false);
  }
});

async function start() {
  const [result, bundled] = await Promise.all([readConfig(), readBundledConfig()]);
  if (result.error) {
    status.textContent = "Invalid Firefox managed configuration. " + result.error;
    return;
  }
  config = result.config;
  defaults = bundled;
  managed = result.managed;
  const site = new URLSearchParams(location.search).get("site");
  let host = "";
  if (site) {
    try {
      host = normalizeHostname(site);
    } catch (error) {
      status.textContent = error.message;
    }
  }
  renderScope(host);
  setBusy(false);
  form.hidden = false;
  addSite.hidden = managed;
  document.querySelector("#config-transfer").hidden = false;
  if (managed) {
    importButton.hidden = true;
    resetButton.hidden = true;
    document.querySelector("#transfer-help").textContent = "Export downloads a copy of the managed settings.";
    status.textContent = "Managed by a Firefox configuration file. Edit the file and restart Firefox to apply changes.";
  }
}

start().catch((error) => {
  status.textContent = "Could not load the settings. " + error.message;
});
