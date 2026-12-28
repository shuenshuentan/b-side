# B-Side

A phone app that finds songs for your Spotify playlists.

- **Tap a playlist** and songs that suit it come up one at a time, each with the song of yours it goes with. Listen, then **Add** or **Skip** (or swipe right or left). Adding puts it straight in the playlist, and you can undo it.
- **Any artist / New artists only**, under the playlist's name, leaves out artists already in it.
- **Something new** starts from what you've played lately and only brings artists you don't play yet. They go to Liked Songs, or a playlist you choose.

Only playlists you made, or make together with someone, show up. Spotify doesn't let apps read the others.

## How it matches

Spotify closed its own recommendations to new apps, so B-Side takes about 20 songs from the playlist and asks Last.fm what people play alongside them. Songs that several of yours point to come first. It then compares styles (Last.fm's tags) with the playlist as a whole, so something that doesn't fit the mood drops down. Skipping an artist makes them come up less, adding makes them come up more.

## Setting it up

1. In this repo: **Settings → Pages → Deploy from a branch → `main` / root**.
2. Open the address in Safari, then **Share → Add to Home Screen**, and open it from there.
3. The app walks through the two free keys it needs: a Spotify **Client ID** (needs Premium) and a **Last.fm API key**.

To let someone else use it, add their Spotify email under **User Management** in your Spotify app. Spotify allows five people.

## Privacy

Your Spotify sign-in, keys and skipped songs stay on the phone. Names of songs and artists go to Last.fm to find matches, without your name. The app never uses a Spotify Client Secret; don't put one in this repo.

Plain HTML, CSS and JavaScript, no build step. `logic.js` does the matching, `net.js` talks to Spotify and Last.fm, `app.js` is the screens. The text is set in Anybody, under the SIL Open Font License (`fonts/OFL.txt`).
