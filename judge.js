// The bouncer's brain: decides if your reason is good enough.
//
// Still rules, no AI yet. Later we can swap this one function for a call to
// Claude, and nothing else in the extension has to change.
//
// judge(reason, site, history) returns:
//   { allowed: true/false, minutes, isBreak, message: what Dez says }
// history = { grants: [{ site, at, minutes, isBreak }], reasons: [{ text, site, at }] }
// covering today only (it resets at midnight), so Dez remembers what he already let you do.

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const MIN = 60 * 1000;
const ago = (t) => Math.round((Date.now() - t) / MIN);

// Sites that are almost only for fun, so "school" needs real proof there.
const FUN_SITES = ["tiktok.com", "instagram.com", "netflix.com", "twitch.tv", "roblox.com", "snapchat.com", "x.com", "reddit.com", "discord.com"];

const WORK_WORDS = /\b(?:homework|test|exam|quiz|study|studying|class|teacher|tutor|project|assignment|essay|notes|research|tutorial|lecture|group|school|lab|revision|revise|practice|presentation|slides|worksheet|reading|textbook|course|deadline|college|application|internship|interview|portfolio|learn|lesson|club|robotics)/;
// A real school reason names WHAT it's for: a subject, a topic, or something specific.
const DETAIL = /math|calc|algebra|geometry|trig|stats|statistics|bio|chem|physics|science|history|english|literature|spanish|french|hindi|geo|econ|government|psych|coding|code|python|java|art|music|essay on|video on|about|chapter|unit|lesson|khan|crash course|due|tomorrow|tonight|today|monday|tuesday|wednesday|thursday|friday|weekend|\d/;
const BREAK_WORDS = /\b(?:break|rest|tired|chill|relax|brain|breather|decompress|bored|one video|just a bit|stressed|overwhelmed|headache|head hurts|recharge|reset|snack|eat|lunch|dinner|scroll|friend|text|message|reply|call|catch up)\b/;

// Slang and short forms -> plain words, so "need 5 mins bc im cooked fr" is understood.
const SLANG = {
  hw: "homework", hmwk: "homework", homewrk: "homework", assignmnt: "assignment", proj: "project", pres: "presentation", ws: "worksheet",
  tmrw: "tomorrow", tmr: "tomorrow", tmrrw: "tomorrow", "2moro": "tomorrow", tn: "tonight", tonite: "tonight", rn: "right now", asap: "right now",
  pls: "please", plz: "please", pleas: "please", u: "you", ur: "your", r: "are", y: "why", im: "i am", ima: "i am going to", imma: "i am going to",
  finna: "going to", gonna: "going to", wanna: "want to", gotta: "have to", tryna: "trying to", lemme: "let me", gimme: "give me", idk: "i do not know",
  bc: "because", bcuz: "because", cuz: "because", cus: "because", cause: "because", b4: "before", w: "with", wit: "with", abt: "about", bout: "about",
  vid: "video", vids: "videos", yt: "youtube", insta: "instagram", ig: "instagram", dc: "discord", gc: "group chat",
  m: "minutes", min: "minutes", mins: "minutes", minute: "minutes", mn: "minutes", sec: "second", secs: "seconds", hr: "hour", hrs: "hours", h: "hours",
  chem: "chemistry", bio: "biology", calc: "calculus", precalc: "precalculus", eng: "english", lit: "literature", sci: "science", gov: "government", psych: "psychology", apush: "history class", whap: "history class",
  studyin: "studying", doin: "doing", watchin: "watching", workin: "working", tryin: "trying", readin: "reading",
  cooked: "tired", fried: "tired", dead: "tired", exhausted: "tired", drained: "tired", sleepy: "tired", burnt: "tired", burned: "tired", done: "tired",
  ngl: "", fr: "", frfr: "", lowkey: "", highkey: "", deadass: "", bro: "", bruh: "", fam: "", ong: "", istg: "", lol: "", lmao: "", lmfao: "",
  bestie: "", tbh: "", fs: "", fax: "", icl: "", twin: "", gng: "", chief: "", dude: "", like: "", literally: "", genuinely: "", actually: "", sooo: "", so: "so",
};
const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, sixty: 60, few: 5, couple: 5 };

