// Talks to Spotify (your playlists), Deezer (which artists are alike), ListenBrainz (which songs are played together) and ReccoBeats (how songs feel) and LRCLIB (their words).
import { plain, bare, feel, keyOf, odd, pickMatch } from './logic.js';
import { about } from './words.js';
import { CLIENT_ID } from './config.js';
const KEY = 'b-side-v1';
const fresh = () => ({ cid: '', key: '', tok: null, skip: {}, taste: {}, only: {}, love: {}, say: {}, log: {}, to: null });
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } };
export const st = load(KEY, fresh());
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
export const cid = () => CLIENT_ID || st.cid;
export const home = () => location.origin + location.pathname.replace(/index\.html$/, '');
export class Oops extends Error { constructor(msg, kind) { super(msg); this.kind = kind; } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, opt) { try { return await fetch(url, opt); } catch { throw new Oops('No connection. Check the internet and try again.', 'net'); } }

/* ---- signing in, without a secret (PKCE) ---- */
const SCOPE = 'playlist-read-private playlist-read-collaborative playlist-modify-public playlist-modify-private user-top-read user-library-read user-library-modify';
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function signIn() {
  const v = b64(crypto.getRandomValues(new Uint8Array(48))), state = b64(crypto.getRandomValues(new Uint8Array(12)));
  localStorage.setItem('b-side-in', JSON.stringify({ v, state }));
  const c = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  location.assign('https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: cid(), response_type: 'code', redirect_uri: home(), code_challenge_method: 'S256', code_challenge: c, state, scope: SCOPE }));
}
async function token(body) {
  const r = await get('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: cid(), ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status >= 500 || r.status === 429) throw new Oops('Spotify is not answering right now. Try again in a minute.', 'net');
    if (j.error === 'invalid_grant') { st.tok = null; save(); }
    throw new Oops(j.error === 'invalid_client' ? 'Spotify doesn’t know that Client ID. Check it in Settings.' : 'Spotify needs you to connect again.', 'in');
  }
  st.tok = { a: j.access_token, r: j.refresh_token || st.tok?.r, until: Date.now() + (j.expires_in - 60) * 1000 }; save();
}
export async function comeBack() { // true if this page load was the return from Spotify
  const q = new URLSearchParams(location.search); if (!q.has('code') && !q.has('error')) return false;
  let kept = null; try { kept = JSON.parse(localStorage.getItem('b-side-in')); } catch {}
  localStorage.removeItem('b-side-in'); history.replaceState(null, '', home());
  if (q.has('error')) throw new Oops('Spotify wasn’t connected. Try again when you’re ready.', 'in');
  if (!kept || kept.state !== q.get('state')) { if (st.tok) return false; throw new Oops('That sign-in was started somewhere else. Connect again from here.', 'in'); }
  await token({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: home(), code_verifier: kept.v });
  return true;
}
let renewing = null;
const renew = () => renewing ||= token({ grant_type: 'refresh_token', refresh_token: st.tok.r }).finally(() => { renewing = null; });

async function sp(path, opt = {}, tries = 0) {
  if (!st.tok) throw new Oops('Spotify needs you to connect again.', 'in');
  if (Date.now() > st.tok.until) await renew();
  const r = await get('https://api.spotify.com/v1' + path, { ...opt, headers: { Authorization: 'Bearer ' + st.tok.a, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (r.status === 401 && !tries) { st.tok.until = 0; return sp(path, opt, 1); }
  if (r.status === 429) { const s = +r.headers.get('Retry-After') || 3; if (s <= 10 && tries < 3) { await wait(s * 1000); return sp(path, opt, tries + 1); } throw new Oops('Spotify wants a break from requests. Try again in a little while.', 'slow'); }
  if (r.status === 401) throw new Oops('Spotify needs you to connect again.', 'in');
  if (r.status === 403) throw new Oops('Spotify said no. Check that the account is Premium and is on the user list of your Spotify app.', 'no');
  if (!r.ok) throw new Oops(`Spotify had a problem (${r.status}). Try again.`, 'bad');
  const t = await r.text(); try { return JSON.parse(t); } catch { return {}; }
}
async function pages(path, size, most) { // the first page says how many there are, and the rest come together
  const page = (at) => sp(`${path}${path.includes('?') ? '&' : '?'}limit=${size}&offset=${at}`), a = await page(0), ats = [];
  for (let at = size; at < Math.min(a.total ?? (a.next ? most : 0), most); at += size) ats.push(at);
  const rest = []; await each(ats.map((at, i) => [at, i]), async ([at, i]) => { rest[i] = (await page(at)).items || []; }, 4, true);
  return [...(a.items || []), ...rest.flat()];
}
export const me = () => sp('/me');
export const playlists = () => pages('/me/playlists', 50, 500);
export const playlistSongs = async (id) => (await pages(`/playlists/${id}/items`, 100, 2000)).map((e) => e && (e.item || e.track));
export const topSongs = (range) => sp(`/me/top/tracks?limit=50&time_range=${range}`).then((j) => j.items || []);
export const topArtists = (range) => sp(`/me/top/artists?limit=50&time_range=${range}`).then((j) => j.items || []);
export const liked = async () => (await pages('/me/tracks', 50, 300)).map((e) => e && (e.track || e.item));
// An artist's songs, 10 at a time because that's the most Spotify gives. Only exact name matches, since search is loose.
export async function songsBy(who, page) {
  const n = plain(who.name), list = ((await sp('/search?' + new URLSearchParams({ q: `artist:"${who.name.replace(/"/g, '')}"`, type: 'track', limit: 10, offset: page * 10 }))).tracks?.items || []).filter((t) => t?.artists?.some((a) => plain(a.name) === n));
  // Several artists can share a name. The right one is known, or is the one with the songs Deezer has for it.
  const idOf = (t) => t.artists.find((a) => plain(a.name) === n).id, ids = [...new Set(list.map(idOf))];
  if (!who.sid && ids.length > 1) {
    const top = new Set(await best(who.id).catch(() => [])), hits = (i) => list.filter((t) => idOf(t) === i && top.has(bare(t.name))).length, b = ids.sort((x, y) => hits(y) - hits(x))[0];
    if (hits(b)) who.sid = b;
  }
  return who.sid ? list.filter((t) => t.artists.some((a) => a.id === who.sid)) : list;
}
export const find = async (c) => { const q = (x) => x.replace(/"/g, ''); return pickMatch((await sp('/search?' + new URLSearchParams({ q: `track:"${q(c.title)}" artist:"${q(c.artist)}"`, type: 'track', limit: 5 }))).tracks?.items || [], c); };
export const add = (to, uri) => to === 'liked' ? sp('/me/library?uris=' + encodeURIComponent(uri), { method: 'PUT' }) : sp(`/playlists/${to}/items`, { method: 'POST', body: JSON.stringify({ uris: [uri] }) });
export const remove = (to, uri) => to === 'liked' ? sp('/me/library?uris=' + encodeURIComponent(uri), { method: 'DELETE' }) : sp(`/playlists/${to}/items`, { method: 'DELETE', body: JSON.stringify({ items: [{ uri }] }) });

/* ---- Deezer. It needs no key, but browsers may only read it as a script (JSONP). That script runs in a locked frame of its own, so it can
   never touch this page or the Spotify sign-in kept here. ---- */
const PEN = `<script>onmessage=(e)=>{const{n,url}=e.data,s=document.createElement('script'),done=(d)=>{s.remove();delete window['c'+n];parent.postMessage({n,d},'*')};window['c'+n]=done;s.onerror=()=>done(null);s.src=url+'&output=jsonp&callback=c'+n;document.head.append(s)};parent.postMessage({up:1},'*')<\/script>`;
let pen = null, count = 0; const asks = new Map();
const frame = () => pen ||= new Promise((ok) => {
  const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.hidden = true; f.title = 'Deezer';
  addEventListener('message', (e) => { if (e.source !== f.contentWindow) return; if (e.data.up) return ok(f); asks.get(e.data.n)?.(e.data.d); asks.delete(e.data.n); });
  f.srcdoc = PEN; document.body.append(f);
});
const sent = []; // Deezer allows 50 questions in 5 seconds, and they may come all at once
async function turn() { for (;;) { const now = Date.now(); while (sent.length && sent[0] < now - 5200) sent.shift(); if (sent.length < 45) { sent.push(now); return; } await wait(sent[0] + 5250 - now); } }
export async function dz(path, args = {}, tries = 0) {
  const f = await frame(); await turn();
  const n = ++count, url = `https://api.deezer.com${path}?${new URLSearchParams({ ...args })}`;
  const j = await new Promise((ok) => { asks.set(n, ok); setTimeout(() => { asks.delete(n); ok(null); }, 12000); f.contentWindow.postMessage({ n, url }, '*'); });
  if (j && !j.error) return j;
  if (!j || j.error.code === 4 || j.error.code === 700) { if (tries < 2) { await wait(j ? 2500 : 600); return dz(path, args, tries + 1); } throw new Oops(navigator.onLine ? 'Deezer, which finds the matches, is not answering. Try again in a minute.' : 'No connection. Check the internet and try again.', 'dz'); }
  return {}; // it doesn't know this one
}
// Who is who and who is like whom hardly changes, so the last 2000 answers stay on the phone and the next time starts sooner.
const NEAR = 'b-side-near', kept = load(NEAR, {}), once = new Map(); let later;
const keep = (k, fn) => {
  if (k in kept) return Promise.resolve(kept[k]);
  if (!once.has(k)) once.set(k, fn().then((v) => { if (v !== undefined) { kept[k] = v; clearTimeout(later); later = setTimeout(() => { const l = Object.keys(kept); for (const x of l.slice(0, Math.max(0, l.length - 2000))) delete kept[x]; try { localStorage.setItem(NEAR, JSON.stringify(kept)); } catch {} }, 1500); } return v; }).catch((e) => { once.delete(k); throw e; }));
  return once.get(k);
};
// Looks the artist up by one of their songs first, because plenty of artists share a name.
export const artistId = (s) => keep('a' + plain(s.artist), async () => {
  const a = plain(s.artist), q = (x) => x.replace(/"/g, '');
  const hit = ((await dz('/search', { q: `artist:"${q(s.artist)}" track:"${q(bare(s.title))}"`, limit: 10 })).data || []).find((t) => plain(t.artist?.name) === a);
  if (hit) return hit.artist.id;
  return ((await dz('/search/artist', { q: s.artist, limit: 10 })).data || []).filter((x) => plain(x.name) === a).sort((x, y) => (y.nb_fan || 0) - (x.nb_fan || 0))[0]?.id;
});
const best = (id) => keep('t' + id, async () => ((await dz(`/artist/${id}/top`, { limit: 25 })).data || []).map((t) => bare(t.title)));
// Already on the phone, so asking costs nothing.
export const knows = (s) => { const id = kept['a' + plain(s.artist)]; return !!id && 'r' + id in kept; };
export const alike = (id) => keep('r' + id, async () => ((await dz(`/artist/${id}/related`, { limit: 20 })).data || []).map((a) => ({ id: a.id, name: a.name })));

/* ---- ListenBrainz: which songs people play in one sitting. No key. Strong for English-language music, thin for Chinese, so Deezer stays beside it. ---- */
const LAB = 'https://labs.api.listenbrainz.org/', HOW = 'session_based_days_9000_session_300_contribution_5_threshold_15_limit_50_skip_30';
const lab = async (path, args) => { const r = await fetch(`${LAB}${path}/json?${new URLSearchParams(args)}`, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Oops('ListenBrainz is not answering.', 'lab'); return r.json(); };
export const together = (s) => keep('s' + keyOf(s), async () => {
  const a = plain(s.artist), t = bare(s.title), hit = (await lab('recording-search', { query: `${s.artist} ${t}` })).find((x) => bare(x.recording_name) === t && !odd(x.recording_name) && plain(x.artist_credit_name).includes(a));
  return hit ? (await lab('similar-recordings', { recording_mbids: hit.recording_mbid, algorithm: HOW })).slice(0, 25).map((x) => ({ title: x.recording_name, artist: x.artist_credit_name.replace(/ (feat\.|ft\.|featuring) .*$/i, ''), score: x.score })) : [];
});

/* ---- ReccoBeats: energy, brightness, tempo and so on for a song. No key. Its own recommendations are random hits, so they aren't used. ---- */
const felt = new Map(); // Spotify id or ISRC to numbers, or null if it doesn't know the song
async function ask(ids) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch('https://api.reccobeats.com/v1/audio-features?ids=' + ids.join(',')).catch(() => null);
    if (r?.ok) { for (const f of (await r.json()).content || []) { const v = feel(f); if (v.some((x) => !Number.isFinite(x))) continue; felt.set(f.href?.split('/').pop(), v); if (f.isrc) felt.set(f.isrc, v); } for (const x of ids) if (!felt.has(x)) felt.set(x, null); return; }
    if (r && r.status !== 429 && r.status < 500) return;
    await wait(r?.status === 429 ? Math.min(8, +r.headers.get('Retry-After') || 3) * 1000 : 800);
  }
}
const inForties = async (ids) => { const l = [...new Set(ids)].filter((x) => x && !felt.has(x)), parts = []; while (l.length) parts.push(l.splice(0, 40)); await each(parts, ask, 3); };
export async function moods(songs) { // the same recording often has several Spotify ids, so what's missed is looked up by its ISRC
  await inForties(songs.map((s) => s.id)); await inForties(songs.filter((s) => !felt.get(s.id)).map((s) => s.isrc));
  return songs.map((s) => felt.get(s.id) || felt.get(s.isrc) || null);
}

/* ---- LRCLIB: a song's words, only to work out what it's about. No key. It allows a dozen quickly, then wants a pause. ---- */
// Gives null when nobody wrote the words down, and undefined when there was no answer, which says nothing about the song.
const read = new Map(), queue = []; let hush = 0, busy = 0;
const spot = async () => { if (busy >= 4) await new Promise((r) => queue.push(r)); else busy++; }, leave = () => { const n = queue.shift(); n ? n() : busy--; };
export function words(s) {
  const k = keyOf(s); if (read.has(k)) return read.get(k);
  const go = (async () => { await spot(); try {
    for (let i = 0; i < 4; i++) {
      while (Date.now() < hush) await wait(hush - Date.now() + Math.random() * 150);
      const r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams({ track_name: bare(s.title), artist_name: s.artist })).catch(() => null);
      if (r?.ok) { const a = plain(s.artist), hit = (await r.json().catch(() => [])).find((x) => x.plainLyrics && (plain(x.artistName).includes(a) || a.includes(plain(x.artistName)))); return hit ? about(hit.plainLyrics, s.title) : null; }
      if (r && r.status !== 429 && r.status < 500) return null;
      hush = Math.max(hush, Date.now() + Math.min(10, +r?.headers.get('Retry-After') || 2) * 1000);
    }
    read.delete(k); return undefined;
  } finally { leave(); } })();
  read.set(k, go); return go;
}

// Several at a time. One missing answer doesn't matter; all of them failing does.
export async function each(items, fn, n = 8, all = false) {
  const todo = [...items]; let ok = 0, bad = null;
  await Promise.all(Array.from({ length: n }, async () => { while (todo.length) { try { await fn(todo.shift()); ok++; } catch (e) { bad = e; if (e.kind === 'in' || e.kind === 'net') { todo.length = 0; } } } }));
  if (bad && (all || !ok || bad.kind === 'in')) throw bad;
}
