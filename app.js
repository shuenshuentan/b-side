import * as L from './logic.js';
import * as N from './net.js';
import { isLove, named } from './words.js';
const VERSION = 10, { st, save } = N, $ = (q, r = document) => r.querySelector(q), app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { back: icon('M15 4 7 12l8 8'), dots: icon('M4 7h16M4 17h16') };
let mine = null, deck = null, sayT, leaving = false;
const names = () => Object.fromEntries((mine || []).map((p) => [p.id, p.name]));

function say(text, act) {
  const el = $('#say'); clearTimeout(sayT); el.innerHTML = `<span>${esc(text)}</span>`; el.classList.add('on');
  if (act) { const b = document.createElement('button'); b.textContent = act[0]; b.onclick = () => { el.classList.remove('on'); act[1](); }; el.append(b); }
  sayT = setTimeout(() => el.classList.remove('on'), act ? 6000 : 4000);
}
function show(html, cls = '') { app.className = cls; app.innerHTML = html; app.scrollTop = 0; }

/* ---- first time ---- */
function setup(msg = '') {
  deck = null;
  if (!N.cid()) {
    show(`<div class="set"><h1>Let B-Side see your playlists</h1>
      <ol><li>Open the <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">Spotify developer page</a>, log in and tap <b>Create app</b>. Any name works. It needs Premium.</li>
      <li>Under <b>Redirect URIs</b>, add exactly this:<button class="copy" data-do="copy">${esc(N.home())}<i>Copy</i></button></li>
      <li>Tick <b>Web API</b>, save, and copy the <b>Client ID</b>. Leave the secret alone.</li></ol>
      <form data-do="cid"><label>Client ID<input name="v" autocapitalize="off" autocomplete="off" spellcheck="false" required></label><p class="err" role="alert">${esc(msg)}</p><button class="go">Next</button></form></div>`);
  } else show(`<div class="set"><h1>All set. Connect Spotify and pick a playlist.</h1><p class="err" role="alert">${esc(msg)}</p><button class="go" data-do="in">Connect Spotify</button><button class="link" data-do="settings">Settings</button></div>`);
}

/* ---- your playlists ---- */
async function start() {
  if (!N.cid() || !st.tok) return setup();
  deck = null; if (leaving) return location.reload();
  if (mine) { shelf(); return void ahead(); }
  show('<p class="wait">Getting your playlists</p>');
  try {
    const [who, all] = await Promise.all([N.me(), N.playlists()]);
    mine = all.filter((p) => p && (p.owner?.id === who.id || p.collaborative)).map((p) => ({ id: p.id, name: p.name || 'Untitled', n: (p.items || p.tracks)?.total ?? 0 }));
    if (!deck) { shelf(); ahead(); }
  } catch (e) { e.kind === 'in' ? setup(e.message) : trouble(e, start); }
}
function shelf() {
  show(`<header><h1>B-Side</h1><button class="ic" data-do="settings" aria-label="Settings">${I.dots}</button></header>
    <ul class="shelf"><li><button data-open="new"><span>Something new<small>Artists you don’t play yet</small></span></button></li>${mine.map((p) => `<li><button data-open="${esc(p.id)}"><span>${esc(p.name)}<small>${p.n} ${p.n === 1 ? 'song' : 'songs'}</small></span></button></li>`).join('')}</ul>
    ${mine.length ? '' : '<p class="pad">No playlists of your own yet. Only ones you made, or make together with someone, can show up here.</p>'}`, 'home');
}
function trouble(e, again) {
  if (e.kind === undefined) console.error(e);
  show(`<div class="set"><h1>${esc(e.kind ? e.message : 'Something went wrong.')}</h1><button class="go" data-do="again">Try again</button><button class="link" data-do="settings">Settings</button></div>`);
  $('[data-do=again]').onclick = (ev) => { ev.stopPropagation(); again(); };
}

