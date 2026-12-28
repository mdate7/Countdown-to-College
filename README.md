# Countdown to Columbia

A home-screen web app for iPhone: countdowns to the first day of classes, the move to New York and first training, plus an admin to-do list, packing lists, a summer training plan, fitness goals and a photo gallery.

- Plain HTML, CSS and JavaScript. No build step.
- Everything she enters is saved on her phone only (browser storage; photos in IndexedDB). None of it is sent anywhere. Outside calls: for the weather, the app asks [Open-Meteo](https://open-meteo.com) for the weather in New York and Reading (just those two map positions). It can be turned off in Settings.
- Back up / Restore in Settings makes or reads a `.json` file that includes photos.
- Works offline once opened (service worker). **Bump `VERSION` in `sw.js` whenever any file changes**, so phones pick up the update.
- Her name is not in the code. Send her the link with `?name=…` on the end (or type it in Settings). The manifest has no start_url on purpose, so the home screen icon keeps that address.
- Photos can be shared as a file: Settings → Share photos only on one phone, then Restore or import on hers.
- Ten photos come built in (the `photos` folder). They are added to the gallery once on first open, and two of them appear in the welcome slides. If she deletes one it stays deleted. Remove a file from `photos/`, `BUILT_IN_PHOTOS` in app.js and `sw.js` to take it out of the app.
- **Row to New York:** ticked-off sessions with metres (typed in, or read from names like "8 × 500m" or "2 × 6k") plus extra metres she logs move a boat along a route from Reading, down the Thames and across the Atlantic (about 6,060 km). Map data in `atlantic.js`, coastlines from Natural Earth (public domain).
- **Home screen:** a drawn New York skyline at the top (`images/nyc-dusk.svg`, our own drawing) with one line for the nearest date; tapping it opens all the countdowns.
- **New York right now:** clocks and weather for New York and Reading.
- **Daily New York quiz:** one question a day from `quiz.js`, the same order for everyone, starting with question 1 on Christmas Day. A fun fact shows after answering, and the streak counts days answered, right or wrong.
- **New York bucket list:** starts empty. "Get suggestions" offers ideas from a built-in list (with map positions) to add or turn down. She can add her own, tick them off with a photo, and pin them on a **New York map** (Leaflet in `lib/leaflet`, BSD licence; map tiles from OpenStreetMap (tile.openstreetmap.org, free, no key; light personal use is within their tile usage policy)). The map is the second outside call: it only fetches map squares of New York.
- **To buy:** split into "In the UK before I go" and "In the US" (`where: uk|us` on each item). Older items get a best guess from their words (e.g. "when I land" → US); she can move any item in its edit form.
- **My places:** the map also holds any place she wants (halls, boathouse, a favourite café) with a name and note, stored in `data.places`. Ticking "Add to my bucket list" turns it into a bucket list item instead. The map opens from the home screen.

## Hosting
GitHub Pages: Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`.

Fonts: DM Serif Display and Inter, both under the SIL Open Font License.

## Preview modes (for setting up, not for her)
In Settings, tap the version number at the bottom five times quickly (works in the home screen app). Or open the site with `?preview=1` on the end of the link. Settings then shows a Preview section on that phone only:
- **First open:** what she sees the first time, with example items.
- **Fully filled in:** sample dates, lists, training, goals. The gallery shows the built-in photos.
- **Her real data:** back to normal.

Preview copies are kept separately, so her data is never touched. The same section controls the Christmas welcome slides (Off / Once / Every open, plus Show it now). Five taps again (or `?preview=0`) hides it.
