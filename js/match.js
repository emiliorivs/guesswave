export function normalize(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[([].*?[)\]]/g, ' ')
    .replace(/\s-\s.*$/, ' ')
    .replace(/\b(feat|ft)\b.*$/, ' ')
    .replace(/&/g, ' and ')
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(the|an|a|el|la|los|las) (?=.)/, '');
}

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    }
    row = next;
  }
  return row[b.length];
}

// Perdona errores de dedo: ninguno en palabras cortas, hasta dos en largas.
export function matches(guess, answers) {
  const g = normalize(guess).replaceAll(' ', '');
  if (!g) return false;
  return answers.some(answer => {
    const a = normalize(answer).replaceAll(' ', '');
    const allowed = a.length <= 4 ? 0 : a.length <= 8 ? 1 : 2;
    return a !== '' && distance(g, a) <= allowed;
  });
}

export const isCorrect = (song, title, artist) =>
  matches(title, [song.title, ...(song.titleAliases ?? [])]) &&
  matches(artist, [song.artist, ...(song.artistAliases ?? [])]);
