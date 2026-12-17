// The bouncer's brain: decides if your reason is good enough.
//
// Still simple rules for now (no AI yet). Later we can swap this one function
// for a call to Claude, and nothing else in the extension has to change.
//
// judge(reason, site, history) returns:
//   { allowed: true/false, minutes: how long you get in, message: what Dez says }
// history = { breaksToday: number, lastReason: string } so he remembers tricks.

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Sites that are almost only for fun, so "homework" needs real detail there.
const FUN_SITES = ["tiktok.com", "instagram.com", "netflix.com", "twitch.tv", "roblox.com", "snapchat.com", "x.com"];

const WORK_WORDS = /homework|\bhw\b|test|exam|quiz|study|class|teacher|project|assignment|essay|notes|research|tutorial|lecture|group|school|lab|revision|revise|practice/;
const BREAK_WORDS = /break|rest|tired|chill|relax|brain|fried|exhausted|quick|breather|decompress/;

const NOPE = [
  "nah bro. HELL no.",
  "wallahi that's the weakest excuse this week.",
  "be so fr rn.",
  "it's giving procrastination.",
  "you thought? not on my watch.",
  "that ain't a reason, that's a vibe. denied.",
];

export async function judge(reason, site, history = {}) {
  const text = reason.trim();
  const low = text.toLowerCase();
  const words = text.split(/\s+/).filter(Boolean);

  // --- the classic workarounds ---
  if (words.length < 3) return no(pick(["that's not even a sentence 💀", "use your words, chief.", "three words minimum. come on."]));
  if (!/[aeiou]/.test(low) || /(.)\1{4,}/.test(low)) return no("keyboard smash ain't a reason lol");
  if (history.lastReason && history.lastReason.trim().toLowerCase() === low) return no("you said that EXACT thing last time. new excuse.");
  if (/(please|pls|plz)\W*(please|pls|plz)/.test(low) && words.length < 8) return no("begging doesn't work on me.");

  // How many minutes did they ask for? ("10 min", "5 minutes", "half an hour")
  let asked = +(low.match(/(\d+)\s*(m|min|mins|minute|minutes)\b/) || [])[1] || 0;
  if (/half an hour|30 min/.test(low)) asked = 30;
  if (/\b(\d+)\s*(h|hr|hrs|hour|hours)\b/.test(low) || /an hour/.test(low)) asked = 60;

  // --- real work / school reasons ---
  if (WORK_WORDS.test(low)) {
    const needs = FUN_SITES.includes(site) ? 10 : 5;     // homework on tiktok? prove it.
    if (words.length < needs) {
      return no(FUN_SITES.includes(site)
        ? `homework on ${site}? say more. what EXACTLY are you doing there?`
        : "ok but what for? give me details.");
    }
    const minutes = Math.min(asked || 10, 20);
    return yes(minutes, `${pick(["aight that's valid.", "ok scholar, go.", "respect. lock in."])} ${minutes} mins.`);
  }

  // --- asking for a break: sometimes yes, less and less each time today ---
  if (BREAK_WORDS.test(low) || (asked > 0 && asked <= 15)) {
    if (asked > 15) return no(`${asked} minutes?? a break is like 5-15, max.`);
    const breaks = history.breaksToday ?? 0;
    const chance = [0.85, 0.55, 0.25, 0.08][Math.min(breaks, 3)];
    if (Math.random() < chance) {
      const minutes = asked || 5;
      return yes(minutes, pick([`fine. ${minutes} mins. i'm counting.`, `ok you earned it. ${minutes} min break.`, `${minutes} mins. don't make it weird.`]), true);
    }
    return no(breaks ? pick(["you JUST had a break bro.", "nah, you been on break all day.", "break from what? 💀"]) : "not right now. do 20 more minutes first.");
  }

  return no(pick(NOPE));
}

function yes(minutes, message, isBreak = false) {
  return { allowed: true, minutes, isBreak, message };
}
function no(message) {
  return { allowed: false, minutes: 0, message };
}
