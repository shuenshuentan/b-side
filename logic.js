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

// `found` is [{ seed, list: [{ title, artist, match }] }]. A song that several of your artists point to beats one that a single song points to.
export function gather(found) {
  const all = new Map();
  for (const { seed, list } of found) for (const c of list) {
    const k = keyOf(c); if (k.startsWith('|') || k.endsWith('|')) continue;
    const e = all.get(k) || { title: c.title, artist: c.artist, key: k, score: 0, from: [] };
    if (e.from.some((f) => keyOf(f.seed) === keyOf(seed))) continue;
    e.score += 0.3 + c.match; e.from.push({ seed, match: c.match }); all.set(k, e);
  }
  for (const e of all.values()) e.from.sort((a, b) => b.match - a.match);
  return [...all.values()];
}

// Similar artists, each with which of yours led to them. `near` is a Map that grows with every round.
export function addNear(near, seed, list) {
  list.forEach((a, i) => { const e = near.get(a.id) || { ...a, from: [] }; if (!e.from.some((f) => plain(f.seed.artist) === plain(seed.artist))) e.from.push({ seed, match: 1 - i / 30 }); near.set(a.id, e); });
}
// The artists that the most of yours have in common come first. That is what keeps to the mood of a mixed playlist.
export const nearest = (near, n, { asked = new Set(), known = new Set(), taste = {} } = {}) => [...near.values()].filter((e) => !asked.has(e.id) && !known.has(plain(e.name)))
  .map((e) => ({ e, p: e.from.reduce((t, f) => t + 0.3 + f.match, 0) * 0.8 ** Math.max(-3, Math.min(6, -(taste[plain(e.name)] || 0))) })).sort((a, b) => b.p - a.p).slice(0, n).map((x) => x.e);

// Best first, with artists spread out. `not` holds songs already there or skipped, `known` holds artists to leave out.
export function rank(cands, { not = new Set(), known = new Set(), taste = {}, max = 3 } = {}) {
  const left = cands.filter((c) => !not.has(c.key) && !known.has(plain(c.artist))).map((c) => {
    const a = plain(c.artist);
    return { ...c, points: c.score * 0.8 ** Math.max(-3, Math.min(6, -(taste[a] || 0))) };
  }).sort((x, y) => y.points - x.points);
  const out = [], count = {};
  while (left.length) {
    const near = out.slice(-4).map((o) => plain(o.artist));
    let i = left.findIndex((c) => !near.includes(plain(c.artist))); if (i < 0) i = 0;
    const [c] = left.splice(i, 1), a = plain(c.artist);
    if ((count[a] = (count[a] || 0) + 1) <= max) out.push(c);
  }
  return out;
}

export function because(c, deck) {
  const names = [...new Map(c.from.map((f) => [plain(f.seed.artist), f.seed.artist])).values()], n = names.length;
  if (names.some((a) => plain(a) === plain(c.artist))) return `More from ${c.artist}`;
  return `Similar to ${n > 2 ? `${names[0]} and ${n - 1} more ${deck === 'new' ? 'you play' : 'in here'}` : names.join(' and ')}`;
}
// Spotify's search can return covers and karaoke, so the title and the artist both have to agree.
export function pickMatch(results, want) {
  const t = bare(want.title), a = plain(want.artist);
  const same = (r) => r.artists.some((x) => { const n = plain(x.name); return n === a || (n.length > 3 && ` ${a} `.includes(` ${n} `)) || (a.length > 3 && ` ${n} `.includes(` ${a} `)); });
  const ok = results.filter((r) => r && r.uri && same(r) && bare(r.name) === t);
  return ok.find((r) => plain(r.name) === plain(want.title)) || ok[0] || null;
}
export const toSong = (t) => t && t.name && t.artists?.[0]?.name && (t.type || 'track') === 'track' ? { title: t.name, artist: t.artists[0].name, uri: t.uri, artists: t.artists.map((a) => a.name) } : null;
