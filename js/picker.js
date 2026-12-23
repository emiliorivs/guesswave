import { prepare, search, highlight } from './search.js';

const box = document.getElementById('search');
const list = document.getElementById('options');
const empty = document.getElementById('no-options');
const clearButton = document.getElementById('clear-search');
let catalog = [], shown = [], active = 0;

export const picker = { onPick: () => {} };

let loading;
export const loadCatalog = () => (loading ??= fetch('catalog.json', { cache: 'no-cache' })
  .then(res => { if (!res.ok) throw new Error('catalog.json'); return res.json(); })
  .then(items => { catalog = prepare(items); })
  .catch(error => { loading = null; throw error; }));

export function enable(on) {
  box.disabled = !on;
  if (on) box.value = '';
  render(on ? undefined : []);
}

function marked(tag, text) {
  const el = document.createElement(tag);
  el.append(...highlight(text, box.value).map(([part, hit]) => {
    if (!hit) return part;
    const mark = document.createElement('mark');
    mark.textContent = part;
    return mark;
  }));
  return el;
}

function render(options = search(catalog, box.value)) {
  shown = options;
  list.replaceChildren(...shown.map((song, i) => {
    const li = document.createElement('li'), img = document.createElement('img'), text = document.createElement('div');
    li.id = `option-${i}`;
    li.setAttribute('role', 'option');
    Object.assign(img, { alt: '', width: 40, height: 40 });
    img.src = song.cover;
    const by = marked('span', song.artist);
    if (song.year) by.append(` · ${song.year}`);
    text.append(marked('strong', song.title), by);
    li.append(img, text);
    li.addEventListener('click', () => pick(song));
    return li;
  }));
  list.scrollTop = 0;
  list.hidden = !shown.length;
  empty.hidden = box.disabled || !box.value.trim() || shown.length > 0;
  clearButton.hidden = box.disabled || !box.value;
  box.setAttribute('aria-expanded', String(shown.length > 0));
  highlightOption(0);
}

function highlightOption(index) {
  list.children[active]?.setAttribute('aria-selected', 'false');
  active = index;
  const li = list.children[active];
  if (!li) return box.removeAttribute('aria-activedescendant');
  li.setAttribute('aria-selected', 'true');
  li.scrollIntoView({ block: 'nearest' });
  box.setAttribute('aria-activedescendant', li.id);
}

function pick(song) {
  if (box.disabled) return;
  box.value = `${song.title} · ${song.artist}`;
  picker.onPick(song);
}

box.addEventListener('input', () => render());
box.addEventListener('focus', () => { document.body.dataset.typing = ''; });
box.addEventListener('keydown', event => {
  if (event.isComposing) return;
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (step && shown.length) {
    event.preventDefault();
    highlightOption((active + step + shown.length) % shown.length);
  } else if (event.key === 'Escape') {
    box.value = '';
    render();
  }
});
document.getElementById('guess').addEventListener('submit', event => {
  event.preventDefault();
  if (shown[active]) pick(shown[active]);
});
// Tocar la lista no debe quitarle el foco al buscador: en celular cerraría el teclado y movería todo.
list.addEventListener('mousedown', event => event.preventDefault());
clearButton.addEventListener('click', () => {
  box.value = '';
  render();
  box.focus();
});
