// The "background script": runs quietly behind the scenes in Chrome.
// It watches every page you go to, and if it's a blocked site with no pass,
// it sends you to the bouncer instead.

import { getState, findBlockedSite, hasPass } from "./sites.js";

async function sendToBouncerIfBlocked(tabId, url) {
  const { blocked, passes } = await getState();
  const site = findBlockedSite(url, blocked);
  if (!site || hasPass(site, passes)) return;

  const bouncerUrl =
    chrome.runtime.getURL("bouncer.html") +
    "?site=" + encodeURIComponent(site) +
    "&url=" + encodeURIComponent(url);

  try {
    await chrome.tabs.update(tabId, { url: bouncerUrl });
  } catch {
    // The tab was already closed. Nothing to do.
  }
}

// Fires the moment you start opening a page, so the bouncer shows up
// before the site even loads.
chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId !== 0) return; // only the main page, not ads or embeds inside it
  sendToBouncerIfBlocked(details.tabId, details.url);
});

// Backup: fires whenever a tab's address changes. This catches pages Chrome
// preloaded while you were typing, and sites like YouTube that change page
// without fully reloading, so you get kicked out once your pass runs out.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) sendToBouncerIfBlocked(tabId, changeInfo.url);
});

// Clicking the extension's icon opens the key rack, where you lock and unlock sites.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("bouncer.html?mode=keys") });
});

// The first time the extension is installed, open the key rack so the tutorial runs.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.tabs.create({ url: chrome.runtime.getURL("bouncer.html?mode=keys") });
});
