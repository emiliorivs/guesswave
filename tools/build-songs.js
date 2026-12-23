// Busca en iTunes cada canción de tools/songs.txt y escribe songs.json.
// Formato por línea: Título | Artista | alias del título, separados por ; | alias del artista u otros artistas | id de Apple
// Las líneas que empiezan con # abren un grupo; los grupos que lleva cada partida están en MIX, en js/config.js.
// El id es opcional: si falta, se busca. Es el número después de ?i= en el link de la canción en Apple Music.
import { readFile, writeFile } from 'node:fs/promises';
import { fold } from '../js/search.js';
import { COUNTRY } from '../js/config.js';

// Sin paréntesis, versiones ni artículo inicial
const normalize = text => fold(text.replace(/[([].*?[)\]]/g, ' ').replace(/\s-\s.*$/, '')).replace(/^(the|el|la|los|las) (?=.)/, '');
const here = name => new URL(name, import.meta.url);
const lines = [], groups = new Map();
let group;
for (const line of (await readFile(here('songs.txt'), 'utf8')).split(/\r?\n/).filter(l => l.trim())) {
  if (line.startsWith('#')) { group = line.slice(1).trim(); continue; }
  lines.push(line);
  groups.set(line, group);
}
const split = text => (text ?? '').split(';').map(s => s.trim()).filter(Boolean);
const found = [];
const ids = lines.map(l => l.split('|')[4]?.trim()).filter(Boolean), byId = new Map();
for (let i = 0; i < ids.length; i += 100) {
  const res = await fetch(`https://itunes.apple.com/lookup?id=${ids.slice(i, i + 100).join()}&country=${COUNTRY}`);
  if (!res.ok) throw new Error(`${res.status} al pedir ids`);
  for (const r of (await res.json()).results) byId.set(String(r.trackId), r);
}
const add = (hit, line, title, artist, titles, artists) => found.push({ id: hit.trackId, title, artist, group: groups.get(line), titleAliases: split(titles), artistAliases: split(artists), previewUrl: hit.previewUrl, link: hit.trackViewUrl });
for (const line of lines) {
  const [title, artist, titles, artists, id] = line.split('|').map(s => s.trim());
  if (byId.get(id)?.previewUrl) { add(byId.get(id), line, title, artist, titles, artists); continue; }
  const query = new URLSearchParams({ term: `${title} ${artist}`, entity: 'song', limit: 25, country: COUNTRY });
  const res = await fetch(`https://itunes.apple.com/search?${query}`);
  if (!res.ok) throw new Error(`${res.status} en ${line}`);
  const ok = (await res.json()).results.filter(r => r.previewUrl
    && normalize(r.trackName) === normalize(title)
    && normalize(r.artistName).startsWith(normalize(artist))
    && !/live|en vivo|karaoke|remix|acoustic|ac[uú]stic|instrumental|a cappella|demo|mix\b/i.test(r.trackName + r.collectionName));
  const hit = ok[0];
  if (!hit) { console.log('NO ENCONTRADA:', line); }
  else {
    console.log('ok', hit.artistName, '-', hit.trackName);
    add(hit, line, title, artist, titles, artists);
  }
  await new Promise(r => setTimeout(r, 3200)); // iTunes permite unas 20 búsquedas por minuto
}
await writeFile(here('../songs.json'), JSON.stringify(found, null, 1) + '\n');
console.log(`${found.length} de ${lines.length}`);
