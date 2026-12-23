import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { choose, chooseByLevel, chooseMix } from '../js/repertoire.js';
import { MIX, SONGS_PER_GAME } from '../js/config.js';

const all = Array.from({ length: 40 }, (_, i) => ({ id: i, artist: `a${i % 20}` }));
test('no repite canciones hasta agotar las que no han salido, ni artista en la partida', () => {
  const recent = [];
  for (let game = 0; game < 6; game++) {
    const songs = choose(all, 5, recent);
    assert.equal(songs.length, 5);
    assert.equal(new Set(songs.map(s => s.artist)).size, 5);
    for (const s of songs) { assert.ok(!recent.includes(s.id)); recent.push(s.id); }
  }
});
test('completa la partida aunque haya pocos artistas', () => {
  assert.equal(choose([{ id: 1, artist: 'x' }, { id: 2, artist: 'x' }], 2, []).length, 2);
});
test('Who Knows More Ball: una canción por nivel, de más a menos conocida, sin repetir', () => {
  for (const { name, songs } of JSON.parse(readFileSync(new URL('../ball.json', import.meta.url), 'utf8'))) {
    assert.equal(new Set(songs.map(s => s.id)).size, songs.length);
    const recent = [];
    for (let game = 0; game < Math.floor(songs.length / 5); game++) {
      const picked = chooseByLevel(songs, recent);
      assert.deepEqual(picked.map(s => s.level), [1, 2, 3, 4, 5], name);
      picked.reduce((a, b) => (assert.ok(a.streams >= b.streams), b));
      for (const s of picked) { assert.ok(!recent.includes(s.id), s.title); recent.push(s.id); }
    }
  }
});
test('partida mezclada: una canción de cada grupo más la sorpresa, sin repetir canción ni artista', () => {
  const songs = JSON.parse(readFileSync(new URL('../songs.json', import.meta.url), 'utf8'));
  assert.equal(MIX.length, SONGS_PER_GAME);
  const groups = MIX.filter(Boolean);
  for (const song of songs) assert.ok(song.group, song.title);
  const recent = [];
  for (let game = 0; game < 200; game++) {
    const picked = chooseMix(songs, MIX, recent);
    assert.equal(new Set(picked.map(s => s.id)).size, SONGS_PER_GAME);
    assert.equal(new Set(picked.map(s => s.artist)).size, SONGS_PER_GAME);
    for (const group of groups) assert.ok(picked.some(s => s.group === group), group);
    // Las primeras partidas no repiten: el grupo más chico alcanza para varias.
    if (game < 15) for (const s of picked) assert.ok(!recent.includes(s.id), s.title);
    recent.push(...picked.map(s => s.id));
    recent.splice(0, recent.length - Math.floor(songs.length * 0.75));
  }
});
test('lista general: sin canciones repetidas y con dos por artista como máximo', () => {
  const songs = JSON.parse(readFileSync(new URL('../songs.json', import.meta.url), 'utf8'));
  assert.equal(new Set(songs.map(s => s.id)).size, songs.length);
  const count = new Map();
  for (const s of songs) count.set(s.artist, (count.get(s.artist) ?? 0) + 1);
  assert.deepEqual([...count].filter(([, n]) => n > 2), []);
});
