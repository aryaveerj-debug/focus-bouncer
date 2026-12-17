// The "background script": runs quietly behind the scenes in Chrome.
// It watches every page you go to, and if it's a blocked site with no pass,
// it sends you to the bouncer instead.

import { getState, findBlockedSite, hasPass, logEvent, addUsage } from "./sites.js";

async function sendToBouncerIfBlocked(tabId, url) {
  const { blocked, passes } = await getState();
  const site = findBlockedSite(url, blocked);
  if (!site || hasPass(site, passes)) return;

  const bouncerUrl =
    chrome.runtime.getURL("bouncer.html") +
    "?site=" + encodeURIComponent(site) +
    "&url=" + encodeURIComponent(url);

  // Don't count the same blocked visit twice (both listeners below can fire for one visit).
  const { lastBlock } = await chrome.storage.session.get("lastBlock");
  if (!lastBlock || lastBlock.tabId !== tabId || lastBlock.site !== site || Date.now() - lastBlock.at > 3000) {
    await chrome.storage.session.set({ lastBlock: { tabId, site, at: Date.now() } });
    logEvent({ kind: "blocked", site });
  }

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
chrome.runtime.onInstalled.addListener(async ({ reason, previousVersion }) => {
  if (reason === "install") chrome.tabs.create({ url: chrome.runtime.getURL("bouncer.html?mode=keys") });
  // One-time clean slate when updating from before 0.3.1 (wipes the passes used up while testing).
  // Screen time and the log are kept.
  if (reason === "update" && previousVersion && previousVersion.localeCompare("0.3.1", undefined, { numeric: true }) < 0) {
    await chrome.storage.local.set({ passes: {}, history: { grants: [], reasons: [] } });
  }
});

// ---------------- screen-time tracker ----------------
// Counts time on the website in the tab you're looking at, but only while
// Chrome is the window in front and you're not away from the computer.
// Only the website's name (like youtube.com) is saved, never full page addresses.

function domainOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

// Events can arrive close together, so handle them one at a time.
let queue = Promise.resolve();
const serial = (fn) => (queue = queue.then(fn).catch(() => {}));

// Closes the current stretch of time (adding it to the total) and starts a new one.
function switchTo(domain) {
  return serial(async () => {
    const now = Date.now();
    const { current } = await chrome.storage.session.get("current");
    if (current?.domain) {
      // Never count more than 2 minutes in one stretch: the 1-minute alarm below
      // keeps stretches short, so anything longer means the computer was asleep.
      const seconds = Math.min(120, Math.round((now - current.since) / 1000));
      await addUsage(current.domain, seconds, current.since);
    }
    await chrome.storage.session.set({ current: domain ? { domain, since: now } : null });
  });
}

async function refresh() {
  const { idle } = await chrome.storage.session.get("idle");
  if (idle) return switchTo(null);
  const win = await chrome.windows.getLastFocused().catch(() => null);
  if (!win || !win.focused) return switchTo(null);
  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  return switchTo(tab ? domainOf(tab.url ?? "") : null);
}

chrome.tabs.onActivated.addListener(refresh);
chrome.tabs.onUpdated.addListener((_id, change, tab) => { if (change.url && tab.active) refresh(); });
chrome.windows.onFocusChanged.addListener(refresh);

chrome.idle.setDetectionInterval(60);   // 1 minute with no mouse or keyboard = away
chrome.idle.onStateChanged.addListener(async (state) => {
  await chrome.storage.session.set({ idle: state !== "active" });
  refresh();
});

// Every minute, save what's been counted so far.
chrome.alarms.create("tick", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === "tick") refresh(); });
chrome.runtime.onStartup.addListener(refresh);
