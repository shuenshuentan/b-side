import * as L from './logic.js';
import * as N from './net.js';
const VERSION = 1, { st, save } = N, $ = (q, r = document) => r.querySelector(q), app = $('#app');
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
// Biggest size that fits its box without breaking a word.
function fit(el, big, small) { let s = big; el.classList.remove('tight'); el.classList.add('fitting'); const over = () => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1; el.style.fontSize = s + 'px'; while (s > small && over()) el.style.fontSize = (s -= 1) + 'px'; const cut = over(); el.classList.remove('fitting'); el.classList.toggle('tight', cut); }
const fitAll = () => { for (const e of document.querySelectorAll('.disc.pick b')) fit(e, e.closest('.wide') ? 44 : 27, 17); const t = $('.deck .title span'); if (t) fit(t, 62, 20); };
function show(html, cls = '') { app.className = cls; app.innerHTML = html; app.scrollTop = 0; fitAll(); }

/* ---- first time ---- */
const steps = (n) => `<p class="n">${n} of 2</p>`;
function setup(msg = '') {
  deck = null;
  if (!N.cid()) {
    show(`<div class="set">${steps(1)}<h1>Let B-Side see your playlists</h1>
      <ol><li>Open the <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">Spotify developer page</a>, log in and tap <b>Create app</b>. Any name works. It needs Premium.</li>
      <li>Under <b>Redirect URIs</b>, add exactly this:<button class="copy" data-do="copy">${esc(N.home())}<i>Copy</i></button></li>
      <li>Tick <b>Web API</b>, save, and copy the <b>Client ID</b>. Leave the secret alone.</li></ol>
      <form data-do="cid"><label>Client ID<input name="v" autocapitalize="off" autocomplete="off" spellcheck="false" required></label><p class="err" role="alert">${esc(msg)}</p><button class="go">Next</button></form></div>`, 'silver');
  } else if (!N.lastKey()) {
    show(`<div class="set">${steps(2)}<h1>Let it hear what goes together</h1>
      <p>Last.fm knows which songs people play side by side. It’s free.</p>
      <ol><li>Open <a href="https://www.last.fm/api/account/create" target="_blank" rel="noopener">Last.fm’s key page</a> and log in or sign up.</li><li>Give it any name, leave the callback empty, and copy the <b>API key</b>.</li></ol>
      <form data-do="key"><label>API key<input name="v" autocapitalize="off" autocomplete="off" spellcheck="false" required></label><p class="err" role="alert">${esc(msg)}</p><button class="go">Next</button></form></div>`, 'silver');
  } else show(`<div class="set"><h1>All set. Connect Spotify and pick a playlist.</h1><p class="err" role="alert">${esc(msg)}</p><button class="go" data-do="in">Connect Spotify</button><button class="link" data-do="settings">Settings</button></div>`, 'silver');
}

/* ---- every playlist is a record ---- */
const colour = (id) => { if (!(id in st.col)) { st.col[id] = Object.keys(st.col).length % 7; save(); } return st.col[id]; };
async function start() {
  if (!N.cid() || !N.lastKey() || !st.tok) return setup();
  deck = null; if (leaving) return location.reload();
  if (mine) return shelf();
  show('<p class="wait">Getting your playlists</p>', 'silver');
  try {
    const [who, all] = await Promise.all([N.me(), N.playlists()]);
    mine = all.filter((p) => p && (p.owner?.id === who.id || p.collaborative)).map((p) => ({ id: p.id, name: p.name || 'Untitled', n: (p.items || p.tracks)?.total ?? 0 }));
    if (!deck) shelf();
  } catch (e) { e.kind === 'in' ? setup(e.message) : trouble(e, start); }
}
function shelf() {
  show(`<header><h1>B-Side</h1><button class="ic" data-do="settings" aria-label="Settings">${I.dots}</button></header>
    <button class="disc pick wide new" data-open="new"><b>Something new</b><u></u><span>artists you don’t play yet</span></button>
    <div class="shelf">${mine.map((p) => `<button class="disc pick c${colour(p.id)}" data-open="${esc(p.id)}"><b>${esc(p.name)}</b><u></u><span>${p.n} ${p.n === 1 ? 'song' : 'songs'}</span></button>`).join('')}</div>
    ${mine.length ? '' : '<p class="pad">No playlists of your own yet. Only ones you made, or make together with someone, can show up here.</p>'}`, 'silver home');
}
function trouble(e, again) {
  if (e.kind === undefined) console.error(e);
  show(`<div class="set"><h1>${esc(e.kind ? e.message : 'Something went wrong.')}</h1><button class="go" data-do="again">Try again</button><button class="link" data-do="settings">Settings</button></div>`, 'silver');
  $('[data-do=again]').onclick = (ev) => { ev.stopPropagation(); again(); };
}

