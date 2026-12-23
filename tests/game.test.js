import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepare, search, highlight, fold } from '../js/search.js';
import { pointsFor } from '../js/score.js';
import { countSteps } from '../js/count.js';

const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const songs = read('../songs.json'), catalog = prepare(read('../catalog.json'));

test('busca por canción o artista, sin acentos y por inicio de palabra', () => {
  const small = prepare([{ id: 1, title: 'La Flaca', artist: 'Jarabe de Palo' }, { id: 2, title: 'Déjà Vu', artist: 'Beyoncé' }]);
  const ids = q => search(small, q).map(s => s.id);
  assert.deepEqual(ids('flac'), [1]);
  assert.deepEqual(ids('jarabe fla'), [1]);
  assert.deepEqual(ids('deja beyonce'), [2]);
  assert.deepEqual(ids('aca'), []);
  assert.deepEqual(ids('  '), []);
});
test('cada canción del juego aparece una sola vez y se encuentra al buscarla', () => {
  for (const song of songs) {
    assert.equal(catalog.filter(c => c.id === song.id).length, 1, song.title);
    assert.ok(search(catalog, `${song.title} ${song.artist}`).some(c => c.id === song.id), song.title);
  }
});
test('no hay otra versión de una canción del juego que cuente como error', () => {
  const plain = t => fold(t.replace(/[([].*?[)\]]/g, ' '));
  for (const song of songs) {
    const twins = catalog.filter(c => c.id !== song.id && plain(c.title) === plain(song.title) && c.key.artist.includes(fold(song.artist)));
    assert.deepEqual(twins.map(t => t.title), []);
  }
});
test('resalta sin alterar el texto', () => {
  const parts = highlight('Señorita (feat. Séptimo)', 'se');
  assert.equal(parts.map(p => p[0]).join(''), 'Señorita (feat. Séptimo)');
  assert.deepEqual(parts.filter(p => p[1]).map(p => p[0]), ['Se', 'Sé']);
  assert.deepEqual(highlight('¿Qué Fue?', 'que')[0], ['¿Qué', true]);
});
test('puntos: rapidez y racha con tope', () => {
  assert.equal(pointsFor({ remaining: 20, duration: 20, streak: 0 }), 200);
  assert.equal(pointsFor({ remaining: 0, duration: 20, streak: 2 }), 150);
  assert.equal(pointsFor({ remaining: 20, duration: 20, streak: 99 }), 300);
});
test('conteo: sube sin repetir números y termina en el total', () => {
  for (const total of [1, 7, 24, 137, 300, 1500]) {
    const steps = countSteps(total);
    assert.equal(steps.at(-1), total);
    assert.equal(new Set(steps).size, steps.length);
    assert.deepEqual(steps, [...steps].sort((a, b) => a - b));
  }
  assert.deepEqual(countSteps(0), []);
});
