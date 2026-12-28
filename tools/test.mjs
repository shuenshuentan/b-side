// node tools/test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../logic.js';
import { about, isLove, named } from '../words.js';
const S = (title, artist) => ({ title, artist, artists: [artist] });
assert.equal(L.bare('Blue Door (feat. Ana) - Remastered 2011'), 'blue door');
assert.equal(L.bare('Live Forever'), 'live forever'); assert.equal(L.bare('夜空'), '夜空'); assert.equal(L.plain('Beyoncé'), 'beyonce');
assert.equal(L.bare('Song - Live at Home'), 'song');
const songs = [S('a', 'X'), S('b', 'X'), S('c', 'X'), S('d', 'Y'), S('e', 'Z')];
assert.equal(new Set(L.pickSeeds(songs, 3).map((s) => s.artist)).size, 3);
assert.equal(L.pickSeeds(songs, 9).length, 5); assert.equal(L.pickSeeds(songs, 9, new Set(songs.map(L.keyOf))).length, 0);
const g = [{ title: 'One', artist: 'P', key: 'p|one', score: 2, from: [] }, { title: 'Two', artist: 'Q', key: 'q|two', score: 1, from: [] }];
const near = new Map(); L.addNear(near, songs[0], [{ id: 1, name: 'Alone' }, { id: 2, name: 'Shared' }]); L.addNear(near, songs[1], [{ id: 2, name: 'Shared' }]); L.addNear(near, songs[3], [{ id: 3, name: 'Other' }, { id: 2, name: 'Shared' }]);
assert.equal(near.get(2).from.length, 2, 'one vote per artist'); assert.equal(L.nearest(near, 1)[0].name, 'Shared', 'what they have in common wins'); assert.equal(L.nearest(near, 9, { asked: new Set([2]), known: new Set(['other']) }).length, 1);
assert.equal(L.rank(g, { not: new Set([g[0].key]) }).length, 1); assert.equal(L.rank(g, { known: new Set(['q']) }).length, 1);
const lots = ['A', 'A', 'A', 'A', 'B', 'C'].map((a, i) => ({ title: 't' + i, artist: a, key: a + i, score: 9 - i, from: [] })), r = L.rank(lots, { max: 2 });
assert.equal(r.filter((x) => x.artist === 'A').length, 2); assert.notEqual(r[0].artist, r[1].artist);
assert.equal(L.rank(lots, { max: 2, shown: ['a', 'a'] }).filter((x) => x.artist === 'A').length, 0, 'the limit counts what was shown');
assert.ok(L.rank([lots[4], lots[5]], { taste: { b: -3 } })[0].artist === 'C', 'skipping an artist lowers it');
const by = (...a) => a.map((x) => ({ seed: S('s', x) })); assert.equal(L.because({ from: by('X', 'Y') }), 'Similar to X and Y'); assert.equal(L.because({ like: ['a', 'b'], from: [] }), 'Feels like a and b');
// mood: a quiet playlist refuses a loud song, and a playlist with two moods accepts both but not the middle
const F = (energy, valence, tempo = 100) => L.feel({ energy, valence, tempo, acousticness: 1 - energy, danceability: 0.5, loudness: -20 + 15 * energy, instrumentalness: 0, speechiness: 0.04 });
const P = (n, e, v) => Array.from({ length: n }, (_, i) => ({ s: S(`${e}-${i}`, 'X'), v: F(e + (i % 5) * 0.02, v + (i % 3) * 0.03) }));
const quiet = L.moodOf(P(20, 0.2, 0.3)); assert.ok(L.judge(F(0.25, 0.33), quiet).ok); assert.ok(!L.judge(F(0.85, 0.7), quiet).ok);
const two = L.moodOf([...P(15, 0.15, 0.2), ...P(15, 0.85, 0.8)]); assert.ok(L.judge(F(0.18, 0.22), two).ok && L.judge(F(0.88, 0.82), two).ok && !L.judge(F(0.5, 0.5), two).ok);
assert.ok(L.judge(F(0.2, 0.3), quiet, [{ s: 0, v: F(0.2, 0.3) }]).fit < L.judge(F(0.2, 0.3), quiet).fit, 'moves away from a skipped song');
assert.ok(L.gap(F(0.2, 0.3, 80), F(0.2, 0.3, 160)) < 0.01, 'double time is the same beat'); assert.equal(L.moodOf([]), null);
assert.ok(L.odd('Song - Live at Home') && L.odd('Song (Sped Up)') && !L.odd('Live Forever') && !L.odd('Alive'));
const pair = L.tally([{ seed: songs[0], list: [{ title: 'Top', artist: 'M', score: 100 }, { title: 'Both', artist: 'N', score: 80 }] }, { seed: songs[3], list: [{ title: 'Both', artist: 'N', score: 9 }, { title: 'Known', artist: 'K', score: 5 }] }], { known: new Set(['k']) });
assert.equal(pair[0].title, 'Both', 'two of yours agreeing beat one'); assert.equal(pair.length, 2);
assert.equal(L.tally([{ seed: songs[0], list: [{ title: 'Hit', artist: 'H', score: 100 }, { title: 'Near', artist: 'N', score: 40 }] }], { alike: new Set(['n']) })[0].title, 'Near', 'a similar artist beats a hit of the same year');
const R = (name, a) => ({ name, uri: 'u', artists: [{ name: a }] }); assert.equal(L.pickMatch([R('One', 'Karaoke Stars'), R('One - Live at Home', 'P'), R('One', 'P')], S('One', 'P')).name, 'One'); assert.equal(L.pickMatch([R('Other', 'P')], S('One', 'P')), null);
assert.equal(L.toSong({ type: 'episode', name: 'x', artists: [{ name: 'y' }] }), null); assert.equal(L.toSong(null), null);
// what a song is about (these words are made up for the test)
const say = (x) => about((x + '\n').repeat(6)), glad = say('I love you and I want to hold you, my darling, stay with me tonight'), sad = say('You left me crying, goodbye, I miss you, I used to love you'), road = say('Driving down the road with the radio on and the city lights going by');
assert.ok(isLove(glad) && !isLove(sad) && isLove(sad, true) && !isLove(road) && !isLove(road, true)); assert.ok(isLove(say('我愛你永遠陪你牽手看著你的眼睛溫柔地吻你')) && !isLove(say('分手以後我的眼淚和寂寞你離開再見愛'))); assert.ok(isLove(say('te quiero mi amor contigo siempre, un beso y mi corazón')));
assert.equal(about('oh yeah'), null); assert.ok(named('Love songs') && named('情歌') && named('❤️') && !named('Gym') && !named('Glover'));
const v = (f, re) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').match(re)[1]; assert.equal(v('sw.js', /bside-v(\d+)/), v('app.js', /VERSION = (\d+)/), 'same version in both files');
assert.ok(L.close({ from: [{ seed: songs[0], match: 1, n: 4 }] }) > L.close({ from: [{ seed: songs[0], match: 1, n: 1 }] }));
const mix = L.rank(['M', 'N', 'A', 'B', 'C', 'D', 'E', 'F'].map((a, i) => ({ title: 't', artist: a, key: a, score: 9 - i, from: [] })), { own: new Set(['m', 'n']) }).map((x) => x.artist); assert.deepEqual(mix.slice(0, 5), ['M', 'A', 'B', 'C', 'N'], 'one in four from artists already there');
assert.equal(L.guessFit([]), 0.4); assert.equal(L.guessFit([{ ok: false }, { ok: false }]), 0, 'its other songs are far off'); assert.ok(L.guessFit([{ ok: true, fit: 1 }]) > 0.4);
assert.ok(isLove({ love: 1.4, loss: 0.5 }) && !isLove({ love: 1.4, loss: 0.5 }, false, 2.3) && !isLove({ love: 1.1, loss: 0 }) && !isLove({ love: 3, loss: 3 }));
// skips and adds
const les = L.lessons([{ t: 's', a: 'Q', y: 0, v: F(0.2, 0.3), w: ['X'] }, { t: 'u', a: 'R', y: 1, v: null, w: ['Y', 'Z'] }], { q: -1 }); assert.equal(les.taste.q, -2); assert.equal(les.lead.x, -1); assert.equal(les.lead.y, 0.5); assert.equal(les.no.length, 1);
const two2 = new Map(); L.addNear(two2, S('a', 'X'), [{ id: 1, name: 'FromX' }]); L.addNear(two2, S('d', 'Y'), [{ id: 2, name: 'FromY' }]); assert.equal(L.nearest(two2, 1, { lead: les.lead })[0].name, 'FromY', 'an artist that led to skips leads less');
const nos = (n) => Array.from({ length: n }, () => ({ v: F(0.2, 0.3) })), fit = (n) => L.judge(F(0.2, 0.3), quiet, nos(n)).fit; assert.ok(fit(1) > fit(0) * 0.8 && fit(30) < fit(0) * 0.6, 'one skip says little, many say a lot'); assert.ok(L.judge(F(0.85, 0.8), two, nos(30)).fit > L.judge(F(0.85, 0.8), two).fit * 0.95, 'the other mood is left alone');
console.log('ok');