/* ---- one song at a time ---- */
const make = (id, from = {}) => ({ id, name: (mine || []).find((x) => x.id === id)?.name || 'Something new', queue: [], ready: [], used: new Set(), seen: new Set(from.seen), shown: [], pool: [], rounds: 0, songs: from.songs, has: from.has, known: from.known, feels: from.feels, mood: from.mood, full: from.full });
const learnt = (d) => L.lessons(st.log[d.id], st.taste);
const live = (d) => deck === d || d.early;
/* The next few songs of each playlist wait on the phone, so opening it again needs no looking first. */
const NEXT = 'b-side-next', STAMP = 6; let stash = {}; try { stash = JSON.parse(localStorage.getItem(NEXT)) || {}; } catch {} if (stash.v !== STAMP) stash = { v: STAMP };
const putBy = () => { try { localStorage.setItem(NEXT, JSON.stringify(stash)); } catch {} };
function keepNext(d) { const l = [d.now, ...d.ready].filter(Boolean).slice(0, 4).map(({ id, uri, name, title, artist, artists, key, why, v, w }) => ({ id, uri, name, title, artist, artists, key, why, v, w })); if (l.length) stash[d.id] = l; else delete stash[d.id]; putBy(); }
function wake(id) {
  const d = make(id), no = new Set(st.skip[id] || []), l = (stash[id] || []).filter((s) => !no.has(s.key));
  for (const s of l) { d.seen.add(s.key); d.shown.push(L.plain(s.artist)); } d.now = l.shift(); d.ready = l; return d;
}
const early = new Map();
// While you look at the list, the first songs for the top playlists get found.
async function ahead() {
  for (const p of [...mine.slice(0, 4), { id: 'new' }]) { if (deck || document.hidden) return; if (stash[p.id] || early.has(p.id) || p.n === 0) continue; const d = make(p.id); d.early = true; early.set(p.id, d); await more(d); if (!d.now) early.delete(p.id); }
}
function open(id) {
  deck = early.get(id) || wake(id); early.delete(id); deck.early = false;
  history.pushState({ deck: id }, ''); drawDeck(); more(deck);
}
// What it's meant to be about: what you said, or else its name, or else what the words of its songs say.
const theme = (d) => { if (d.id === 'new') return null; const t = st.say[d.id] ?? (named(d.name) ? 'love' : st.love[d.id]); return t === 'no' ? null : t; };
async function guess(d) {
  if (d.id === 'new' || st.say[d.id] || st.love[d.id] || named(d.name) || d.songs.length < 4) return;
  const got = (await Promise.all(L.shuffle(d.songs).slice(0, 6).map((s) => N.words(s).catch(() => null)))).filter(Boolean); if (got.length < 3) return;
  const share = (f) => got.filter(f).length / got.length; st.love[d.id] = share((a) => isLove(a, false, 2.3)) >= 0.65 ? 'love' : share((a) => isLove(a, true)) >= 0.8 ? 'sad' : 'no'; save();
  if (theme(d) && !d.checked) { for (const s of d.ready) d.seen.delete(s.key); d.ready = []; if (deck === d) { const b = $('[data-do=love]'); if (b) b.textContent = 'Love songs only'; } more(d); }
}
const target = () => deck.id === 'new' ? (st.to && names()[st.to] ? st.to : 'liked') : deck.id;
function drawDeck() {
  const o = deck.id === 'new' ? `<button class="opt" data-do="to">Saves to ${esc(target() === 'liked' ? 'Liked Songs' : names()[target()])}</button>` : `<button class="opt" data-do="only" aria-pressed="${!!st.only[deck.id]}">${st.only[deck.id] ? 'New artists only' : 'Any artist'}</button><button class="opt" data-do="love">${theme(deck) ? 'Love songs only' : 'Any subject'}</button>`;
  show(`<header><button class="ic" data-do="home" aria-label="Back">${I.back}</button><div><h1>${esc(deck.name)}</h1><div class="opts">${o}</div></div></header>
    <div class="play"></div><div class="song" aria-live="polite"></div>
    <div class="two"><button data-do="skip">Skip</button><button class="yes" data-do="add">${deck.id === 'new' ? 'Save' : 'Add'}</button></div>`, 'deck');
  drawSong();
}
function drawSong() {
  const d = $('.song'); if (!d || !deck) return; const s = deck.now;
  for (const b of document.querySelectorAll('.two button')) b.disabled = !s;
  if (!s) {
    $('.play').innerHTML = '';
    d.innerHTML = deck.end ? `<p class="end">${esc(deck.end)}</p><button class="again" data-do="more">Try again</button>` : `<p class="end">${deck.rounds ? 'Finding more' : 'Finding songs'}</p>`;
    return;
  }
  d.innerHTML = `<h2 class="title">${esc(s.name)}</h2><p class="artist">${esc(s.artists.join(', '))}</p><p class="why">${esc(s.why)}</p>`;
  // A new frame each time, because changing the address of an old one adds a step to Back.
  const f = document.createElement('iframe'); f.title = `Listen to ${s.name}`; f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen'; f.src = `https://open.spotify.com/embed/track/${encodeURIComponent(s.id)}?utm_source=generator`;
  $('.play').replaceChildren(f);
}

