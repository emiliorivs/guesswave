// Quita acentos, signos y mayúsculas.
export const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export const prepare = items => items.map(item => {
  const title = fold(item.title), artist = fold(item.artist);
  return { ...item, key: { title, artist, words: `${title} ${artist} ${fold(item.alias ?? '')}`.split(' ') } };
});

// Cada palabra escrita debe ser el inicio de alguna palabra del título o del artista.
export function search(catalog, query, limit = 20) {
  const q = fold(query);
  if (!q) return [];
  const tokens = q.split(' ');
  const rank = ({ key }) => key.title.startsWith(q) ? 0 : key.artist.startsWith(q) ? 1 : 2;
  // El empate es alfabético: nada debe delatar cuáles canciones usa el juego.
  return catalog.filter(({ key }) => tokens.every(t => key.words.some(w => w.startsWith(t))))
    .sort((a, b) => rank(a) - rank(b) || a.key.title.localeCompare(b.key.title))
    .slice(0, limit);
}

// Parte el texto en [trozo, resaltado] para marcar lo que coincide.
export function highlight(text, query) {
  const tokens = fold(query).split(' ').filter(Boolean);
  return text.split(/([\s\-/(]+)/).flatMap(word => {
    const found = Math.max(0, ...tokens.filter(t => fold(word).startsWith(t)).map(t => t.length));
    const size = found && found + word.match(/^[^\p{L}\p{N}]*/u)[0].length; // cuenta el ¿ o ¡ inicial
    return size ? [[word.slice(0, size), true], [word.slice(size), false]] : [[word, false]];
  }).filter(([part]) => part);
}
