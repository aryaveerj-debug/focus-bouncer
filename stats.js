// The stats page: screen time per website, the last 7 days, and everything Dez saw.
// Reads only what's saved in chrome.storage on this computer.

import { getState, getTracking, dayKey } from "./sites.js";

const $ = (id) => document.getElementById(id);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// 3725 seconds -> "1h 2m", 40 -> "<1m"
function fmt(seconds) {
  const m = Math.round(seconds / 60);
  if (seconds > 0 && m < 1) return "<1m";
  const h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
}
const sum = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);

async function render() {
  const [{ blocked }, { usage, events }] = await Promise.all([getState(), getTracking()]);
  const isLocked = (domain) => blocked.some((s) => domain === s || domain.endsWith("." + s));
  const today = dayKey();
  const todayUsage = usage[today] ?? {};
  const todayEvents = events.filter((e) => dayKey(e.at) === today);

  // ---------- today's tiles ----------
  const total = sum(todayUsage);
  const locked = Object.entries(todayUsage).filter(([d]) => isLocked(d)).reduce((a, [, s]) => a + s, 0);
  const blockedCount = todayEvents.filter((e) => e.kind === "blocked").length;
  const yes = todayEvents.filter((e) => e.kind === "yes").length, no = todayEvents.filter((e) => e.kind === "no").length;
  $("tTotal").textContent = fmt(total);
  $("tLocked").textContent = fmt(locked);
  $("tLockedPct").textContent = total ? `${Math.round((locked / total) * 100)}% of your screen time` : "of your screen time";
  $("tBlocked").textContent = blockedCount;
  $("tPasses").textContent = `${yes} / ${no}`;

  // ---------- what Dez thinks about it ----------
  const top = Object.entries(todayUsage).sort((a, b) => b[1] - a[1])[0];
  let line;
  if (locked >= 2 * 3600) line = `${fmt(locked)} on locked sites today. that's two movies, chief. lock in.`;
  else if (locked >= 3600) line = `${fmt(locked)} on locked sites today. that's a whole movie. be so fr.`;
  else if (blockedCount >= 5) line = `you tried to sneak past me ${blockedCount} times today. i see you.`;
  else if (no >= 3) line = `i turned you away ${no} times today. the excuses are getting weaker.`;
  else if (top && isLocked(top[0])) line = `most of your day went to ${top[0]}. you locked it for a reason.`;
  else if (total === 0) line = "nothing on the books yet today. keep it that way.";
  else line = pick(["clean day so far. respect.", "locked sites barely got a look in. that's how it's done.", "you're doing good. don't get cocky."]);
  $("dezSays").textContent = line;

  // ---------- last 7 days (stacked: locked sites on top of everything else) ----------
  const days = [...Array(7)].map((_, i) => {
    const t = Date.now() - (6 - i) * 864e5, key = dayKey(t), u = usage[key] ?? {};
    const l = Object.entries(u).filter(([d]) => isLocked(d)).reduce((a, [, s]) => a + s, 0);
    return { key, label: i === 6 ? "today" : new Date(t).toLocaleDateString(undefined, { weekday: "short" }).toLowerCase(), locked: l, other: sum(u) - l };
  });
  let maxHours = Math.max(1, Math.ceil(Math.max(...days.map((d) => d.locked + d.other)) / 3600));
  if (maxHours > 6) maxHours += maxHours % 2;            // keep the axis on whole, even hours
  const week = $("week"); week.innerHTML = "";
  const axis = document.createElement("div"); axis.className = "axis";
  const steps = maxHours <= 6 ? maxHours : maxHours / 2;
  for (let i = 0; i <= steps; i++) {
    const h = (maxHours * i) / steps, pct = (i / steps) * 100;
    const lab = document.createElement("span"); lab.style.bottom = `calc(${pct}% * 0.88)`; lab.textContent = `${+h.toFixed(1)}h`; axis.appendChild(lab);
    if (i) { const g = document.createElement("div"); g.className = "gridline"; g.style.bottom = `calc(${pct}% * 0.88)`; week.appendChild(g); }
  }
  week.appendChild(axis);
  const scale = (s) => `${(s / (maxHours * 3600)) * 88}%`;   // 88% leaves room for the label on top
  days.forEach((d, i) => {
    const col = document.createElement("div"); col.className = "day"; col.tabIndex = 0;
    col.setAttribute("aria-label", `${d.label}: ${fmt(d.locked)} on locked sites, ${fmt(d.other)} everything else`);
    const t = document.createElement("div"); t.className = "total"; t.textContent = i === 6 || d.locked + d.other === Math.max(...days.map((x) => x.locked + x.other)) ? fmt(d.locked + d.other) : "";
    const l = document.createElement("div"); l.className = "seg locked"; l.style.height = scale(d.locked);
    const o = document.createElement("div"); o.className = "seg other"; o.style.height = scale(d.other);
    if (!d.locked) l.style.marginBottom = "0";
    col.append(t, l, o);
    const show = () => {
      const tip = $("tip"); tip.hidden = false;
      tip.innerHTML = `<b>${d.label}</b><br><i style="background:var(--locked)"></i>locked: ${fmt(d.locked)}<br><i style="background:var(--other)"></i>other: ${fmt(d.other)}`;
      const r = col.getBoundingClientRect(), p = week.parentElement.getBoundingClientRect();
      tip.style.left = Math.min(r.left - p.left, p.width - 180) + "px"; tip.style.top = r.top - p.top + 10 + "px";
    };
    col.addEventListener("mouseenter", show); col.addEventListener("focus", show);
    col.addEventListener("mouseleave", () => ($("tip").hidden = true)); col.addEventListener("blur", () => ($("tip").hidden = true));
    week.appendChild(col);
  });
  let labels = document.querySelector(".days");
  if (!labels) { labels = document.createElement("div"); labels.className = "days"; week.after(labels); }
  labels.innerHTML = "<span></span>" + days.map((d) => `<span class="${d.label === "today" ? "today" : ""}">${d.label}</span>`).join("");
  $("weekTable").querySelector("tbody").innerHTML = days.map((d) => `<tr><td>${d.label}</td><td>${fmt(d.locked)}</td><td>${fmt(d.other)}</td><td>${fmt(d.locked + d.other)}</td></tr>`).join("");

  // ---------- top sites today ----------
  const list = $("topSites"); list.innerHTML = "";
  const sites = Object.entries(todayUsage).sort((a, b) => b[1] - a[1]).slice(0, 8);
  $("topEmpty").hidden = sites.length > 0;
  sites.forEach(([domain, secs]) => {
    const li = document.createElement("li"); li.className = isLocked(domain) ? "locked" : "";
    const name = document.createElement("span"); name.textContent = domain;
    if (isLocked(domain)) { const k = document.createElement("span"); k.className = "key"; k.textContent = "locked"; name.appendChild(k); }
    const time = document.createElement("span"); time.className = "time"; time.textContent = fmt(secs);
    const bar = document.createElement("div"); bar.className = "bar"; const fill = document.createElement("i"); fill.style.width = `${(secs / sites[0][1]) * 100}%`; bar.appendChild(fill);
    li.append(name, time, bar); list.appendChild(li);
  });

  // ---------- Dez's log ----------
  const log = $("log"); log.innerHTML = "";
  const recent = [...events].reverse().slice(0, 60);
  $("logEmpty").hidden = recent.length > 0;
  for (const e of recent) {
    const li = document.createElement("li");
    const when = document.createElement("span"); when.className = "when";
    const d = new Date(e.at);
    when.textContent = (dayKey(e.at) === today ? "today " : d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " ") + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const badge = document.createElement("span"); badge.className = `badge ${e.kind}`;
    badge.textContent = e.kind === "blocked" ? "STOPPED" : e.kind === "yes" ? `LET IN ${e.minutes}m` : "NOPE";
    const what = document.createElement("span"); what.className = "what";
    what.append(e.site + (e.kind === "blocked" ? ": tried to open it" : e.isBreak ? " (break)" : ""));
    if (e.reason) { const q = document.createElement("q"); q.textContent = e.reason; what.appendChild(q); }
    if (e.reply) { const r = document.createElement("span"); r.className = "reply"; r.textContent = e.reply; what.appendChild(r); }
    li.append(when, badge, what); log.appendChild(li);
  }
}

$("rackBtn").onclick = () => { location.href = "bouncer.html?mode=keys"; };
$("tableBtn").onclick = () => {
  const t = $("weekTable"), open = t.hidden; t.hidden = !open;
  $("tableBtn").setAttribute("aria-expanded", open); $("tableBtn").textContent = open ? "hide the table" : "show as a table";
};
// Keep the numbers fresh while the page is open.
chrome.storage.onChanged.addListener((changes) => { if (changes.usage || changes.events || changes.blocked) render(); });
render();
