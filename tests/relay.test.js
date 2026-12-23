import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { reader, packet, publishPacket } from '../js/relay.js';

test('MQTT: arma y lee mensajes aunque lleguen partidos o pegados', () => {
  const long = 'ñ'.repeat(200);
  const all = [...publishPacket('a/b', 'hola'), ...packet(0xd0, []), ...publishPacket('sala', long)];
  for (const size of [1, 7, all.length]) {
    const got = [], read = reader(p => got.push(p));
    for (let i = 0; i < all.length; i += size) read(new Uint8Array(all.slice(i, i + size)));
    assert.deepEqual(got.map(p => [p.type, p.topic, p.payload]), [[3, 'a/b', 'hola'], [13, undefined, undefined], [3, 'sala', long]]);
  }
});

test('index.html revisa todos los archivos del juego antes de abrirlo', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const listed = JSON.parse(html.match(/const files = (\[.*?\]);/)[1].replaceAll("'", '"'));
  assert.deepEqual(listed, readdirSync(new URL('../js/', import.meta.url)).sort());
});
