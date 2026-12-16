// Runs the bouncer screen: reads your excuse, asks the judge, lets you in or not.

import { grantPass, findBlockedSite, PASS_MINUTES } from "./sites.js";
import { judge } from "./judge.js";

const params = new URLSearchParams(location.search);
const site = params.get("site");
const targetUrl = params.get("url");

const form = document.getElementById("form");
const reasonBox = document.getElementById("reason");
const submitButton = document.getElementById("submit");
const verdict = document.getElementById("verdict");

document.getElementById("site").textContent = site ?? "that site";
reasonBox.focus();

// Only ever send you on to the site you were actually trying to visit.
const safeTarget = site && findBlockedSite(targetUrl ?? "", [site]) ? targetUrl : null;

function showVerdict(text, kind) {
  verdict.textContent = text;
  verdict.className = "verdict " + kind;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault(); // stop the page from reloading
  submitButton.disabled = true;
  showVerdict("The bouncer is thinking…", "thinking");

  const result = await judge(reasonBox.value, site);

  if (result.allowed && safeTarget) {
    await grantPass(site);
    showVerdict(`${result.message} You've got ${PASS_MINUTES} minutes.`, "yes");
    setTimeout(() => location.replace(safeTarget), 1500);
  } else {
    showVerdict(result.message, "no");
    submitButton.disabled = false;
    reasonBox.select();
  }
});

// "Back to work" closes this tab.
document.getElementById("leave").addEventListener("click", async () => {
  const tab = await chrome.tabs.getCurrent();
  if (tab) chrome.tabs.remove(tab.id);
});
