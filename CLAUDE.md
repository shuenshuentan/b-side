# Notes for working on B-Side

- This repo is public. Never commit names, playlists, sign-ins or a Spotify Client Secret. Tests use made-up songs.
- The look: every playlist is a record label, a big circle with a hole, in its own two colours. One song at a time, set in Anybody. Swiping rolls the label as far as the finger moved. No text under 17px.
- It must not look like Us, Fit Check, Spent, Lift Log, Margins or Hotel Mamá.
- Spotify's February 2026 rules: search returns at most 10, playlist songs are at `/playlists/{id}/items` (`item`, not `track`), saving is `PUT /me/library?uris=`. Recommendations, audio features, related artists, artist top tracks and preview clips are gone, so don't use them. Playback is Spotify's own embed.
- Saved data must survive every update: keep the `b-side-v1` key and the shapes in `fresh()`.
- Bump `VERSION` in both `sw.js` and `app.js` on every change, and run `node tools/test.mjs` and `python3 tools/smoke.py` before shipping. A new file goes in `SHELL`.
