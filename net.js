// Talks to Spotify (your playlists), Deezer (which artists are alike) and ReccoBeats (how songs feel).
import { plain, bare, feel } from './logic.js';
import { CLIENT_ID } from './config.js';
const KEY = 'b-side-v1';
const fresh = () => ({ cid: '', key: '', tok: null, skip: {}, taste: {}, only: {}, to: null });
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
// An artist's songs, 10 at a time because that's the most Spotify gives. Only exact name matches, since search is loose.
export const songsBy = async (name, page) => ((await sp('/search?' + new URLSearchParams({ q: `artist:"${name.replace(/"/g, '')}"`, type: 'track', limit: 10, offset: page * 10 }))).tracks?.items || []).filter((t) => t?.artists?.some((a) => plain(a.name) === plain(name)));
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
let slot = 0; // Deezer allows 50 questions in 5 seconds
export async function dz(path, args = {}, tries = 0) {
  const f = await frame(), t = Math.max(Date.now(), slot); slot = t + 115; await wait(t - Date.now());
  const n = ++count, url = `https://api.deezer.com${path}?${new URLSearchParams({ ...args })}`;
  const j = await new Promise((ok) => { asks.set(n, ok); setTimeout(() => { asks.delete(n); ok(null); }, 12000); f.contentWindow.postMessage({ n, url }, '*'); });
  if (j && !j.error) return j;
  if (!j || j.error.code === 4 || j.error.code === 700) { if (tries < 2) { await wait(j ? 2500 : 600); return dz(path, args, tries + 1); } throw new Oops(navigator.onLine ? 'Deezer, which finds the matches, is not answering. Try again in a minute.' : 'No connection. Check the internet and try again.', 'dz'); }
  return {}; // it doesn't know this one
}
const once = new Map(), keep = (k, fn) => { if (!once.has(k)) once.set(k, fn().catch((e) => { once.delete(k); throw e; })); return once.get(k); };
// Looks the artist up by one of their songs first, because plenty of artists share a name.
export const artistId = (s) => keep('a' + plain(s.artist), async () => {
  const a = plain(s.artist), q = (x) => x.replace(/"/g, '');
  const hit = ((await dz('/search', { q: `artist:"${q(s.artist)}" track:"${q(bare(s.title))}"`, limit: 10 })).data || []).find((t) => plain(t.artist?.name) === a);
  if (hit) return hit.artist.id;
  return ((await dz('/search/artist', { q: s.artist, limit: 10 })).data || []).filter((x) => plain(x.name) === a).sort((x, y) => (y.nb_fan || 0) - (x.nb_fan || 0))[0]?.id;
});
export const alike = (id) => keep('r' + id, async () => ((await dz(`/artist/${id}/related`, { limit: 20 })).data || []).map((a) => ({ id: a.id, name: a.name })));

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

// Several at a time. One missing answer doesn't matter; all of them failing does.
export async function each(items, fn, n = 8) {
  const todo = [...items]; let ok = 0, bad = null;
  await Promise.all(Array.from({ length: n }, async () => { while (todo.length) { try { await fn(todo.shift()); ok++; } catch (e) { bad = e; if (e.kind === 'in' || e.kind === 'net') { todo.length = 0; } } } }));
  if (bad && (!ok || bad.kind === 'in')) throw bad;
}
