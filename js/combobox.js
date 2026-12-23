// Campo de texto con lista desplegable. Lo usan el buscador de canciones y el de artistas.
// find(texto) devuelve las opciones: { title, cover, artist, year } o { title, cover, note }.
import { highlight } from './search.js';

export function combobox(root, { find, onPick, onEdit = () => {} }) {
  const box = root.querySelector('input'), list = root.querySelector('.options');
  const empty = root.querySelector('.no-options'), clearButton = root.querySelector('.clear');
  let shown = [], active = 0;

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

  function render(options = find(box.value)) {
    shown = options;
    list.replaceChildren(...shown.map((item, i) => {
      const li = document.createElement('li'), img = document.createElement('img'), text = document.createElement('div');
      li.id = `${list.id}-${i}`;
      li.setAttribute('role', 'option');
      Object.assign(img, { alt: '', width: 40, height: 40, src: item.cover });
      const by = item.artist ? marked('span', item.artist) : document.createElement('span');
      if (item.note) by.append(item.note);
      if (item.year) by.append(` · ${item.year}`);
      text.append(marked('strong', item.title), by);
      li.append(img, text);
      li.addEventListener('click', () => pick(item));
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

  function pick(item) { if (!box.disabled) onPick(item); }
  function close() {
    render([]);
    empty.hidden = true;
  }

  box.addEventListener('input', () => { onEdit(); render(); });
  box.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && shown.length) {
      event.preventDefault();
      highlightOption((active + step + shown.length) % shown.length);
    } else if (event.key === 'Enter' && shown[active]) {
      event.preventDefault();
      pick(shown[active]);
    } else if (event.key === 'Escape') {
      box.value = '';
      onEdit();
      render();
    }
  });
  // Tocar la lista no debe quitarle el foco al buscador: en celular cerraría el teclado y movería todo.
  list.addEventListener('mousedown', event => event.preventDefault());
  clearButton.addEventListener('click', () => {
    box.value = '';
    onEdit();
    render();
    box.focus();
  });
  return { box, render, close, pickActive() { if (shown[active]) pick(shown[active]); } };
}