function normalize(text) {
  return text.toLowerCase()
    .replace(/(\d+)([a-z]+)/g, "$1 $2")            // "10mins" -> "10 mins"
    .replace(/(.)\1{2,}/g, "$1")                    // "pleaseeee" -> "please", "brooo" -> "bro"
    .split(/[^a-z0-9+']+/).filter(Boolean)
    .map((w) => w.replace(/'/g, ""))
    .map((w) => (w in SLANG ? SLANG[w] : w in NUMBERS ? String(NUMBERS[w]) : w))
    .filter(Boolean).join(" ");
}

const NOPE = [
  "nah bro. HELL no.",
  "wallahi that's the weakest excuse this week.",
  "be so fr rn.",
  "it's giving procrastination.",
  "you thought? not on my watch.",
  "that ain't a reason, that's a vibe. denied.",
];

function decide(reason, site, history) {
  const text = reason.trim();
  const low = normalize(text);
  const words = text.split(/\s+/).filter(Boolean);
  const grantsHere = history.grants.filter((g) => g.site === site);
  const breaks = history.grants.filter((g) => g.isBreak);

  // --- the classic workarounds ---
  if (words.length < 4) return no(pick(["that's not even a sentence 💀", "use your words, chief.", "four words minimum. come on."]));
  if (!/[aeiou]/.test(text.toLowerCase()) || /(.)\1{5,}/.test(text)) return no("keyboard smash ain't a reason lol");
  if (/(please|pls|plz)\W*(please|pls|plz)/.test(low)) return no("begging doesn't work on me.");
  const copied = history.reasons.find((r) => similar(r.text, text) > 0.7);
  if (copied) return no(`you already tried that one ${ago(copied.at)} min ago. new excuse.`);

  // How long are they asking for? ("10 min", "5 minutes", "half an hour", "an hour")
  let asked = +(low.match(/(\d+) minutes/) || [])[1] || 0;
  let askedLabel = `${asked} mins`;
  if (!asked && /\b(a|1) (minutes|second|seconds)\b/.test(low)) { asked = 5; askedLabel = "a sec"; }   // "gimme a min"
  if (/half an hour|half hour/.test(low)) asked = 30;
  if (/half an hour|half hour/.test(low)) askedLabel = "half an hour";
  if (/\b\d+ hours?\b|an hour/.test(low)) { const h = +(low.match(/(\d+) hours?/) || [])[1] || 1; asked = 60 * h; askedLabel = h === 1 ? "an hour" : `${h} hours`; }

  // Already used this site a lot today? Then he's done.
  const recentHere = grantsHere.filter((g) => Date.now() - g.at < 60 * MIN);
  if (recentHere.length >= 2) return no(`that's your third ${site} pass this hour. nope. come back later.`);
  const usedToday = grantsHere.reduce((sum, g) => sum + g.minutes, 0);
  if (usedToday >= 40) return no(`you've had ${usedToday} mins on ${site} today. that's enough, chief.`);

  // --- school / work reasons: must name what it's actually for ---
  if (WORK_WORDS.test(low) && !BREAK_WORDS.test(low)) {
    const fun = FUN_SITES.includes(site);
    if (!DETAIL.test(low)) return no(pick(["for WHAT class tho?", "ok but which subject? details.", "\"homework\" isn't a reason. what homework?"]));
    if (words.length < (fun ? 10 : 6)) return no(fun ? `school stuff on ${site}? say more. what EXACTLY are you doing there?` : "give me a bit more than that.");
    if (fun && Math.random() < 0.35) return no(`${site} for school… i don't buy it. try again with proof.`);
    const minutes = Math.min(asked || 10, fun ? 10 : 15);
    if (asked > minutes) return yes(minutes, `${asked} mins? nah. you get ${minutes}.`);
    return yes(minutes, `${pick(["aight that's valid.", "ok scholar, go.", "respect. lock in."])} ${minutes} mins.`);
  }

  // --- breaks: allowed sometimes, never back to back, never twice on the same site ---
  if (asked > 0 && !BREAK_WORDS.test(low)) return no(pick([`${askedLabel} for WHAT tho?`, "asking for minutes isn't a reason. why?", "time for what? i need a reason."]));
  if (BREAK_WORDS.test(low)) {
    if (words.length < 4) return no("a break from what? tell me what you've been doing.");
    if (asked > 10) return no(`${asked} minutes?? breaks are 5 mins. 10 if you're lucky.`);
    const breakHere = grantsHere.find((g) => g.isBreak && Date.now() - g.at < 3 * 60 * MIN);
    if (breakHere) return no(`you already took a ${site} break ${ago(breakHere.at)} min ago. not again.`);
    const lastBreak = breaks.sort((a, b) => b.at - a.at)[0];
    if (lastBreak && Date.now() - lastBreak.at < 45 * MIN) return no(`your last break was ${ago(lastBreak.at)} min ago. 45 mins of work first.`);
    if (breaks.length >= 3) return no("3 breaks today already. you're done, chief.");
    const chance = [0.6, 0.35, 0.15][breaks.length];
    if (Math.random() > chance) return no(pick(["not right now. do 20 more minutes first.", "break from what? 💀", "earn it first."]));
    const minutes = Math.min(asked || 5, breaks.length ? 5 : 10);
    return yes(minutes, pick([`fine. ${minutes} mins. i'm counting.`, `ok, ${minutes} min break. don't make it weird.`, `${minutes} mins. then back to it.`]), true);
  }

  return no(`${pick(NOPE)} that's not a reason. name the class + what for.`);
}


// Lines that make you think twice about going in at all.
const NUDGES = [
  "be honest, 10 min turns into 45 every time.",
  "the feed will still be there later. your work won't do itself.",
  "you locked this for a reason. trust past you.",
  "future you is begging you rn.",
  "finish one thing first, then come ask me again.",
  "20 more mins of work and i'll actually listen.",
  "nothing on there is better than being done early.",
];

// "10 min of youtube.com and 5 min of reddit.com"
function summary(grants) {
  const bySite = {};
  for (const g of grants) bySite[g.site] = (bySite[g.site] ?? 0) + g.minutes;
  const parts = Object.entries(bySite).map(([s, m]) => `${m} min of ${s}`);
  return parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts.at(-1) : parts[0];
}

// Dez always says WHY he said no, reminds you what he already gave you today,
// and adds something to make you not want to go in at all.
export async function judge(reason, site, history = { grants: [], reasons: [] }) {
  const verdict = decide(reason, site, history);
  if (verdict.allowed) return verdict;
  const today = history.grants.filter((g) => new Date(g.at).toDateString() === new Date().toDateString());
  const extra = [];
  if (today.length && !/min/.test(verdict.message)) extra.push(`i already gave you ${summary(today)} today. maybe later.`);
  const msg = [verdict.message, ...extra].join(" ");
  if (msg.length < 110) extra.push(pick(NUDGES));   // keep the bubble readable
  return { ...verdict, message: [verdict.message, ...extra].join(" ") };
}

// Total minutes of passes today, for the "today so far" line.
export function minutesToday(history) {
  return history.grants.filter((g) => new Date(g.at).toDateString() === new Date().toDateString()).reduce((t, g) => t + g.minutes, 0);
}

// How alike two reasons are (0 = nothing shared, 1 = same words).
function similar(a, b) {
  const A = new Set(a.toLowerCase().match(/[a-z0-9]+/g) ?? []), B = new Set(b.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  if (!A.size || !B.size) return 0;
  let shared = 0; for (const w of A) if (B.has(w)) shared++;
  return shared / Math.max(A.size, B.size);
}
function yes(minutes, message, isBreak = false) { return { allowed: true, minutes, isBreak, message }; }
function no(message) { return { allowed: false, minutes: 0, isBreak: false, message }; }
