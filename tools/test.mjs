// node tools/test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../logic.js';
const S = (title, artist) => ({ title, artist, artists: [artist] });
assert.equal(L.bare('Blue Door (feat. Ana) - Remastered 2011'), 'blue door');
assert.equal(L.bare('Live Forever'), 'live forever'); assert.equal(L.bare('夜空'), '夜空'); assert.equal(L.plain('Beyoncé'), 'beyonce');
assert.equal(L.bare('Song - Live at Home'), 'song');
const songs = [S('a', 'X'), S('b', 'X'), S('c', 'X'), S('d', 'Y'), S('e', 'Z')];
assert.equal(new Set(L.pickSeeds(songs, 3).map((s) => s.artist)).size, 3);
assert.equal(L.pickSeeds(songs, 9).length, 5); assert.equal(L.pickSeeds(songs, 9, new Set(songs.map(L.keyOf))).length, 0);
const g = L.gather([{ seed: songs[0], list: [{ title: 'One', artist: 'P', match: 0.6 }, { title: 'Two', artist: 'Q', match: 1 }] }, { seed: songs[3], list: [{ title: 'One', artist: 'P', match: 0.6 }] }]);
assert.equal(L.rank(g)[0].title, 'One', 'two songs agreeing beat one');
const tags = { x: [['folk', 100]], p: [['metal', 100]], q: [['folk', 90]] }, p = L.profile(songs, tags);
assert.equal(L.rank(g, { tags, p })[0].title, 'Two', 'the vibe decides');
assert.equal(L.rank(g, { not: new Set([g[0].key]) }).length, 1); assert.equal(L.rank(g, { known: new Set(['q']) }).length, 1);
const lots = ['A', 'A', 'A', 'A', 'B', 'C'].map((a, i) => ({ title: 't' + i, artist: a, key: a + i, score: 9 - i, from: [] })), r = L.rank(lots, { max: 2 });
assert.equal(r.filter((x) => x.artist === 'A').length, 2); assert.notEqual(r[0].artist, r[1].artist);
assert.ok(L.rank([lots[4], lots[5]], { taste: { b: -3 } })[0].artist === 'C', 'skipping an artist lowers it');
const R = (name, a) => ({ name, uri: 'u:' + name, artists: [{ name: a }] });
assert.equal(L.pickMatch([R('One', 'Karaoke Stars'), R('One - Remastered 2009', 'P'), R('One', 'P')], S('One', 'P')).name, 'One');
assert.equal(L.pickMatch([R('One', 'Karaoke Stars')], S('One', 'P')), null); assert.equal(L.pickMatch([R('Other', 'P')], S('One', 'P')), null);
assert.match(L.because(g.find((x) => x.title === 'One'), 'k'), /Goes with a and d/);
assert.equal(L.toSong({ type: 'episode', name: 'x', artists: [{ name: 'y' }] }), null); assert.equal(L.toSong(null), null);
// every colour pair reads at 4.5 to 1
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
let n = 0; for (const [, g2, t, l, i] of css.matchAll(/--g:(#\w{6});--t:(#\w{6});--l:(#\w{6});--i:(#\w{6})/g)) { n++; assert.ok(ratio(g2, t) >= 4.5, g2 + t); assert.ok(ratio(l, i) >= 4.5, l + i + ratio(l, i)); }
assert.equal(n, 9);
const v = (f, re) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').match(re)[1]; assert.equal(v('sw.js', /bside-v(\d+)/), v('app.js', /VERSION = (\d+)/), 'same version in both files');
console.log('ok');
