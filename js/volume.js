import { setVolume } from './audio.js';

const KEY = 'guesswave.volume';
const slider = document.getElementById('volume');
const mute = document.getElementById('mute');
let before = 80; // a dónde vuelve al quitar el silencio

function apply(value) {
  slider.value = value;
  slider.style.setProperty('--level', `${value}%`);
  setVolume((value / 100) ** 2); // el oído percibe el volumen así, no en línea recta
  mute.classList.toggle('muted', value === 0);
  mute.setAttribute('aria-label', value === 0 ? 'Activar sonido' : 'Silenciar');
  if (value > 0) before = value;
  try { localStorage.setItem(KEY, value); } catch { /* sin almacenamiento */ }
}

let saved = null;
try { saved = localStorage.getItem(KEY); } catch { /* sin almacenamiento */ }
const start = Number(saved ?? 80);
apply(start >= 0 && start <= 100 ? start : 80);
slider.addEventListener('input', () => apply(Number(slider.value)));
mute.addEventListener('click', () => apply(Number(slider.value) ? 0 : before));