/* ---- one record at a time ---- */
function open(id) {
  const p = (mine || []).find((x) => x.id === id);
  deck = { id, name: p ? p.name : 'Something new', c: id === 'new' ? 'new' : 'c' + colour(id), queue: [], ready: [], used: new Set(), seen: new Set(), rounds: 0 };
  history.pushState({ deck: id }, ''); drawDeck(); more(deck);
}
const target = () => deck.id === 'new' ? (st.to && names()[st.to] ? st.to : 'liked') : deck.id;
function drawDeck() {
  const o = deck.id === 'new' ? `<button class="opt" data-do="to">Saves to ${esc(target() === 'liked' ? 'Liked Songs' : names()[target()])}</button>` : `<button class="opt" data-do="only" aria-pressed="${!!st.only[deck.id]}">${st.only[deck.id] ? 'New artists only' : 'Any artist'}</button>`;
  show(`<header><button class="ic" data-do="home" aria-label="Back">${I.back}</button><div><h1>${esc(deck.name)}</h1>${o}</div></header>
    <div class="stage"><div class="disc" aria-live="polite"></div></div><div class="play"></div>
    <div class="two"><button data-do="skip">Skip</button><button class="yes" data-do="add">${deck.id === 'new' ? 'Save' : 'Add'}</button></div>`, 'deck ' + deck.c);
  drawSong();
}
function drawSong(from) {
  const d = $('.stage .disc'); if (!d || !deck) return; const s = deck.now;
  for (const b of document.querySelectorAll('.two button')) b.disabled = !s;
  if (!s) { d.getAnimations().forEach((a) => a.cancel()); d.style.transform = '';
    $('.play').innerHTML = '';
    d.className = 'disc' + (deck.end ? '' : ' spin');
    d.innerHTML = deck.end ? `<p class="end">${esc(deck.end)}</p><u></u><button class="again" data-do="more">Try again</button>` : `<p class="end">${deck.rounds ? 'Finding more' : 'Listening to what’s in here'}</p><u></u>`;
    return;
  }
  d.className = 'disc'; d.style.transform = ''; d.getAnimations().forEach((a) => a.cancel()); // let go of the roll that took the last one away
  d.innerHTML = `<p class="artist">${esc(s.artists.join(', '))}</p><h2 class="title"><span>${esc(s.name)}</span></h2><u></u><p class="why">${esc(L.because(s, deck.id))}</p>`;
  fitAll(); if (from) roll(d, from * innerWidth * 1.3, 0, 380);
  // A new frame each time, because changing the address of an old one adds a step to Back.
  const f = document.createElement('iframe'); f.title = `Listen to ${s.name}`; f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen'; f.src = `https://open.spotify.com/embed/track/${encodeURIComponent(s.id)}?utm_source=generator`;
  $('.play').replaceChildren(f);
}
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
// It rolls like a real one: the turn matches the distance.
const at = (d, x) => `translateX(${x}px) rotate(${x / (d.offsetWidth / 2)}rad)`;
const roll = (d, a, b, ms) => still() ? Promise.resolve() : d.animate([{ transform: at(d, a) }, { transform: at(d, b) }], { duration: ms, easing: b ? 'cubic-bezier(.5,0,.9,.6)' : 'cubic-bezier(.2,.8,.3,1)', fill: b ? 'forwards' : 'none' }).finished;

