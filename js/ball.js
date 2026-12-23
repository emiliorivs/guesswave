// "¿Who Knows More Ball?": cinco canciones de un solo artista, de la más conocida a la menos conocida.
import { prepare, search } from './search.js';
import { combobox } from './combobox.js';

export const BALL = '¿Who Knows More Ball?';
export const LEVELS = ['Muy fácil', 'Fácil', 'Media', 'Difícil', 'Muy difícil'];

const root = document.getElementById('artistbar');
let artists = [], chosen = null;

let loading;
export const loadArtists = () => (loading ??= fetch('ball.json', { cache: 'no-cache' })
  .then(res => { if (!res.ok) throw new Error('ball.json'); return res.json(); })
  .then(items => {
    artists = prepare(items.map(a => ({ ...a, title: a.name, artist: '', note: `${a.songs.length} canciones` })));
  })
  .catch(error => { loading = null; throw error; }));

export async function findArtist(id) {
  await loadArtists();
  const artist = artists.find(a => a.id === id);
  if (!artist) throw new Error('ball.json'); // versiones distintas del juego
  return artist;
}

const { box, render, close } = combobox(root, {
  find: text => (text.trim() ? search(artists, text) : artists),
  onEdit() { chosen = null; box.setCustomValidity(''); },
  onPick(artist) {
    chosen = artist;
    box.value = artist.name;
    box.setCustomValidity('');
    close();
    root.querySelector('.clear').hidden = false;
  },
});
const open = () => { if (!chosen) render(); };
box.addEventListener('focus', open);
box.addEventListener('click', open);
box.addEventListener('blur', () => { root.querySelector('.options').hidden = true; });

// El artista elegido, o null después de pedir que elija uno.
export function chosenArtist() {
  // Si escribió el nombre completo sin tocar la lista, también cuenta.
  const typed = search(artists, box.value);
  if (!chosen && typed.length === 1 && typed[0].name.toLowerCase() === box.value.trim().toLowerCase()) chosen = typed[0];
  if (chosen) return chosen;
  box.setCustomValidity('Elige un artista de la lista.');
  box.reportValidity();
  return null;
}

const joined = names => (names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`);
export const verdict = (names, knows) => (knows ? `${joined(names)} know${names.length > 1 ? '' : 's'} more ball` : `${joined(names)} do${names.length > 1 ? '' : 'es'}n't know ball`);