async function songsFor(d) {
  if (d.id !== 'new') { d.songs = (await N.playlistSongs(d.id)).map(L.toSong).filter(Boolean); d.has = new Set(d.songs.flatMap((s) => s.artists.map((a) => L.keyOf({ artist: a, title: s.title })))); d.known = new Set(d.songs.flatMap((s) => s.artists.map(L.plain))); return; }
  const [a, b, ar, br, lk] = await Promise.all([N.topSongs('short_term'), N.topSongs('medium_term'), N.topArtists('medium_term'), N.topArtists('long_term'), N.liked()]);
  const top = [...a, ...b].map(L.toSong).filter(Boolean), kept = lk.map(L.toSong).filter(Boolean);
  d.songs = [...new Map((top.length >= 10 ? top : [...top, ...kept]).map((s) => [L.keyOf(s), s])).values()];
  d.has = new Set([...top, ...kept].map(L.keyOf)); d.known = new Set([...[...top, ...kept].flatMap((s) => s.artists), ...[...ar, ...br].map((x) => x.name)].map(L.plain));
}
// One round: pick songs to start from, find the artists they have in common, then keep only those artists' songs that sound like songs already here.
// The very first round is a small one, so there's something to hear soon. A big one follows by itself.
async function round(d) {
  const small = !d.rounds, many = small ? 6 : 14;
  if (!d.songs) { await songsFor(d); late(d); d.guess = guess(d).catch(() => {}); }
  if (!d.songs.length) { d.end = d.id === 'new' ? 'Play some music on Spotify first, so there’s something to go on' : 'Put a song or two in here first'; d.dry = true; return; }
  let seeds = L.pickSeeds(d.songs, many, d.used); if (!seeds.length) { d.used.clear(); seeds = L.pickSeeds(d.songs, many); }
  seeds.forEach((s) => d.used.add(L.keyOf(s))); seeds = [...new Map(seeds.map((s) => [L.plain(s.artist), s])).values()];
  // Similar artists get looked up for every artist in the playlist, not only for these few. That finds two to three times as many right ones.
  const count = {}; for (const s of d.songs) { const a = L.plain(s.artist); count[a] = (count[a] || 0) + 1; }
  const linked = d.linked ||= new Set(), every = [...new Map(L.shuffle(d.songs).map((s) => [L.plain(s.artist), s])).values()].sort((a, b) => count[L.plain(b.artist)] - count[L.plain(a.artist)]);
  const links = [...new Map([...seeds, ...(small ? every.filter(N.knows) : every.slice(0, 200).filter((s) => !linked.has(L.plain(s.artist))).slice(0, 90))].map((s) => [L.plain(s.artist), s])).values()].filter((s) => !linked.has(L.plain(s.artist)));
  const near = d.near ||= new Map(), asked = d.asked ||= new Set(), { taste, lead } = learnt(d);
  const not = new Set([...d.has, ...d.seen, ...(st.skip[d.id] || [])]), known = d.id === 'new' || st.only[d.id] ? d.known : new Set();
  // Songs played together with these. They all add up in d.found, so an answer that comes late counts in the next round.
  const found = d.found ||= [], tried = d.tried ||= new Set();
  const asking = N.each(seeds, async (seed) => { const list = await N.together(seed); if (list.length) found.push({ seed, list }); }).catch(() => {});
  const [own] = await Promise.all([d.full || (small && d.mood) ? null : N.moods((d.songs = L.shuffle(d.songs)).slice(0, small ? 40 : 9999)).catch(() => []), links.length ? N.each(links, async (s) => { const a = L.plain(s.artist), id = await N.artistId(s); if (id) L.addNear(near, { ...s, n: count[a] }, await N.alike(id)); linked.add(a); }, small ? 8 : 16) : null]);
  if (own) { d.feels = d.songs.slice(0, own.length).map((s, i) => ({ s, v: own[i] })).filter((x) => x.v); d.mood = L.moodOf(d.feels); d.full = !small || d.songs.length <= 40; }
  await Promise.race([asking, new Promise((r) => setTimeout(r, small ? 600 : 5000))]);
  const pairs = L.tally(found, { not: new Set([...not, ...tried]), known, alike: new Set([...d.known, ...[...near.values()].map((a) => L.plain(a.name))]) }).slice(0, small ? 8 : 24); pairs.forEach((p) => tried.add(p.key));
  const cands = new Map(), who = L.nearest(near, small ? (pairs.length > 5 ? 4 : 7) : pairs.length > 12 ? 10 : 16, { asked, known, taste, lead }); who.forEach((a) => asked.add(a.id));
  // And more by artists already in there, those with several songs first: people often add more by the same ones.
  const also = known.size || d.id === 'new' ? [] : every.filter((s) => !asked.has('own' + L.plain(s.artist))).slice(0, small ? 2 : 6).map((s) => ({ id: 'own' + L.plain(s.artist), name: s.artist, sid: s.aid, own: true, from: [{ seed: s, match: 1, n: count[L.plain(s.artist)] }] })); also.forEach((a) => asked.add(a.id));
  await N.each([...also, ...who].flatMap((a) => small ? [[a, 0]] : [[a, 0], [a, 1]]), async ([a, page]) => {
    for (const t of await N.songsBy(a, page)) { const s = L.toSong(t); if (!s || L.odd(t.name)) continue; const key = L.keyOf({ artist: a.name, title: s.title }); if (!cands.has(key) && !s.artists.some((x) => not.has(L.keyOf({ artist: x, title: s.title })))) cands.set(key, { ...s, name: s.title, artist: a.name, key, from: a.from, by: a.id, own: a.own, near: 1 }); }
  }, 7);
  await N.each(pairs, async (p) => {
    const s = L.toSong(await N.find(p)); if (!s || s.artists.some((x) => not.has(L.keyOf({ artist: x, title: s.title })))) return;
    const n = (p.sure ? 0.9 : 0.35) + 0.9 * p.sum / pairs[0].sum * (p.sure ? 1 : 0.4), old = cands.get(p.key); if (old) old.plus = 0.3; else cands.set(p.key, { ...s, pair: true, name: s.title, artist: p.artist, key: p.key, from: p.from, near: n });
  }, 7);
  let list = [...cands.values()];
  if (d.mood) { const v = await N.moods(list); list = list.map((c, i) => ({ ...c, v: v[i] })); }
  d.pool = [...(d.pool || []), ...list]; d.rounds++; sift(d);
}
// Puts everything found so far in order. Runs again after every Skip and Add, so the next songs move away from or towards that one.
function sift(d) {
  const { no, lead, taste } = learnt(d), kin = new Map(), top = Math.max(1, ...[...(d.near?.values() || [])].map((e) => L.close(e, lead)));
  const close = (c) => c.pair ? c.near : (c.own ? 0.9 + 0.15 * Math.min(4, c.from[0].n) : 0.5 + L.close(d.near.get(c.by) || c, lead) / top) + (c.plus || 0);
  const all = d.pool.map((c) => { const j = d.mood && c.v ? L.judge(c.v, d.mood, no) : null; if (j) { const a = L.plain(c.artist); kin.has(a) ? kin.get(a).push(j) : kin.set(a, [j]); } return { c, j }; });
  const left = all.filter(({ c }) => !d.seen.has(c.key)).map(({ c, j }) => { if (!d.mood) return { ...c, score: close(c) }; const fit = j ? (j.ok ? j.fit : 0) : L.guessFit(kin.get(L.plain(c.artist)) || []); return fit ? { ...c, like: j?.like, score: fit * close(c) } : null; }).filter(Boolean);
  d.queue = L.rank(left, { taste, max: d.id === 'new' ? 2 : 3, shown: d.shown ||= [], own: d.id === 'new' ? new Set() : d.known });
}
// Songs kept from last time may have been added since, in Spotify itself.
function late(d) {
  const old = (s) => s && s.artists.some((a) => d.has.has(L.keyOf({ artist: a, title: s.title }))); d.ready = d.ready.filter((s) => !old(s));
  if (old(d.now)) { d.now = d.ready.shift(); if (deck === d) drawSong(); }
}
// Keeps three songs ready behind the one showing.
async function more(d) {
  if (d.busy) return; d.busy = true; d.end = ''; let empty = 0;
  const load = () => d.loading ||= round(d).finally(() => { d.loading = null; });
  try {
    while (live(d) && !d.dry && d.ready.length < (d.now ? 3 : 1)) {
      if (!d.queue.length) { if (empty++ > 4) { d.end = 'That’s all I can find for now'; break; } await load(); if (d.guess && !d.now) await Promise.race([d.guess, new Promise((r) => setTimeout(r, 2500))]); continue; }
      const mode = theme(d), few = d.queue.splice(0, mode ? 4 : 1).filter((c) => !d.seen.has(c.key)); few.forEach((c) => d.seen.add(c.key));
      const about = mode ? await Promise.all(few.map((c) => N.words(c).catch(() => undefined))) : []; if (mode) d.checked = true;
      const put = (c) => { empty = 0; c.why = L.because(c, d.id) + (c.blind ? '. Its words couldn’t be checked' : ''); c.w = c.own ? [] : [...new Set(c.from.map((f) => f.seed.artist))].slice(0, 12); d.shown.push(L.plain(c.artist)); d.ready.push(c); };
      few.forEach((c, i) => {
        const a = about[i]; if (!mode) return put(c);
        if (a ? isLove(a, mode === 'sad') : named(c.name)) { d.sure = (d.sure || 0) + 1; return put(c); }
        if (a) return;
        if (a === undefined && (c.tries = (c.tries || 0) + 1) < 3) { d.seen.delete(c.key); return d.queue.push(c); } // no answer yet, so it waits its turn again
        (d.blind ||= []).push({ ...c, blind: true }); // nobody wrote its words down
      });
      while (d.blind?.length && (d.sure || 0) >= 3) { d.sure -= 3; put(d.blind.shift()); }
      if (!d.now && d.ready.length) { d.now = d.ready.shift(); if (deck === d) drawSong(); }
    }
  } catch (e) { if (!e.kind) console.error(e); if (deck === d && e.kind === 'in') { d.busy = false; return setup(e.message); } d.end = e.kind ? e.message : 'Something went wrong'; }
  d.busy = false; keepNext(d); if (deck === d && !d.now) { d.end ||= 'That’s all I can find for now'; drawSong(); }
  if (deck === d && !d.deep && !d.dry && d.now && d.rounds < 2) { d.deep = true; load().then(() => more(d), () => {}); }
}
const next = () => { deck.now = deck.ready.shift(); drawSong(); more(deck); };
// Every skip and add is remembered for its playlist, on this phone only.
function note(d, s, y) { const l = st.log[d.id] ||= []; l.push({ k: s.key, t: s.name, a: s.artist, y, v: s.v ? s.v.map((x) => Math.round(x * 100) / 100) : null, w: s.w || [] }); st.log[d.id] = l.slice(-200); }
const unnote = (d, s) => { const l = st.log[d.id] || [], i = l.findLastIndex((x) => x.y && x.k === s.key); if (i >= 0) l.splice(i, 1); };
const lean = (s, n) => { const a = L.plain(s.artist); st.taste[a] = (st.taste[a] || 0) + n; };
function choose(yes) {
  const d = deck, s = d?.now; if (!s) return; const to = target();
  if (yes) {
    lean(s, 1); note(d, s, 1); save();
    const put = N.add(to, s.uri); d.has.add(s.key);
    put.then(() => { const p = (mine || []).find((q) => q.id === to); if (p) p.n++; say(to === 'liked' ? 'Saved to Liked Songs' : `Added to ${names()[to] || 'your playlist'}`, ['Undo', () => N.remove(to, s.uri).then(() => { if (p) p.n--; d.has.delete(s.key); lean(s, -1); unnote(d, s); save(); say('Taken out again'); }, (e) => say(e.message))]); },
      (e) => { d.has.delete(s.key); d.seen.delete(s.key); lean(s, -1); unnote(d, s); save(); say(e.message); if (deck === d) d.ready.push(s); if (deck === d && !d.now) next(); });
  } else {
    // Another one by the same artist, already waiting, goes back in line.
    const a = L.plain(s.artist); d.ready = d.ready.filter((c) => { if (L.plain(c.artist) !== a || !c.from) return true; d.seen.delete(c.key); const i = d.shown.lastIndexOf(a); if (i >= 0) d.shown.splice(i, 1); return false; });
    lean(s, -1); note(d, s, 0); (st.skip[d.id] ||= []).push(s.key); st.skip[d.id] = st.skip[d.id].slice(-1500); save(); }
  if (yes && s.v && d.mood) { d.feels.push({ s: { title: s.name }, v: s.v }); d.mood = L.moodOf(d.feels); }
  sift(d); if (deck === d) { next(); keepNext(d); }
}

