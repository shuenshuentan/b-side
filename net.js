// Talks to Spotify (your playlists) and Last.fm (which songs people play together).
import { plain, cleanTags } from './logic.js';
import { CLIENT_ID, LASTFM_KEY } from './config.js';
const KEY = 'b-side-v1', TAGS = 'b-side-tags';
const fresh = () => ({ cid: '', key: '', tok: null, skip: {}, taste: {}, col: {}, only: {}, to: null });
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } };
export const st = load(KEY, fresh());
export const tags = load(TAGS, {});
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
const saveTags = () => { try { const k = Object.keys(tags); for (const x of k.slice(0, Math.max(0, k.length - 1500))) delete tags[x]; localStorage.setItem(TAGS, JSON.stringify(tags)); } catch {} };
export const cid = () => CLIENT_ID || st.cid, lastKey = () => LASTFM_KEY || st.key;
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
async function pages(path, size, most) {
  const out = [], join = path.includes('?') ? '&' : '?';
  for (let at = 0; at < most; at += size) { const j = await sp(`${path}${join}limit=${size}&offset=${at}`); out.push(...(j.items || [])); if (!j.next) break; }
  return out;
}
export const me = () => sp('/me');
export const playlists = () => pages('/me/playlists', 50, 500);
export const playlistSongs = async (id) => (await pages(`/playlists/${id}/items`, 100, 2000)).map((e) => e && (e.item || e.track));
export const topSongs = (range) => sp(`/me/top/tracks?limit=50&time_range=${range}`).then((j) => j.items || []);
export const topArtists = (range) => sp(`/me/top/artists?limit=50&time_range=${range}`).then((j) => j.items || []);
export const liked = async () => (await pages('/me/tracks', 50, 300)).map((e) => e && (e.track || e.item));
export const find = async (song) => {
  const q = (s) => sp('/search?' + new URLSearchParams({ q: s, type: 'track', limit: 10 })).then((j) => j.tracks?.items || []);
  const clean = (s) => s.replace(/["]/g, '');
  const a = await q(`track:"${clean(song.title)}" artist:"${clean(song.artist)}"`);
  return a.length ? a : q(`${song.title} ${song.artist}`);
};
export const add = (to, uri) => to === 'liked' ? sp('/me/library?uris=' + encodeURIComponent(uri), { method: 'PUT' }) : sp(`/playlists/${to}/items`, { method: 'POST', body: JSON.stringify({ uris: [uri] }) });
export const remove = (to, uri) => to === 'liked' ? sp('/me/library?uris=' + encodeURIComponent(uri), { method: 'DELETE' }) : sp(`/playlists/${to}/items`, { method: 'DELETE', body: JSON.stringify({ items: [{ uri }] }) });

/* ---- Last.fm ---- */
async function fm(method, args, tries = 0) {
  const r = await get('https://ws.audioscrobbler.com/2.0/?' + new URLSearchParams({ method, ...args, autocorrect: 1, api_key: lastKey(), format: 'json' }));
  const j = await r.json().catch(() => ({ error: 8 }));
  if (!j.error) return j;
  if (j.error === 10 || j.error === 26) throw new Oops('Last.fm doesn’t accept that key. Check it in Settings.', 'key');
  if ([8, 11, 16, 29].includes(j.error)) { if (tries < 2) { await wait(900 * (tries + 1)); return fm(method, args, tries + 1); } throw new Oops('Last.fm is not answering right now. Try again in a minute.', 'fm'); }
  return {}; // it doesn't know this song or artist
}
const list = (x) => Array.isArray(x) ? x : x ? [x] : [];
export const similar = async (s) => list((await fm('track.getSimilar', { track: s.title, artist: s.artist, limit: 60 })).similartracks?.track).map((t) => ({ title: t.name, artist: t.artist?.name, match: Math.min(1, +t.match || 0) }));
export const similarArtists = async (a) => list((await fm('artist.getSimilar', { artist: a, limit: 12 })).similarartists?.artist).map((x) => ({ name: x.name, match: Math.min(1, +x.match || 0) }));
export const artistSongs = async (a) => list((await fm('artist.getTopTracks', { artist: a, limit: 4 })).toptracks?.track).map((t) => ({ title: t.name, artist: t.artist?.name || a }));
export const checkKey = (k) => { const was = st.key; st.key = k; return fm('tag.getInfo', { tag: 'pop' }).catch((e) => { st.key = was; throw e; }); };
export async function learnTags(artists) {
  const need = [...new Map(artists.map((a) => [plain(a), a])).values()].filter((a) => !tags[plain(a)]);
  await each(need, async (a) => { tags[plain(a)] = cleanTags(list((await fm('artist.getTopTags', { artist: a })).toptags?.tag), a); });
  if (need.length) saveTags();
}
// Five at a time, which stays inside Last.fm's limit. One missing answer doesn't matter; all of them failing does.
export async function each(items, fn, n = 5) {
  const todo = [...items]; let ok = 0, bad = null;
  await Promise.all(Array.from({ length: n }, async () => { while (todo.length) { try { await fn(todo.shift()); ok++; } catch (e) { bad = e; if (e.kind === 'key' || e.kind === 'in' || e.kind === 'net') { todo.length = 0; } } } }));
  if (bad && (!ok || bad.kind === 'key' || bad.kind === 'in')) throw bad;
}
