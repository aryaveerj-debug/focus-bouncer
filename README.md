# 🕶️ Focus Bouncer

A Chrome extension that guards your most distracting sites. Try to open one and a bouncer stops you at the door. Convince it you actually need to get in, and you get a 10-minute pass.

## How to try it

1. Open Chrome and go to `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and pick this `focus-bouncer` folder
4. Go to youtube.com and meet the bouncer

Click the extension's icon (pin it from the puzzle-piece menu) to add or remove blocked sites.

## What's in here

| File | What it does |
|---|---|
| `manifest.json` | The extension's ID card: its name and what it's allowed to do |
| `background.js` | Watches where you browse and sends you to the bouncer |
| `bouncer.html` / `bouncer.js` | The bouncer screen |
| `judge.js` | The bouncer's brain: decides if your excuse is good enough |
| `popup.html` / `popup.js` | The little window when you click the icon |
| `sites.js` | Shared helpers for the block list and passes |
| `styles.css` | Shared colours and styling |

## Coming next

- [ ] Replace the keyword rules in `judge.js` with a real AI bouncer
- [ ] Stats: how many times you tried to sneak in
- [ ] Strict mode during homework hours
