// Elige las canciones de una partida: primero las que hace más tiempo que no salen,
// y sin repetir artista dentro de la misma partida.
const KEY = 'guesswave.recent';

export function choose(all, count, recent, random = Math.random) {
  const age = song => recent.indexOf(song.id); // -1: no ha salido; 0: la más vieja de la lista
  const order = all.map(song => ({ song, age: age(song), luck: random() }))
    .sort((a, b) => a.age - b.age || a.luck - b.luck).map(o => o.song);
  const picked = [], artists = new Set();
  for (const song of order) {
    if (picked.length === count) break;
    if (artists.has(song.artist)) continue;
    artists.add(song.artist);
    picked.push(song);
  }
  // Si no alcanzan los artistas, completa con lo que haya.
  for (const song of order) if (picked.length < count && !picked.includes(song)) picked.push(song);
  return picked;
}

// Una canción por cada grupo de mix (null = cualquiera), sin repetir artista y en orden sorteado.
export function chooseMix(all, mix, recent, random = Math.random) {
  const picked = [];
  for (const group of mix) {
    const left = all.filter(s => (!group || s.group === group) && !picked.some(p => p.id === s.id));
    const fresh = left.filter(s => !picked.some(p => p.artist === s.artist));
    picked.push(...choose(fresh.length ? fresh : left, 1, recent, random));
  }
  return picked.map(song => ({ song, luck: random() })).sort((a, b) => a.luck - b.luck).map(o => o.song);
}

// Una canción de cada nivel, de la más conocida a la menos conocida.
export function chooseByLevel(all, recent, random) {
  const levels = [...new Set(all.map(s => s.level))].sort((a, b) => a - b);
  return levels.flatMap(level => choose(all.filter(s => s.level === level), 1, recent, random));
}

// artist: id del artista en "¿Who Knows More Ball?", que lleva su propia cuenta.
const keyFor = artist => (artist ? `${KEY}.${artist}` : KEY);

export function recentIds(artist) {
  try {
    const ids = JSON.parse(localStorage.getItem(keyFor(artist)));
    return Array.isArray(ids) ? ids : [];
  } catch { return []; }
}

// Guarda como máximo tres cuartas partes del repertorio, para que las primeras puedan volver.
export function remember(ids, total, artist) {
  const list = [...recentIds(artist).filter(id => !ids.includes(id)), ...ids].slice(-Math.floor(total * 0.75));
  try { localStorage.setItem(keyFor(artist), JSON.stringify(list)); } catch { /* sin almacenamiento */ }
}
