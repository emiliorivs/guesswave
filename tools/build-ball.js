// Escribe ball.json: las canciones de cada artista de "¿Who Knows More Ball?", en 5 niveles.
// El nivel sale de las reproducciones totales en Spotify (kworb.net): 1 = las más conocidas, 5 = las menos.
// Formato de tools/ball.txt: Artista | id en Apple | id en Spotify | títulos que no van, separados por ;
import { readFile, writeFile } from 'node:fs/promises';
import { fold } from '../js/search.js';
import { COUNTRY, SONGS_PER_GAME } from '../js/config.js';

const here = name => new URL(name, import.meta.url);
const get = async url => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url.slice(0, 90)}`);
  return res;
};
const lookup = async (id, more) => (await (await get(`https://itunes.apple.com/lookup?id=${id}&country=${COUNTRY}&limit=200${more}`)).json()).results;
const plain = title => fold(title.replace(/\s*[([](feat|with)\b.*?[)\]]/gi, ''));
const text = html => html.replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();

const artists = [];
for (const line of (await readFile(here('ball.txt'), 'utf8')).split(/\r?\n/).filter(l => l.trim())) {
  const [name, apple, spotify, skip = ''] = line.split('|').map(s => s.trim());
  const skipped = skip.split(';').map(plain);
  const albums = (await lookup(apple, '&entity=album')).filter(r => r.collectionType === 'Album').map(r => r.collectionId);
  const tracks = [...await lookup(apple, '&entity=song'), ...await lookup(albums.join(), '&entity=song')]
    .filter(r => r.kind === 'song' && r.previewUrl && r.artistId === Number(apple) && !/mixed|remix/i.test(r.trackName + r.collectionName));

  const page = Buffer.from(await (await get(`https://kworb.net/spotify/artist/${spotify}_songs.html`)).arrayBuffer()).toString('utf8');
  const songs = [];
  for (const [, cell, streams] of page.matchAll(/<tr><td class="text"><div>(.*?)<\/div><\/td>\s*<td>([\d,]+)<\/td>/g)) {
    const title = text(cell), key = plain(title);
    if (title.startsWith('*') || skipped.includes(key)) continue; // * = es invitado en la canción de otro
    const hit = tracks.find(r => plain(r.trackName) === key);
    if (!hit) { console.log('SIN AUDIO EN APPLE:', title); continue; }
    if (songs.some(s => s.id === hit.trackId)) continue;
    songs.push({
      id: hit.trackId, title: hit.trackName, artist: name, year: Number(hit.releaseDate.slice(0, 4)), streams: Number(streams.replaceAll(',', '')),
      previewUrl: hit.previewUrl, link: hit.trackViewUrl, cover: hit.artworkUrl100.replace('100x100', '80x80'),
    });
  }
  songs.sort((a, b) => b.streams - a.streams);
  songs.forEach((song, i) => { song.level = Math.floor(i * SONGS_PER_GAME / songs.length) + 1; });
  if (songs.length < SONGS_PER_GAME) throw new Error(`${name}: solo ${songs.length} canciones`);
  for (let n = 1; n <= SONGS_PER_GAME; n++) console.log(`${name} ${n}:`, songs.filter(s => s.level === n).map(s => s.title).join(', '));
  artists.push({ id: Number(apple), name, cover: songs[0].cover, songs });
}
await writeFile(here('../ball.json'), JSON.stringify(artists, null, 1) + '\n');
