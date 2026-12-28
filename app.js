import * as L from './logic.js';
import * as N from './net.js';
const VERSION = 3, { st, save } = N, $ = (q, r = document) => r.querySelector(q), app = $('#app');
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
  if (mine) return shelf();
  show('<p class="wait">Getting your playlists</p>');
  try {
    const [who, all] = await Promise.all([N.me(), N.playlists()]);
    mine = all.filter((p) => p && (p.owner?.id === who.id || p.collaborative)).map((p) => ({ id: p.id, name: p.name || 'Untitled', n: (p.items || p.tracks)?.total ?? 0 }));
    if (!deck) shelf();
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
function open(id) {
  const p = (mine || []).find((x) => x.id === id);
  deck = { id, name: p ? p.name : 'Something new', queue: [], ready: [], used: new Set(), seen: new Set(), rounds: 0 };
  history.pushState({ deck: id }, ''); drawDeck(); more(deck);
}
const target = () => deck.id === 'new' ? (st.to && names()[st.to] ? st.to : 'liked') : deck.id;
function drawDeck() {
  const o = deck.id === 'new' ? `<button class="opt" data-do="to">Saves to ${esc(target() === 'liked' ? 'Liked Songs' : names()[target()])}</button>` : `<button class="opt" data-do="only" aria-pressed="${!!st.only[deck.id]}">${st.only[deck.id] ? 'New artists only' : 'Any artist'}</button>`;
  show(`<header><button class="ic" data-do="home" aria-label="Back">${I.back}</button><div><h1>${esc(deck.name)}</h1>${o}</div></header>
    <div class="play"></div><div class="song" aria-live="polite"></div>
    <div class="two"><button data-do="skip">Skip</button><button class="yes" data-do="add">${deck.id === 'new' ? 'Save' : 'Add'}</button></div>`, 'deck');
  drawSong();
}
function drawSong() {
  const d = $('.song'); if (!d || !deck) return; const s = deck.now;
  for (const b of document.querySelectorAll('.two button')) b.disabled = !s;
  if (!s) {
    $('.play').innerHTML = '';
    d.innerHTML = deck.end ? `<p class="end">${esc(deck.end)}</p><button class="again" data-do="more">Try again</button>` : `<p class="end">${deck.rounds ? 'Finding more' : 'Listening to what’s in here'}</p>`;
    return;
  }
  d.innerHTML = `<h2 class="title">${esc(s.name)}</h2><p class="artist">${esc(s.artists.join(', '))}</p><p class="why">${esc(L.because(s, deck.id))}</p>`;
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
async function round(d) {
  if (!d.songs) await songsFor(d);
  if (!d.songs.length) { d.end = d.id === 'new' ? 'Play some music on Spotify first, so there’s something to go on' : 'Put a song or two in here first'; d.dry = true; return; }
  let seeds = L.pickSeeds(d.songs, 14, d.used); if (!seeds.length) { d.used.clear(); seeds = L.pickSeeds(d.songs, 14); }
  seeds.forEach((s) => d.used.add(L.keyOf(s))); seeds = [...new Map(seeds.map((s) => [L.plain(s.artist), s])).values()];
  const near = d.near ||= new Map(), asked = d.asked ||= new Set(), taste = st.taste;
  const not = new Set([...d.has, ...d.seen, ...(st.skip[d.id] || [])]), known = d.id === 'new' || st.only[d.id] ? d.known : new Set();
  const [own] = await Promise.all([d.mood ? null : N.moods(d.songs = L.shuffle(d.songs)).catch(() => []), N.each(seeds, async (seed) => { const id = await N.artistId(seed); if (id) L.addNear(near, seed, await N.alike(id)); })]);
  if (own) { d.feels = d.songs.map((s, i) => ({ s, v: own[i] })).filter((x) => x.v); d.mood = L.moodOf(d.feels); }
  const cands = new Map(), who = L.nearest(near, 16, { asked, known, taste }); who.forEach((a) => asked.add(a.id));
  const close = (a) => a.from.reduce((t, f) => t + 0.3 + f.match, 0), top = Math.max(1, ...who.map(close));
  await N.each(who.flatMap((a) => [[a, 0], [a, 1]]), async ([a, page]) => {
    for (const t of await N.songsBy(a.name, page)) { const s = L.toSong(t); if (!s || L.odd(t.name)) continue; const key = L.keyOf({ artist: a.name, title: s.title }); if (!cands.has(key) && !s.artists.some((x) => not.has(L.keyOf({ artist: x, title: s.title })))) cands.set(key, { ...s, name: s.title, artist: a.name, key, from: a.from, near: 0.5 + close(a) / top }); }
  }, 5);
  let list = [...cands.values()];
  if (d.mood) { const v = await N.moods(list); list = list.map((c, i) => ({ ...c, v: v[i] })).filter((c) => c.v); }
  d.pool = [...(d.pool || []), ...list]; d.rounds++; sift(d);
}
// Puts everything found so far in order. Runs again after every Skip and Add, so the next songs move away from or towards that one.
function sift(d) {
  const no = d.no || [], left = d.pool.filter((c) => !d.seen.has(c.key)).map((c) => { if (!d.mood || !c.v) return { ...c, score: c.near }; const j = L.judge(c.v, d.mood, no); return j.ok ? { ...c, like: j.like, score: j.fit * c.near } : null; }).filter(Boolean);
  d.queue = L.rank(left, { taste: st.taste, max: d.id === 'new' ? 2 : 3, shown: d.shown ||= [] });
}
// Keeps two songs ready behind the one showing.
async function more(d) {
  if (d.busy) return; d.busy = true; d.end = ''; let empty = 0; const live = () => deck === d;
  try {
    while (live() && !d.dry && d.ready.length < (d.now ? 2 : 1)) {
      if (!d.queue.length) { if (empty++ > 3) { d.end = 'That’s all I can find for now'; break; } const mode = !!st.only[d.id]; await round(d); if (mode !== !!st.only[d.id]) { d.queue = []; empty = 0; } continue; }
      const c = d.queue.shift(); if (d.seen.has(c.key)) continue; d.seen.add(c.key); empty = 0; d.shown.push(L.plain(c.artist)); d.ready.push(c);
      if (!d.now) { d.now = d.ready.shift(); if (live()) drawSong(); }
    }
  } catch (e) { if (!e.kind) console.error(e); if (live() && e.kind === 'in') { d.busy = false; return setup(e.message); } d.end = e.kind ? e.message : 'Something went wrong'; }
  d.busy = false; if (live() && !d.now) { d.end ||= 'That’s all I can find for now'; drawSong(); }
}
const next = () => { deck.now = deck.ready.shift(); drawSong(); more(deck); };
const lean = (s, n) => { const a = L.plain(s.artist); st.taste[a] = (st.taste[a] || 0) + n; };
function choose(yes) {
  const d = deck, s = d?.now; if (!s) return; const to = target();
  if (yes) {
    lean(s, 1); save();
    const put = N.add(to, s.uri); d.has.add(s.key);
    put.then(() => { const p = (mine || []).find((q) => q.id === to); if (p) p.n++; say(to === 'liked' ? 'Saved to Liked Songs' : `Added to ${names()[to] || 'your playlist'}`, ['Undo', () => N.remove(to, s.uri).then(() => { if (p) p.n--; d.has.delete(s.key); lean(s, -1); save(); say('Taken out again'); }, (e) => say(e.message))]); },
      (e) => { d.has.delete(s.key); d.seen.delete(s.key); lean(s, -1); save(); say(e.message); if (deck === d) d.ready.push(s); if (deck === d && !d.now) next(); });
  } else { lean(s, -1); (st.skip[d.id] ||= []).push(s.key); st.skip[d.id] = st.skip[d.id].slice(-1500); save(); }
  if (s.v && d.mood) { if (yes) { d.feels.push({ s: { ...s, title: s.name }, v: s.v }); d.mood = L.moodOf(d.feels); } else (d.no ||= []).push({ s, v: s.v }); }
  if (d.pool) sift(d);
  if (deck === d) next();
}

/* ---- settings and the "saves to" list ---- */
function sheet(html) { const s = $('#sheet'); s.innerHTML = html; s.showModal(); s.scrollTop = 0; }
const settings = () => sheet(`<h2>Settings</h2>
  ${st.tok ? '<button data-do="out">Disconnect Spotify<small>Your playlists stay as they are</small></button>' : ''}
  <button data-do="forget">Bring back skipped songs<small>${Object.values(st.skip).reduce((n, a) => n + a.length, 0)} skipped so far</small></button>
  <button data-do="cid0">Change the Spotify Client ID</button>
  <p>Matches come from <a href="https://www.deezer.com" target="_blank" rel="noopener">Deezer</a> and <a href="https://reccobeats.com" target="_blank" rel="noopener">ReccoBeats</a>, songs from Spotify. Version ${VERSION}</p><button data-do="close">Close</button>`);
const acts = {
  copy: (b) => navigator.clipboard.writeText(N.home()).then(() => { $('i', b).textContent = 'Copied'; }, () => say('Press and hold the address to copy it')),
  in: () => N.signIn(), settings, close: () => $('#sheet').close(), home: () => history.back(), skip: () => choose(false), add: () => choose(true), more: () => { deck.dry = false; if (deck.songs && !deck.songs.length) deck.songs = null; deck.end = ''; drawSong(); more(deck); },
  only: () => { st.only[deck.id] = !st.only[deck.id]; save(); for (const s of [...deck.ready, ...(deck.now ? [deck.now] : [])]) deck.seen.delete(s.key); Object.assign(deck, { queue: [], ready: [], now: null, end: '' }); const d = deck = { ...deck, busy: false, seen: new Set(deck.seen), used: new Set(), near: null, asked: null, pool: [], shown: [] }; drawDeck(); more(d); },
  to: () => sheet(`<h2>Save new finds to</h2><button data-to="liked">Liked Songs</button>${mine.map((p) => `<button data-to="${esc(p.id)}">${esc(p.name)}</button>`).join('')}`),
  forget: () => { st.skip = {}; st.taste = {}; save(); $('#sheet').close(); say('Skipped songs can come up again'); },
  out: () => { st.tok = null; save(); mine = null; $('#sheet').close(); setup(); },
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
