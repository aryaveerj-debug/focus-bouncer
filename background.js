// The "background script": runs quietly behind the scenes in Chrome.
// It watches every page you go to, and if it's a blocked site with no pass,
// it sends you to the bouncer instead.

import { getState, findBlockedSite, hasPass } from "./sites.js";

async function checkNavigation(details) {
  if (details.frameId !== 0) return; // only the main page, not ads or embeds inside it

  const { blocked, passes } = await getState();
  const site = findBlockedSite(details.url, blocked);
  if (!site || hasPass(site, passes)) return;

  const bouncerUrl =
    chrome.runtime.getURL("bouncer.html") +
    "?site=" + encodeURIComponent(site) +
    "&url=" + encodeURIComponent(details.url);

  try {
    await chrome.tabs.update(details.tabId, { url: bouncerUrl });
  } catch {
    // The tab closed or was a hidden preload. Nothing to do.
  }
}

// Fires when you open a new page.
chrome.webNavigation.onBeforeNavigate.addListener(checkNavigation);
// Fires when a site like YouTube changes page without fully reloading,
// so you get kicked out once your pass runs out.
chrome.webNavigation.onHistoryStateUpdated.addListener(checkNavigation);