async function songsFor(d) {
  if (d.id !== 'new') { d.songs = (await N.playlistSongs(d.id)).map(L.toSong).filter(Boolean); d.has = new Set(d.songs.flatMap((s) => s.artists.map((a) => L.keyOf({ artist: a, title: s.title })))); d.known = new Set(d.songs.flatMap((s) => s.artists.map(L.plain))); return; }
  const [a, b, ar, br, lk] = await Promise.all([N.topSongs('short_term'), N.topSongs('medium_term'), N.topArtists('medium_term'), N.topArtists('long_term'), N.liked()]);
  const top = [...a, ...b].map(L.toSong).filter(Boolean), kept = lk.map(L.toSong).filter(Boolean);
  d.songs = [...new Map((top.length >= 10 ? top : [...top, ...kept]).map((s) => [L.keyOf(s), s])).values()];
  d.has = new Set([...top, ...kept].map(L.keyOf)); d.known = new Set([...[...top, ...kept].flatMap((s) => s.artists), ...[...ar, ...br].map((x) => x.name)].map(L.plain));
}
// One round: pick songs to start from, ask what goes with them, then sort by how well each fits the whole playlist.
async function round(d) {
  if (!d.songs) await songsFor(d);
  if (!d.songs.length) { d.end = d.id === 'new' ? 'Play some music on Spotify first, so there’s something to go on' : 'Put a song or two in here first'; d.dry = true; return; }
  let seeds = L.pickSeeds(d.songs, 20, d.used); if (!seeds.length) { d.used.clear(); d.again = (d.again || 0) + 1; seeds = L.pickSeeds(d.songs, 20); }
  seeds.forEach((s) => d.used.add(L.keyOf(s)));
  const found = []; await N.each(seeds, async (seed) => { found.push({ seed, list: await N.similar(seed) }); });
  if (found.reduce((n, f) => n + f.list.length, 0) < 25) await N.each(seeds.slice(0, 6), async (seed) => { // rare songs: go by the artist instead
    const near = (await N.similarArtists(seed.artist)).slice(0, 5); await N.each(near, async (a) => { found.push({ seed, list: (await N.artistSongs(a.name)).map((s) => ({ ...s, match: a.match * 0.6 })) }); }, 2); }, 2);
  const not = new Set([...d.has, ...d.seen, ...(st.skip[d.id] || [])]), known = d.id === 'new' || st.only[d.id] ? d.known : new Set(), taste = st.taste;
  const max = d.id === 'new' ? 1 : 2, cands = L.gather(found), rough = L.rank(cands, { not, known, taste, max }).slice(0, 45);
  const count = {}; for (const s of d.songs) count[s.artist] = (count[s.artist] || 0) + 1;
  await N.learnTags([...Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, 25), ...rough.map((c) => c.artist)]).catch((e) => { if (e.kind !== 'fm') throw e; });
  d.queue = L.rank(rough, { tags: N.tags, p: L.profile(d.songs, N.tags), taste, max }).slice(0, 30); d.rounds++;
}
// Keeps two songs ready behind the one showing.
async function more(d) {
  if (d.busy) return; d.busy = true; d.end = ''; let empty = 0; const live = () => deck === d;
  try {
    while (live() && !d.dry && d.ready.length < (d.now ? 2 : 1)) {
      if (!d.queue.length) { if (empty++ > 2) { d.end = 'That’s all I can find for now'; break; } const mode = !!st.only[d.id]; await round(d); if (mode !== !!st.only[d.id]) { d.queue = []; empty = 0; } continue; }
      const c = d.queue.shift(); if (d.seen.has(c.key)) continue; d.seen.add(c.key);
      const hit = L.pickMatch(await N.find(c), c); if (!hit) continue;
      const artists = hit.artists.map((a) => a.name);
      if (artists.some((a) => d.has.has(L.keyOf({ artist: a, title: hit.name })))) continue;
      empty = 0;
      d.ready.push({ ...c, id: hit.id, uri: hit.uri, name: hit.name, artists });
      if (!d.now) { d.now = d.ready.shift(); if (live()) drawSong(1); }
    }
  } catch (e) { if (!e.kind) console.error(e); if (live() && e.kind === 'in') { d.busy = false; return setup(e.message); } d.end = e.kind ? e.message : 'Something went wrong'; }
  d.busy = false; if (live() && !d.now) { d.end ||= 'That’s all I can find for now'; drawSong(); }
}
const next = (dir) => { deck.now = deck.ready.shift(); drawSong(deck.now ? -dir : 0); more(deck); };
const lean = (s, n) => { const a = L.plain(s.artist); st.taste[a] = (st.taste[a] || 0) + n; };
let moving = false;
async function choose(yes, x = 0) {
  const d = deck, s = d?.now; if (!s || moving) return; moving = true;
  const dir = yes ? 1 : -1, to = target();
  try { await roll($('.stage .disc'), x, dir * innerWidth * 1.3, 260); } catch {} moving = false;
  if (yes) {
    lean(s, 1); save();
    const put = N.add(to, s.uri); d.has.add(s.key);
    put.then(() => { const p = (mine || []).find((q) => q.id === to); if (p) p.n++; say(to === 'liked' ? 'Saved to Liked Songs' : `Added to ${names()[to] || 'your playlist'}`, ['Undo', () => N.remove(to, s.uri).then(() => { if (p) p.n--; d.has.delete(s.key); lean(s, -1); save(); say('Taken out again'); }, (e) => say(e.message))]); },
      (e) => { d.has.delete(s.key); d.seen.delete(s.key); lean(s, -1); save(); say(e.message); if (deck === d) d.ready.push(s); if (deck === d && !d.now) next(1); });
  } else { lean(s, -1); (st.skip[d.id] ||= []).push(s.key); st.skip[d.id] = st.skip[d.id].slice(-1500); save(); }
  if (deck === d) next(dir);
}