/* ---- settings and the "saves to" list ---- */
function sheet(html) { const s = $('#sheet'); s.innerHTML = html; s.showModal(); s.scrollTop = 0; }
const settings = () => sheet(`<h2>Settings</h2>
  ${st.tok ? '<button data-do="out">Disconnect Spotify<small>Your playlists stay as they are</small></button>' : ''}
  <button data-do="forget">Bring back skipped songs<small>${Object.values(st.skip).reduce((n, a) => n + a.length, 0)} skipped so far</small></button>
  <button data-do="list">Copy what I skipped and added<small>As text, to paste somewhere</small></button>
  <button data-do="cid0">Change the Spotify Client ID</button>
  <p>Matches come from <a href="https://www.deezer.com" target="_blank" rel="noopener">Deezer</a>, <a href="https://listenbrainz.org" target="_blank" rel="noopener">ListenBrainz</a> and <a href="https://reccobeats.com" target="_blank" rel="noopener">ReccoBeats</a>, what songs are about from <a href="https://lrclib.net" target="_blank" rel="noopener">LRCLIB</a>, songs from Spotify. Version ${VERSION}</p><button data-do="close">Close</button>`);
// Starts this playlist over after a choice above changed, without fetching its songs again.
function again() { const o = deck; for (const s of [...o.ready, ...(o.now ? [o.now] : [])]) o.seen.delete(s.key); delete stash[o.id]; putBy(); deck = make(o.id, o); deck.deep = false; drawDeck(); more(deck); }
const acts = {
  copy: (b) => navigator.clipboard.writeText(N.home()).then(() => { $('i', b).textContent = 'Copied'; }, () => say('Press and hold the address to copy it')),
  in: () => N.signIn(), settings, close: () => $('#sheet').close(), home: () => history.back(), skip: () => choose(false), add: () => choose(true), more: () => { deck.dry = false; if (deck.songs && !deck.songs.length) deck.songs = null; deck.end = ''; drawSong(); more(deck); },
  only: () => { st.only[deck.id] = !st.only[deck.id]; save(); again(); },
  love: () => { st.say[deck.id] = theme(deck) ? 'no' : 'love'; save(); again(); },
  to: () => sheet(`<h2>Save new finds to</h2><button data-to="liked">Liked Songs</button>${mine.map((p) => `<button data-to="${esc(p.id)}">${esc(p.name)}</button>`).join('')}`),
  list: (b) => {
    const text = Object.entries(st.log).filter(([, l]) => l.length).map(([id, l]) => { const one = (y) => l.filter((x) => x.y === y).map((x) => `- ${x.t}, ${x.a}`).join('\n') || '- none'; return `${id === 'new' ? 'Something new' : names()[id] || 'A playlist'}\nSkipped:\n${one(0)}\nAdded:\n${one(1)}`; }).join('\n\n');
    const tell = (t) => { $('small', b).textContent = t; }; if (!text) return tell('Nothing yet'); navigator.clipboard.writeText(text).then(() => tell('Copied'), () => tell('Copying didn’t work. Try again.'));
  },
  forget: () => { st.skip = {}; st.taste = {}; for (const id in st.log) st.log[id] = st.log[id].filter((x) => x.y); save(); stash = { v: STAMP }; putBy(); early.clear(); $('#sheet').close(); say('Skipped songs can come up again'); },
  out: () => { st.tok = null; save(); mine = null; stash = { v: STAMP }; putBy(); early.clear(); $('#sheet').close(); setup(); },
  cid0: () => { st.cid = ''; st.tok = null; save(); mine = null; $('#sheet').close(); setup(); },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.open) open(b.dataset.open);
  else if (b.dataset.to) { st.to = b.dataset.to; save(); $('#sheet').close(); $('.opt').textContent = `Saves to ${target() === 'liked' ? 'Liked Songs' : names()[target()]}`; }
  else if (b.dataset.do) acts[b.dataset.do]?.(b);
});
document.addEventListener('submit', (e) => {
  e.preventDefault(); const f = e.target, v = f.v.value.trim(), err = $('.err', f);
  if (!/^[0-9a-f]{32}$/i.test(v)) { err.textContent = 'That should be 32 letters and numbers. Copy it again.'; return; }
  st.cid = v; save(); setup();
});

addEventListener('keydown', (e) => { if (deck && !$('#sheet').open) { if (e.key === 'ArrowLeft') choose(false); if (e.key === 'ArrowRight') choose(true); } });
addEventListener('popstate', () => { $('#sheet').close(); if (deck) start(); });
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') e.target.close(); });

if ('serviceWorker' in navigator) { const had = navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { if (deck) leaving = true; else if (!$('.set input')?.value) location.reload(); } }); }
(async () => { try { await N.comeBack(); } catch (e) { return setup(e.message); } start(); })();
