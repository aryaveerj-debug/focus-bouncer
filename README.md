# 🕶️ Focus Bouncer

A Chrome extension that guards your most distracting sites. Try to open one and **Dez**, a pixel-art bouncer, stops you at the door. Give him a real reason (or earn a short break) and he unlocks it for a few minutes. Lazy excuses get roasted.

![Dez at the door](design-preview/r5-3-refusal-reason.jpg)

## Install it (about 2 minutes)

It isn't on the Chrome Web Store yet, so you load it yourself:

1. On this page, click the green **Code** button, then **Download ZIP**.
2. Find the ZIP in your Downloads and unzip it (right-click → **Extract All**).
3. Open Chrome and go to `chrome://extensions`.
4. Turn on **Developer mode** (switch in the top right).
5. Click **Load unpacked** and pick the unzipped `focus-bouncer` folder (the one with `manifest.json` inside).
6. Click the puzzle-piece icon in Chrome's toolbar and pin **Focus Bouncer**.

The key rack opens with a short tutorial. Try opening youtube.com to meet Dez.

## How to use it

- **Lock a site:** click the Focus Bouncer icon to open the key rack. Write a website on the key tag (`reddit`, `yt`, `insta` all work) and press Enter.
- **Get in:** open a locked site, or click its tag on the rack twice. Tell Dez why. Specific school reasons work. Breaks are allowed sometimes, but not back to back.
- **Stop locking a site:** click the × next to its tag twice.
- **See your stats:** the 📊 button shows your screen time on every website (today and the last 7 days), how often Dez stopped you, and every excuse you gave him.

Dez remembers your passes for 24 hours. Your sites, passes, excuses and screen time stay on your computer (only website names are tracked, never full page addresses, and anything older than 30 days is deleted). The only thing it loads from the internet is the pixel font (from Google Fonts).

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
- [ ] Strict mode during homework hours

## License

MIT. You can use, copy and change it, as long as you keep the license note. See [LICENSE](LICENSE).
