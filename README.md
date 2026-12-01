# Angad's Games

Calm, offline toddler games, installable on an iPad as a home-screen web app.

Live at **https://bdevgon12.github.io/angads-games/**

## How it works

- `index.html` is the toy shelf: the tiles, and a launcher that opens `games/<id>.html`.
- `games/*.html` are the games. Each is one self-contained page (its own CSS and JS).
  The newer games (Animal Friend, Jungle Walk, Play Park, Park Football) share a few helpers in `lib/`:
  - `lib/kit.js`: sound effects (giggles, boings, and animal calls such as the lion's roar and elephant's trumpet, all generated on the device), settings, and the press-and-hold grown-ups panel.
  - `lib/voice.js`: a silent stub. Spoken voice is switched off in every game; only sounds play.
  - `lib/scroll.js`: the endless side-scrolling world used by Jungle Walk and Play Park.
- `fonts/` holds self-hosted Nunito and Baloo 2, so nothing loads from the internet.
- `sw.js` precaches every file on first visit, then serves everything from the cache, so the app works in airplane mode.
- Photos you add inside a game stay **on the iPad** (in the browser's `localStorage`). They are never uploaded and never go in this repo.
  All games share about 5 MB, so photos are shrunk before saving (about 100–200 KB each). If space ever runs out,
  the game says so instead of dropping photos. To reset, remove photos in each game's grown-ups panel.

## Add a new game

1. Create `games/<id>.html`, a complete HTML page. Use only relative paths. For the fonts, add
   `<link rel="stylesheet" href="./fonts/fonts.css">` and use `font-family: Nunito` or `'Baloo 2'`.
   Don't load anything from another site, because it won't be available offline.
   To use the shared sounds and grown-ups panel, add `<script src="./lib/kit.js"></script>`.
   Animal Friend (`games/friend.html`) draws its animals in real 3D with WebGL, without any library.
2. In `index.html`, add an entry to the `GAMES` array: `{id:'<id>', name:'Tile name', bg:'#colour', svg:`...tile drawing...`}`.
3. In `sw.js`, add `'./games/<id>.html'` (and any new `lib/` file) to `FILES`. (The deploy fails with a clear error if you forget.)
4. Test locally: `python3 -m http.server 8000` and open http://localhost:8000.
5. Commit and push to `main`.

You never bump a version by hand. On every push to `main`, the GitHub Action stamps
`CACHE_VERSION` in `sw.js` with the commit SHA and deploys to GitHub Pages.

## Update the iPad

1. Push to `main` and wait for the **Deploy to GitHub Pages** action to go green (about 1 min).
2. On the iPad, on Wi-Fi: open Angad's Games from the home-screen icon. The new version downloads in the background.
3. Close the app fully (swipe it away in the app switcher) and open it again. The new version is now running and cached for offline use.

## Photos

Photos you added are kept across updates. They are only lost if you delete the home-screen app
or clear Safari website data.
