// The bouncer's brain.
//
// VERSION 1 (no AI): simple keyword rules.
// Later we replace this one function with a call to Claude, and nothing else
// in the extension has to change. That's why it's in its own file.

const BAD_EXCUSES = [
  "bored", "chill", "relax", "scroll", "procrastinat", "for fun",
  "one video", "one more", "5 min", "five min", "break", "funny", "memes",
];

const GOOD_REASONS = [
  "homework", "school", "class", "assignment", "project", "tutorial",
  "teacher", "study", "research", "learn", "lecture", "exam", "test",
];

export async function judge(reason, site) {
  const text = reason.toLowerCase();

  if (text.trim().length < 15) {
    return { allowed: false, message: "That's not even a sentence. Try harder." };
  }

  if (BAD_EXCUSES.some((word) => text.includes(word))) {
    return {
      allowed: false,
      message: `Nah. That sounds like you just want to waste time on ${site}. Back to work.`,
    };
  }

  if (GOOD_REASONS.some((word) => text.includes(word))) {
    return { allowed: true, message: "Alright, that checks out. You're in." };
  }

  return {
    allowed: false,
    message: "Not convincing. What do you actually need it for?",
  };
}
