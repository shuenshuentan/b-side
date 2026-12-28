# Notes for working on B-Side

- This repo is public. Never commit names, playlists, sign-ins or a Spotify Client Secret. Tests use made-up songs.
- The look is plain on purpose, for now: white, the phone's own lettering, Spotify's player with the real cover. The owner will choose a look after using it. Turned down so far: record labels, photo-player styles, a serif list, glowing covers, line ribbons, paper cut-outs, blurred gradients, tiles, silk, marbled ink, dots, 70s stripes, and one line, curve or letter in two flat colours. They like abstract shapes, beautiful lettering, lots of empty space, and how Spent looks. Ask for a real example before drawing more.
- It must not look like Us, Fit Check, Spent, Lift Log, Margins or Hotel Mamá.
- Spotify's February 2026 rules: search returns at most 10, playlist songs are at `/playlists/{id}/items` (`item`, not `track`), saving is `PUT /me/library?uris=`. Recommendations, audio features, related artists, artist top tracks and preview clips are gone, so don't use them. Playback is Spotify's own embed.
- Saved data must survive every update: keep the `b-side-v1` key and the shapes in `fresh()`.
- Bump `VERSION` in both `sw.js` and `app.js` on every change, and run `node tools/test.mjs` and `python3 tools/smoke.py` before shipping. A new file goes in `SHELL`.
- Last.fm has needed a paid plan for any key since 1 December 2026. Matching uses Deezer's public data, which needs no key but sends no CORS headers, so `net.js` reads it as JSONP inside a sandboxed frame. Keep it in that frame: a script on the page itself could read the Spotify sign-in. Limit: 50 requests in 5 seconds. `tools/match.html` tries the matching live.
- The owner's priority is mood, above genre, era or fame. `judge()` and `moodOf()` in `logic.js` decide it, from ReccoBeats' numbers (no key, 40 ids per request, CORS allowed). ReccoBeats' own recommendations were tried and are random hits.
