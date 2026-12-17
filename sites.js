// Shared helpers: which sites are blocked, and who has a pass to get in.
// Everything is saved with chrome.storage.local, so it survives closing Chrome.

// "2026-12-17" in your own time zone.
export const dayKey = (t = Date.now()) => new Date(t).toLocaleDateString("en-CA");

export const DEFAULT_BLOCKED = ["youtube.com", "tiktok.com", "instagram.com"];
export const PASS_MINUTES = 10;

// Reads the saved block list and passes (or the defaults on first run).
export async function getState() {
  const saved = await chrome.storage.local.get(["blocked", "passes"]);
  return {
    blocked: saved.blocked ?? DEFAULT_BLOCKED,
    passes: saved.passes ?? {},
  };
}

// Given a web address, returns the blocked site it belongs to, or null.
// "m.youtube.com" and "www.youtube.com" both count as "youtube.com".
export function findBlockedSite(url, blocked) {
  let host;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    host = parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
  return blocked.find((site) => host === site || host.endsWith("." + site)) ?? null;
}

// True if there's a pass for this site that hasn't run out yet.
export function hasPass(site, passes) {
  return (passes[site] ?? 0) > Date.now();
}

// Lets someone into a site for a few minutes.
export async function grantPass(site, minutes = PASS_MINUTES) {
  const { passes } = await getState();
  passes[site] = Date.now() + minutes * 60 * 1000;
  await chrome.storage.local.set({ passes });
}

// Nicknames people actually type, so "Reddit" or "yt" just works.
const NICKNAMES = {
  reddit: "reddit.com", youtube: "youtube.com", yt: "youtube.com", discord: "discord.com",
  insta: "instagram.com", instagram: "instagram.com", ig: "instagram.com", tiktok: "tiktok.com", tt: "tiktok.com",
  twitter: "x.com", x: "x.com", netflix: "netflix.com", twitch: "twitch.tv", snap: "snapchat.com", snapchat: "snapchat.com",
  roblox: "roblox.com", pinterest: "pinterest.com", facebook: "facebook.com", fb: "facebook.com", spotify: "spotify.com",
  amazon: "amazon.com", tumblr: "tumblr.com", hulu: "hulu.com", disney: "disneyplus.com", "disney+": "disneyplus.com",
};

// "Reddit" -> "reddit.com", "YT" -> "youtube.com", "https://www.TikTok.com/foryou" -> "tiktok.com".
export function guessSite(input) {
  const word = input.trim().toLowerCase().replace(/\s+/g, "");
  if (!word) return null;
  const bare = word.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  const nickname = NICKNAMES[bare.replace(/\.(com|tv|net|org|gg)$/, "")];
  if (nickname) return nickname;
  return cleanSite(bare.includes(".") ? bare : bare + ".com");
}

// Dez's memory: every pass he gave today (which site, when, how long, was it a break)
// and today's reasons. It starts fresh every day at midnight, your time.
export async function getHistory() {
  const { history } = await chrome.storage.local.get("history");
  const today = dayKey();
  return {
    grants: (history?.grants ?? []).filter((g) => dayKey(g.at) === today),
    reasons: (history?.reasons ?? []).filter((r) => dayKey(r.at) === today),
  };
}
export async function saveHistory(history) {
  await chrome.storage.local.set({ history });
}

// Turns whatever the user typed ("https://www.TikTok.com/foryou") into "tiktok.com".
export function cleanSite(input) {
  let text = input.trim().toLowerCase();
  if (!text) return null;
  if (!/^[a-z]+:\/\//.test(text)) text = "https://" + text;
  try {
    const host = new URL(text).hostname.replace(/^www\./, "");
    return host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

// ---------- the tracker (everything stays in chrome.storage on this computer) ----------

const KEEP_DAYS = 30;

// Something Dez saw: a blocked visit, a yes, or a no (with the excuse and his reply).
export async function logEvent(event) {
  const { events = [] } = await chrome.storage.local.get("events");
  const cutoff = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000;
  const kept = events.filter((e) => e.at > cutoff).slice(-499);
  kept.push({ at: Date.now(), ...event });
  await chrome.storage.local.set({ events: kept });
}

// Screen time: { "2026-12-17": { "youtube.com": seconds, ... }, ... } plus the event log.
export async function getTracking() {
  const { usage = {}, events = [] } = await chrome.storage.local.get(["usage", "events"]);
  return { usage, events };
}

// Adds time spent on a website to today's total. Old days are dropped after 30 days.
export async function addUsage(domain, seconds, at = Date.now()) {
  if (!domain || seconds <= 0) return;
  const { usage = {} } = await chrome.storage.local.get("usage");
  const day = dayKey(at);
  usage[day] ??= {};
  usage[day][domain] = (usage[day][domain] ?? 0) + seconds;
  const oldest = dayKey(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000);
  for (const d of Object.keys(usage)) if (d < oldest) delete usage[d];
  await chrome.storage.local.set({ usage });
}
