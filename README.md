# B-Side

A phone app that finds songs for your Spotify playlists.

- **Tap a playlist** and songs that suit it come up one at a time, each with the songs of yours it feels like. Listen, then **Add** or **Skip**. Adding puts it straight in the playlist, and you can undo it.
- **Any artist / New artists only**, under the playlist's name, leaves out artists already in it.
- **Something new** starts from what you've played lately and only brings artists you don't play yet. They go to Liked Songs, or a playlist you choose.

Only playlists you made, or make together with someone, show up. Spotify doesn't let apps read the others.

## How it matches

Spotify closed its own recommendations to new apps, and Last.fm now charges for its data. So B-Side works in two steps:

1. **Who:** it takes about 14 artists from the playlist and asks Deezer who is similar to each. The 16 that yours have most in common go through, with about 20 songs each.
2. **Mood:** ReccoBeats has numbers for how songs sound: energy, how bright or dark, acoustic or not, tempo and so on. Each new song is compared with the few songs in the playlist it's closest to, so a playlist can hold more than one mood. If it isn't close to any, it's dropped. A playlist where everything sounds alike is judged more strictly.

Skipping a song moves the next ones away from how it sounds, and adding one moves them towards it.

`tools/match.html` shows what the matching makes of any few songs you type in, without signing in.

## Setting it up

1. In this repo: **Settings → Pages → Deploy from a branch → `main` / root**.
2. Open the address in Safari, then **Share → Add to Home Screen**, and open it from there.
3. The app walks through making the one thing it needs, a free Spotify **Client ID** (needs Premium).

To let someone else use it, add their Spotify email under **User Management** in your Spotify app. Spotify allows five people.

## Privacy

Your Spotify sign-in, Client ID and skipped songs stay on the phone. Names of songs and artists go to Deezer, and Spotify's song codes to ReccoBeats, to find matches, without your name. The app never uses a Spotify Client Secret; don't put one in this repo.

Plain HTML, CSS and JavaScript, no build step. `logic.js` does the matching, `net.js` talks to Spotify, Deezer and ReccoBeats, `app.js` is the screens.
