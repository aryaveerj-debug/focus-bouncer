// The little window that opens when you click the extension's icon.
// Shows the blocked sites, any passes you have, and lets you add or remove sites.

import { getState, hasPass, cleanSite } from "./sites.js";

const list = document.getElementById("list");
const form = document.getElementById("add");
const input = document.getElementById("newSite");
const error = document.getElementById("error");

async function render() {
  const { blocked, passes } = await getState();
  list.replaceChildren();

  if (blocked.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "Nothing blocked. The club is open.";
    list.append(empty);
    return;
  }

  for (const site of blocked) {
    const row = document.createElement("li");

    const name = document.createElement("span");
    name.className = "name";
    name.textContent = site;
    row.append(name);

    if (hasPass(site, passes)) {
      const minutesLeft = Math.ceil((passes[site] - Date.now()) / 60000);
      const pass = document.createElement("span");
      pass.className = "pass";
      pass.textContent = `🎟️ ${minutesLeft} min`;
      row.append(pass);
    }

    const remove = document.createElement("button");
    remove.className = "remove";
    remove.textContent = "×";
    remove.title = `Stop blocking ${site}`;
    remove.addEventListener("click", async () => {
      await chrome.storage.local.set({ blocked: blocked.filter((s) => s !== site) });
      render();
    });
    row.append(remove);

    list.append(row);
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const site = cleanSite(input.value);
  if (!site) {
    error.textContent = "That doesn't look like a website.";
    return;
  }

  const { blocked } = await getState();
  if (!blocked.includes(site)) {
    await chrome.storage.local.set({ blocked: [...blocked, site] });
  }
  input.value = "";
  error.textContent = "";
  render();
});

render();
