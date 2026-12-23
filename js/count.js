import { COUNT } from './config.js';
import { pop } from './audio.js';

// Números por los que pasa el conteo: suben parejo y terminan justo en el total.
export function countSteps(total, max = COUNT.maxSteps) {
  const steps = Math.min(max, total);
  return Array.from({ length: steps }, (_, i) => Math.round(total * (i + 1) / steps));
}

let running = 0;
export function stopCount() { running++; }

// Sube de 0 a total. Cada número que aparece suena con un pop, cada vez más agudo.
export function countUp(el, total, write) {
  const id = ++running;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const steps = calm ? countSteps(total, 1) : countSteps(total);
  write(0);
  if (!steps.length) return;
  let began = null, shown = -1;
  const frame = now => {
    if (id !== running) return;
    began ??= now;
    const t = Math.min(1, (now - began) / COUNT.ms);
    // Arranca rápido y frena al final, para darle emoción al último número.
    const at = calm ? 0 : Math.floor((1 - (1 - t) ** 2) * (steps.length - 1) + 1e-9);
    if (at > shown) {
      shown = at;
      const last = at === steps.length - 1;
      write(steps[at]);
      pop(steps.length > 1 ? at / (steps.length - 1) : 1, last);
      if (!calm) el.animate([{ scale: last ? 1.4 : 1.12 }, { scale: 1 }], { duration: last ? 350 : 90, easing: 'ease-out' });
    }
    if (shown < steps.length - 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
