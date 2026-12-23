import test from 'node:test';
import assert from 'node:assert/strict';
import { isCorrect, normalize } from '../js/match.js';
import { pointsFor } from '../js/score.js';

const song = { title: 'La Flaca', artist: 'Jarabe de Palo' };

test('acepta mayúsculas, acentos, artículos y errores de dedo', () => {
  assert.ok(isCorrect(song, 'flaca', 'JARABE DE PALO'));
  assert.ok(isCorrect(song, 'la flaca', 'jarave de palo'));
  assert.ok(isCorrect({ title: 'Déjà Vu', artist: 'Beyoncé' }, 'deja vu', 'beyonce'));
  assert.equal(normalize('Bohemian Rhapsody (Remastered 2011) - Live'), 'bohemian rhapsody');
});
test('rechaza si falla la canción o el artista', () => {
  assert.ok(!isCorrect(song, 'la flaca', 'Maná'));
  assert.ok(!isCorrect(song, 'bonito', 'Jarabe de Palo'));
  assert.ok(!isCorrect(song, '', ''));
  assert.ok(!isCorrect({ title: 'Clocks', artist: 'ABBA' }, 'clocks', 'abby'));
});
test('usa alias', () => {
  assert.ok(isCorrect({ title: 'Hips', artist: 'Guns N Roses', artistAliases: ['GNR'] }, 'hips', 'gnr'));
});
test('puntos: rapidez, racha con tope y multiplicador', () => {
  assert.equal(pointsFor({ remaining: 30, duration: 30, streak: 0, multiplier: 1 }), 200);
  assert.equal(pointsFor({ remaining: 0, duration: 30, streak: 2, multiplier: 1 }), 150);
  assert.equal(pointsFor({ remaining: 15, duration: 15, streak: 99, multiplier: 1.5 }), 450);
});
