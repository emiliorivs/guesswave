// Buscador de canciones: la respuesta de cada ronda.
import { prepare, search } from './search.js';
import { combobox } from './combobox.js';

const root = document.getElementById('searchbar');
let catalog = [], only = null;

export const picker = { onPick: () => {} };
const { box, render, pickActive } = combobox(root, {
  find: text => search(only ?? catalog, text),
  onPick(song) {
    box.value = `${song.title} · ${song.artist}`;
    picker.onPick(song);
  },
});

let loading;
export const loadCatalog = () => (loading ??= fetch('catalog.json', { cache: 'no-cache' })
  .then(res => { if (!res.ok) throw new Error('catalog.json'); return res.json(); })
  .then(items => { catalog = prepare(items); })
  .catch(error => { loading = null; throw error; }));

// Con un artista, el buscador solo ofrece sus canciones.
export function searchOnly(artist) {
  only = artist ? prepare(artist.songs) : null;
  box.placeholder = artist ? 'Busca la canción' : 'Canción o artista';
  root.querySelector('.no-options').textContent = artist
    ? `No hay canciones de ${artist.name} con ese nombre.` : 'No hay canciones con ese nombre. Prueba con el artista.';
}

export function enable(on) {
  box.disabled = !on;
  if (on) box.value = '';
  render(on ? undefined : []);
}

box.addEventListener('focus', () => { document.body.dataset.typing = ''; });
// Si cierra el teclado sin escribir nada, el buscador vuelve abajo.
box.addEventListener('blur', () => { if (!box.value && !box.disabled) delete document.body.dataset.typing; });
document.getElementById('guess').addEventListener('submit', event => {
  event.preventDefault();
  pickActive(); // algunos teclados de celular mandan el formulario sin avisar de la tecla Enter
});
