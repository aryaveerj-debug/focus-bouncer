# 🕶️ Focus Bouncer

A Chrome extension that guards your most distracting sites. Try to open one and a bouncer stops you at the door. Convince it you actually need to get in, and you get a 10-minute pass.

## How to try it

1. Open Chrome and go to `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and pick this `focus-bouncer` folder
4. Go to youtube.com and meet Dez, the bouncer

Click the extension's icon (pin it from the puzzle-piece menu) to open the **key rack**: write a website on the key tag and press Enter to lock it. Click a tag to ask Dez to let you in, or × to stop locking it. A short tutorial runs the first time.

## What's in here

| File | What it does |
|---|---|
| `manifest.json` | The extension's ID card: its name and what it's allowed to do |
| `background.js` | Watches where you browse and sends you to the bouncer |
| `bouncer.html` / `bouncer.js` / `bouncer.css` | The pixel-art door and key rack (drawn in code, sounds made in code too) |
| `judge.js` | The bouncer's brain: decides if your reason is good enough, and allows some breaks |
| `sites.js` | Shared helpers: the block list, passes, and turning "Reddit" into reddit.com |
| `design-preview/` | Earlier design rounds and screenshots |

## Coming next

- [ ] Replace the keyword rules in `judge.js` with a real AI bouncer
- [ ] Stats: how many times you tried to sneak in
- [ ] Strict mode during homework hours
