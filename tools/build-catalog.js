// Escribe catalog.json: las opciones del buscador. Junta las canciones del juego con
// otras de los mismos artistas y de las listas de éxitos, para que no se note cuáles son.
import { readFile, writeFile } from 'node:fs/promises';
import { fold } from '../js/search.js';
import { COUNTRY } from '../js/config.js';

const GENRES = [14, 21, 12, 18, 17, 20, 15]; // pop, rock, latina, hip-hop, dance, alternativa, R&B
const here = name => new URL(name, import.meta.url);
const get = async url => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url.slice(0, 90)}`);
  return res.json();
};
const lookup = (ids, more = '') => get(`https://itunes.apple.com/lookup?id=${ids.join()}&country=${COUNTRY}${more}`);
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

const songs = JSON.parse(await readFile(here('../songs.json'), 'utf8'));
const own = (await lookup(songs.map(s => s.id))).results;
const charts = await Promise.all(GENRES.map(g =>
  get(`https://itunes.apple.com/${COUNTRY.toLowerCase()}/rss/topsongs/limit=100/genre=${g}/json`)));
const ownArtists = [...new Set(own.map(r => r.artistId))];
const chartArtists = [...new Set(charts.flatMap(c => c.feed.entry ?? [])
  .map(e => Number(e['im:artist'].attributes?.href.match(/\/(\d+)(\?|$)/)?.[1])).filter(Boolean))]
  .filter(id => !ownArtists.includes(id));

const results = [];
for (const ids of chunks(ownArtists, 20)) results.push(...(await lookup(ids, '&entity=song&limit=25')).results);
for (const ids of chunks(chartArtists, 50)) results.push(...(await lookup(ids, '&entity=song&limit=6')).results);

const entry = (r, base = {}) => ({
  id: r.trackId, title: r.trackName, artist: r.artistName, year: Number(r.releaseDate?.slice(0, 4)) || undefined,
  cover: r.artworkUrl100?.replace('100x100', '80x80'), ...base,
});
const catalog = songs.map(s => entry(own.find(r => r.trackId === s.id) ?? { artistName: s.artist }, {
  id: s.id, title: s.title,
  alias: [...s.titleAliases, ...s.artistAliases].join(' ') || undefined,
}));
const strip = title => fold(title.replace(/[([].*?[)\]]/g, ' ').replace(/\s-\s.*$/, '').replace(/\/66$/, ''));
// Otra versión de una canción del juego sería una respuesta "correcta" marcada como error.
const isOwn = r => songs.some(s => strip(r.trackName) === strip(s.title) && fold(r.artistName).includes(fold(s.artist)));
const seen = new Set();
for (const r of results) {
  if (r.wrapperType !== 'track' || r.kind !== 'song' || isOwn(r)) continue;
  if (/live|en vivo|karaoke|remix|acoustic|ac[uú]stic|instrumental|a cappella|demo|mix\b|sped up|slowed|commentary/i.test(r.trackName)) continue;
  const key = `${strip(r.trackName)}|${r.artistId}`;
  if (!strip(r.trackName) || seen.has(key)) continue;
  seen.add(key);
  catalog.push(entry(r));
}
catalog.sort((a, b) => a.title.localeCompare(b.title));
await writeFile(here('../catalog.json'), `[\n${catalog.map(c => JSON.stringify(c)).join(',\n')}\n]\n`);
console.log(`${catalog.length} canciones, ${chartArtists.length + ownArtists.length} artistas`);
