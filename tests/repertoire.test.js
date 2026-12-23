import test from 'node:test';
import assert from 'node:assert/strict';
import { choose } from '../js/repertoire.js';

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
