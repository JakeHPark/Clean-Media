const settingsButton = document.querySelector("#global-settings");
const siteButton = document.querySelector("#site-settings");
const siteToggle = document.querySelector("#site-enabled");
const status = document.querySelector("#status");

async function openSettings(host = "") {
  try {
    const url = new URL(browser.runtime.getURL("ui/options.html"));
    if (host) {
      url.searchParams.set("site", host);
    }
    await browser.tabs.create({ url: url.href });
    window.close();
  } catch (error) {
    status.textContent = error.message;
  }
}

settingsButton.addEventListener("click", () => openSettings());

async function start() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const host = pageHostname(tab?.url);
  if (!host) {
    status.textContent = "Site settings are available on web pages.";
    return;
  }
  try {
    normalizeHostname(host);
  } catch {
    status.textContent = "This page’s hostname is unavailable for site settings.";
    return;
  }
  const { config, managed, error } = await readConfig();
  if (error) {
    status.textContent = error;
    return;
  }

  document.querySelector("#site-name").textContent = host;
  document.querySelector("#current-site").hidden = false;
  siteToggle.checked = isSiteEnabled(config, host);
  siteToggle.disabled = managed;
  if (managed) {
    status.textContent = "Managed by a Firefox configuration file.";
  }

  siteButton.addEventListener("click", () => openSettings(host));

  siteToggle.addEventListener("change", async () => {
    const enabled = siteToggle.checked;
    siteToggle.disabled = true;
    try {
      await browser.runtime.sendMessage({ type: "set-media-enabled", host, enabled });
    } catch (error) {
      siteToggle.checked = !enabled;
      status.textContent = error.message;
      siteToggle.disabled = false;
      return;
    }
    try {
      const currentTab = await browser.tabs.get(tab.id);
      if (pageHostname(currentTab.url) === host) {
        await browser.tabs.reload(tab.id);
      }
      window.close();
    } catch {
      status.textContent = "Saved. Refresh this page to apply the change.";
      siteToggle.disabled = false;
    }
  });
}

start().catch((error) => {
  status.textContent = "Could not load site settings. " + error.message;
});