/* ---- settings and the "saves to" list ---- */
function sheet(html) { const s = $('#sheet'); s.innerHTML = html; s.showModal(); s.scrollTop = 0; }
const settings = () => sheet(`<h2>Settings</h2>
  ${st.tok ? '<button data-do="out">Disconnect Spotify<small>Your playlists stay as they are</small></button>' : ''}
  <button data-do="forget">Bring back skipped songs<small>${Object.values(st.skip).reduce((n, a) => n + a.length, 0)} skipped so far</small></button>
  <button data-do="cid0">Change the Spotify Client ID</button><button data-do="key0">Change the Last.fm key</button>
  <p>Matches come from <a href="https://www.last.fm" target="_blank" rel="noopener">Last.fm</a>, songs from Spotify. Version ${VERSION}</p><button data-do="close">Close</button>`);
const acts = {
  copy: (b) => navigator.clipboard.writeText(N.home()).then(() => { $('i', b).textContent = 'Copied'; }, () => say('Press and hold the address to copy it')),
  in: () => N.signIn(), settings, close: () => $('#sheet').close(), home: () => history.back(), skip: () => choose(false), add: () => choose(true), more: () => { deck.dry = false; if (deck.songs && !deck.songs.length) deck.songs = null; deck.end = ''; drawSong(); more(deck); },
  only: () => { st.only[deck.id] = !st.only[deck.id]; save(); for (const s of [...deck.ready, ...(deck.now ? [deck.now] : [])]) deck.seen.delete(s.key); Object.assign(deck, { queue: [], ready: [], now: null, end: '' }); const d = deck = { ...deck, busy: false, seen: new Set(deck.seen), used: new Set() }; drawDeck(); more(d); },
  to: () => sheet(`<h2>Save new finds to</h2><button data-to="liked">Liked Songs</button>${mine.map((p) => `<button data-to="${esc(p.id)}">${esc(p.name)}</button>`).join('')}`),
  forget: () => { st.skip = {}; st.taste = {}; save(); $('#sheet').close(); say('Skipped songs can come up again'); },
  out: () => { st.tok = null; save(); mine = null; $('#sheet').close(); setup(); },
  cid0: () => { st.cid = ''; st.tok = null; save(); mine = null; $('#sheet').close(); setup(); }, key0: () => { st.key = ''; save(); $('#sheet').close(); setup(); },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.open) open(b.dataset.open);
  else if (b.dataset.to) { st.to = b.dataset.to; save(); $('#sheet').close(); $('.opt').textContent = `Saves to ${target() === 'liked' ? 'Liked Songs' : names()[target()]}`; }
  else if (b.dataset.do) acts[b.dataset.do]?.(b);
});
document.addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target, v = f.v.value.trim(), err = $('.err', f);
  if (!/^[0-9a-f]{32}$/i.test(v)) { err.textContent = 'That should be 32 letters and numbers. Copy it again.'; return; }
  if (f.dataset.do === 'cid') { st.cid = v; save(); return setup(); }
  err.textContent = 'Checking'; try { await N.checkKey(v); save(); start(); } catch (x) { err.textContent = x.message; }
});

/* ---- swiping. The far left edge is iOS's own Back ---- */
let drag = null;
app.addEventListener('pointerdown', (e) => { if (e.target.closest('.stage') && !e.target.closest('button') && deck?.now && !moving && e.clientX > 24) drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, d: $('.stage .disc'), dx: 0 }; });
app.addEventListener('pointermove', (e) => { if (drag?.id !== e.pointerId) return; drag.dx = e.clientX - drag.x; drag.d.style.transform = at(drag.d, drag.dx); const a = drag.dx > 60 ? 'yes' : drag.dx < -60 ? 'no' : ''; app.dataset.lean = a; });
const drop = (e) => { if (drag?.id !== e.pointerId) return; const { dx, t, d } = drag; drag = null; app.dataset.lean = ''; if (e.type === 'pointerup' && (Math.abs(dx) > 100 || (Math.abs(dx) > 35 && Math.abs(dx) / (e.timeStamp - t) > 0.45))) return choose(dx > 0, dx); d.style.transform = ''; if (dx) roll(d, dx, 0, 260); };
app.addEventListener('pointerup', drop); app.addEventListener('pointercancel', drop);
addEventListener('keydown', (e) => { if (deck && !$('#sheet').open) { if (e.key === 'ArrowLeft') choose(false); if (e.key === 'ArrowRight') choose(true); } });
addEventListener('popstate', () => { $('#sheet').close(); if (deck) start(); });
addEventListener('resize', fitAll); $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') e.target.close(); });

if ('serviceWorker' in navigator) { const had = navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { if (deck) leaving = true; else if (!$('.set')) location.reload(); } }); }
(async () => { await document.fonts.load('700 30px Anybody').catch(() => {}); try { await N.comeBack(); } catch (e) { return setup(e.message); } start(); })();
