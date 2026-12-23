import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, MAX_PLAYERS } from '../js/host.js';

function setup(...names) {
  const sent = [];
  let pending = null;
  const host = new Host(m => sent.push(m), { set: f => (pending = f), clear: () => { pending = null; } });
  names.forEach(n => host.add(n, n));
  return { host, sent, last: () => sent.at(-1), timeout: () => { const f = pending; pending = null; f(); } };
}

test('partida completa: espera a todos, suma y ordena por puntos', () => {
  const { host, last, timeout } = setup('ana', 'beto');
  host.start([10, 20]);
  assert.equal(last().type, 'round');
  host.ready('ana', 0);
  assert.equal(host.state, 'loading');
  host.ready('beto', 0);
  assert.deepEqual(last(), { type: 'go', index: 0 });
  host.result('ana', { index: 0, points: 0, ending: 'shark' });
  assert.equal(host.state, 'playing');
  host.result('beto', { index: 0, points: 180, ending: 'win' });
  assert.equal(host.state, 'resting');
  timeout();
  host.ready('ana', 1); host.ready('beto', 1);
  host.result('ana', { index: 1, points: 150, ending: 'win' });
  host.result('beto', { index: 1, points: 0, ending: 'iceberg' });
  timeout();
  assert.equal(last().type, 'end');
  assert.deepEqual(last().players.map(p => [p.name, p.score]), [['beto', 180], ['ana', 150]]);
  host.start([30]);
  assert.ok(last().players.every(p => p.score === 0), 'la revancha empieza de cero');
});
test('si alguien se va o no responde, los demás siguen', () => {
  const { host, timeout } = setup('ana', 'beto', 'caro');
  host.start([1, 2]);
  host.ready('ana', 0); host.ready('beto', 0);
  host.remove('caro');
  assert.equal(host.state, 'playing');
  host.result('ana', { index: 0, points: 100, ending: 'win' });
  timeout();
  assert.equal(host.state, 'resting');
  assert.equal(host.players.find(p => p.id === 'beto').ending, 'iceberg');
  timeout(); timeout();
  assert.equal(host.state, 'playing', 'arranca aunque alguien no termine de cargar');
});
test('ignora respuestas repetidas, tardías o con puntos imposibles', () => {
  const { host } = setup('ana', 'beto');
  host.start([1]);
  host.ready('ana', 0); host.ready('beto', 0);
  host.result('ana', { index: 0, points: 99999, ending: 'win' });
  host.result('ana', { index: 0, points: 300, ending: 'win' });
  host.result('beto', { index: 5, points: 300, ending: 'win' });
  host.result('beto');
  const score = id => host.players.find(p => p.id === id).score;
  assert.equal(score('ana'), 300);
  assert.equal(score('beto'), 0);
});
test('no deja entrar a media partida ni pasar del límite', () => {
  const { host } = setup(...Array.from({ length: MAX_PLAYERS }, (_, i) => `j${i}`));
  assert.equal(host.players.length, 5);
  assert.equal(host.add('x', 'x'), 'full');
  host.remove('j0');
  host.start([1]);
  assert.equal(host.add('x', 'x'), 'playing');
});
