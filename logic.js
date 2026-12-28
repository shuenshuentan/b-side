// The matching, with no screens and no internet in it, so it can be tested on its own.
export const plain = (s) => (s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// "Song (feat. Someone) - Remastered 2011" and "Song" are the same song.
export const bare = (t) => {
  const cut = (t || '')
    .replace(/\s*[([][^)\]]*\b(feat|ft|with|remaster(ed)?|version|edit|mono|stereo|deluxe|live|bonus|explicit)\b[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+[^-]*\b(remaster(ed)?|version|edit|mono|stereo|live|bonus|single)\b.*$/i, '')
    .replace(/\s+(feat|ft)\.\s.*$/i, '');
  return plain(cut) || plain(t);
};
export const keyOf = (s) => `${plain(s.artist)}|${bare(s.title)}`;

export function shuffle(list, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Songs to start from: one per artist first, so one favourite artist can't take over.
export function pickSeeds(songs, n, used = new Set(), rand = Math.random) {
  const by = new Map();
  for (const s of shuffle(songs.filter((x) => !used.has(keyOf(x))), rand)) { const a = plain(s.artist); by.has(a) ? by.get(a).push(s) : by.set(a, [s]); }
  const out = [], rows = [...by.values()];
  for (let i = 0; out.length < n && rows.some((r) => r[i]); i++) for (const r of rows) if (r[i] && out.length < n) out.push(r[i]);
  return out;
}

// Similar artists, each with which of yours led to them. `near` is a Map that grows with every round.
export function addNear(near, seed, list) {
  list.forEach((a, i) => { const e = near.get(a.id) || { ...a, from: [] }; if (!e.from.some((f) => plain(f.seed.artist) === plain(seed.artist))) e.from.push({ seed, match: 1 - i / 30, n: seed.n || 1 }); near.set(a.id, e); });
}
// The artists that the most of yours have in common come first. That is what keeps to the mood of a mixed playlist.
// How close an artist is to the whole playlist. An artist with several songs in there counts for more.
// `lead` says which of the playlist's artists led to songs that got added (above 0) or skipped (below 0).
export const close = (e, lead = {}) => e.from.reduce((t, f) => t + (0.3 + f.match) * Math.sqrt(f.n || 1) * 0.85 ** Math.max(-3, Math.min(8, -(lead[plain(f.seed.artist)] || 0))), 0);
export const nearest = (near, n, { asked = new Set(), known = new Set(), taste = {}, lead = {} } = {}) => [...near.values()].filter((e) => !asked.has(e.id) && !known.has(plain(e.name)))
  .map((e) => ({ e, p: close(e, lead) * 0.9 ** Math.max(-3, Math.min(6, -(taste[plain(e.name)] || 0))) })).sort((a, b) => b.p - a.p).slice(0, n).map((x) => x.e);

// Best first, with artists spread out. `not` holds songs already there or skipped, `known` holds artists to leave out.
export function rank(cands, { not = new Set(), known = new Set(), taste = {}, max = 3, shown = [], own = new Set() } = {}) {
  const left = cands.filter((c) => !not.has(c.key) && !known.has(plain(c.artist))).map((c) => {
    const a = plain(c.artist);
    return { ...c, points: c.score * 0.9 ** Math.max(-3, Math.min(6, -(taste[a] || 0))) };
  }).sort((x, y) => y.points - x.points);
  const out = [], count = {}; for (const a of shown) count[a] = (count[a] || 0) + 1; // `shown`: artists that already came up, in order
  while (left.length) {
    const near = [...shown, ...out.map((o) => plain(o.artist))].slice(-4);
    // `own`: artists already in the playlist. At most one in four, so most of it is new.
    const lately = near.slice(-3).some((a) => own.has(a)), fresh = (c) => !near.includes(plain(c.artist));
    let i = left.findIndex((c) => fresh(c) && !(lately && own.has(plain(c.artist)))); if (i < 0) i = left.findIndex(fresh); if (i < 0) i = 0;
    const [c] = left.splice(i, 1), a = plain(c.artist);
    if ((count[a] = (count[a] || 0) + 1) <= max) out.push(c);
  }
  return out;
}

// Songs that people play in one sitting with yours. `found` is [{ seed, list: [{ title, artist, score }] }]; the more of yours point to a song, the better.
// With chart hits, what's played together is often just whatever else was a hit that year. So a song counts for much less unless its artist is also in
// `alike`: the artists Deezer calls similar, and the ones already there.
export function tally(found, { not = new Set(), known = new Set(), alike = null } = {}) {
  const all = new Map();
  for (const { seed, list } of found) for (const c of list) {
    const key = keyOf(c); if (not.has(key) || known.has(plain(c.artist)) || odd(c.title)) continue;
    const e = all.get(key) || { title: c.title, artist: c.artist, key, sum: 0, from: [] }; if (e.from.some((f) => f.seed === seed)) continue; e.sum += 0.3 + c.score / list[0].score; e.from.push({ seed, match: 1 }); all.set(key, e);
  }
  for (const e of all.values()) { e.sure = !alike || alike.has(plain(e.artist)); if (!e.sure) e.sum *= 0.3; }
  return [...all.values()].sort((a, b) => b.sum - a.sum);
}
// Search can answer with covers and karaoke, so the title and the artist both have to agree.
export const pickMatch = (results, want) => results.find((r) => r?.uri && bare(r.name) === bare(want.title) && !odd(r.name) && r.artists.some((x) => { const n = plain(x.name), a = plain(want.artist); return n === a || (n.length > 3 && a.startsWith(n + ' ')); })) || null;

/* ---- mood: how a song sounds, as numbers where 1 is a clear difference ---- */
export const feel = (f) => [f.energy / 0.2 * 1.3, f.valence / 0.24 * 1.1, f.acousticness / 0.32 * 0.8, f.danceability / 0.16 * 0.8, f.loudness / 4 * 0.5, f.instrumentalness / 0.35 * 0.5, Math.min(f.speechiness, 0.5) / 0.12 * 0.4, Math.log2(f.tempo || 110)];
export function gap(a, b) {
  let t = 0; for (let i = 0; i < 7; i++) t += (a[i] - b[i]) ** 2;
  const d = Math.abs(a[7] - b[7]), beat = Math.min(d, Math.abs(1 - d)); // twice as fast often is the same beat, counted differently
  return Math.sqrt(t + beat * beat);
}
const closest = (v, list, k) => list.map((x) => ({ x, d: gap(v, x.v) })).sort((a, b) => a.d - b.d).slice(0, k);
const mean = (l) => l.reduce((t, o) => t + o.d, 0) / l.length;
// A playlist can hold more than one mood, so a song is compared with the few it is closest to, never with an average.
// How alike the playlist's own songs are decides how strict to be.
export function moodOf(list) {
  if (list.length < 3) return list.length ? { list, k: 1, mid: 1, limit: 1.6 } : null;
  const k = Math.max(2, Math.min(8, Math.round(list.length * 0.15))), own = list.map((x) => mean(closest(x.v, list.filter((y) => y !== x), k))).sort((a, b) => a - b), at = (q) => own[Math.floor((own.length - 1) * q)];
  return { list, k, mid: Math.max(0.7, Math.min(1.5, at(0.5))), limit: Math.max(1, Math.min(2.2, at(0.8) * 1.05)) };
}
// What the skips and adds of one playlist teach. Each is { t: title, a: artist, y: 1 or 0, v: mood, w: the playlist's artists that led to it }.
export function lessons(log = [], taste = {}) {
  const lead = {}, t = { ...taste };
  for (const x of log) { const n = x.y ? 1 : -1, a = plain(x.a); t[a] = (t[a] || 0) + n; for (const w of x.w || []) lead[plain(w)] = (lead[plain(w)] || 0) + n / x.w.length; }
  return { lead, taste: t, no: log.filter((x) => !x.y && x.v).map((x) => ({ s: { title: x.t }, v: x.v })) };
}
// `no` holds skipped songs. One skip near many songs that belong says little; several skips in the same corner say a lot.
export function judge(v, mood, no = []) {
  const near = closest(v, mood.list, mood.k), d = mean(near), pull = (l) => l.reduce((t, x) => t + Math.exp(-((gap(v, x.v) / 0.8) ** 2)), 0), away = no.length ? pull(no) : 0, bad = away && away / (away + pull(mood.list) + 0.3);
  return { d, ok: d <= mood.limit, fit: Math.exp(-((d / mood.mid) ** 2) / 2) * (1 - 0.8 * bad), like: [...new Set(near.map((n) => n.x.s.title))].slice(0, 2) };
}
// Many small artists' songs have no numbers. Then the artist's other songs say something, and else it goes a little further back in the line.
export function guessFit(others) {
  if (!others.length) return 0.4;
  if (others.filter((j) => j.ok).length < others.length / 3) return 0;
  return 0.8 * others.reduce((t, j) => t + (j.ok ? j.fit : 0), 0) / others.length;
}
// Other versions of a song, which rarely are what anyone wants.
export const odd = (t) => /\b(karaoke|sped up|slowed|nightcore|remix|commentary|instrumental|8d|cover|tribute|live (at|from|in|on)|(- |\()live|demo|acapella|a cappella|interlude|skit)\b/i.test(t);

export function because(c, deck) {
  if (c.own) return `More from ${c.artist}, already in here`;
  if (c.like?.length) return `Feels like ${c.like.join(' and ')}`;
  const names = [...new Map(c.from.map((f) => [plain(f.seed.artist), f.seed.artist])).values()], n = names.length;
  return `Similar to ${n > 2 ? `${names[0]} and ${n - 1} more ${deck === 'new' ? 'you play' : 'in here'}` : names.join(' and ')}`;
}
export const toSong = (t) => t && t.name && t.artists?.[0]?.name && (t.type || 'track') === 'track' ? { title: t.name, artist: t.artists[0].name, uri: t.uri, artists: t.artists.map((a) => a.name), aid: t.artists[0].id, id: t.id, isrc: t.external_ids?.isrc } : null;
