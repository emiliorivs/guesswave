import { readSpectrum } from './audio.js';
import { draw } from './art.js';
import { BACKDROP } from './config.js';

const canvas = document.getElementById('sea');
const c = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const player = document.getElementById('player');
// height: alto de la escena. full: alto de toda la página, porque el agua sigue detrás del panel.
let width = 0, height = 0, full = 0;
let goal = 0; // alto al que se dirige height: el mar se desliza en vez de saltar

const backdrop = {};
for (const [name, src] of Object.entries(BACKDROP)) {
  backdrop[name] = new Image();
  backdrop[name].src = src;
}

const resize = new ResizeObserver(() => {
  const ratio = Math.min(2, devicePixelRatio || 1);
  const turned = width !== canvas.clientWidth;
  width = canvas.clientWidth;
  goal = player.clientHeight;
  if (turned || calm.matches) height = goal;
  full = canvas.clientHeight;
  canvas.width = width * ratio;
  canvas.height = full * ratio;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  paint(); // cambiar el tamaño borra el lienzo
});
resize.observe(canvas);
resize.observe(player);

// Lo que la escena necesita saber; main.js lo actualiza.
// ending: null | 'win' | 'iceberg' | 'shark'
export const scene = { duration: 20, time: () => 0, ending: null, endedAt: 0 };

export function endWith(ending) {
  scene.ending = ending;
  scene.endedAt = performance.now() / 1000;
}

const SEA_LEVEL = 0.74;
// Peso de los puntos vecinos: redondea los picos para que sean olas.
const ROUND = [0.06, 0.12, 0.2, 0.24, 0.2, 0.12, 0.06];
// La superficie del agua es un espectro: cada punto es un tono y sube según lo que suena en ese instante.
const TALLEST = 0.42; // alto máximo respecto a la escena
const TALLEST_PX = 260; // tope, para que en celular las olas no lleguen al marcador
let step = 13; // px entre puntos: más juntos en pantallas chicas, para que quepan varias olas
let bars = new Float32Array(0), target = new Float32Array(0), painted = 0, tilt = 0, rise = 0;
let iceX = null, seen = 1; // iceberg y barco también vuelven poco a poco al cambiar de canción

function moveBars(now) {
  step = Math.min(13, Math.max(6.5, width / 60));
  const count = Math.ceil(width / step);
  if (bars.length !== count) { bars = new Float32Array(count); target = new Float32Array(count); }
  const passed = Math.min(0.1, now - painted);
  painted = now;
  readSpectrum(target);
  for (let i = 0; i < count; i++) {
    bars[i] += (target[i] - bars[i]) * (1 - Math.exp(-passed * (target[i] > bars[i] ? 30 : 9))); // sube rápido, baja suave
  }
  return passed;
}

function circle(x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

// Cubre una franja con la imagen y la repite en espejo para que no se vea la unión.
function tile(img, y, h, offset) {
  if (!img.naturalWidth) return;
  const w = Math.max(width, h * img.naturalWidth / img.naturalHeight);
  const tall = w * img.naturalHeight / img.naturalWidth;
  c.save();
  c.beginPath();
  c.rect(0, y, width, h);
  c.clip();
  for (let i = Math.floor(offset / w); i * w - offset < width; i++) {
    c.save();
    c.translate(i * w - offset, y + h - tall);
    if (i % 2) { c.translate(w, 0); c.scale(-1, 1); }
    c.drawImage(img, 0, 0, w + 1, tall);
    c.restore();
  }
  c.restore();
}

function sky(travel) {
  const glow = c.createLinearGradient(0, 0, 0, height * SEA_LEVEL);
  glow.addColorStop(0, '#a18ace');
  glow.addColorStop(1, '#ffb598');
  c.fillStyle = glow;
  c.fillRect(0, 0, width, height);
  tile(backdrop.sky, 0, height * SEA_LEVEL, travel * 0.12);
}

// El sol es un vinilo: gira con la canción y se detiene al terminar.
function record(time) {
  const r = Math.min(height * 0.42, width * 0.3);
  c.save();
  c.translate(width * 0.64, height * SEA_LEVEL - r * 0.45);
  const light = c.createRadialGradient(0, 0, r * 0.9, 0, 0, r * 1.5);
  light.addColorStop(0, 'rgba(255, 240, 180, 0.55)');
  light.addColorStop(1, 'rgba(255, 240, 180, 0)');
  circle(0, 0, r * 1.5, light);
  circle(0, 0, r + 4, '#1b1446');
  circle(0, 0, r, '#fff0b8');
  c.strokeStyle = '#ffd88f';
  c.lineWidth = Math.max(1, r * 0.012);
  for (let ring = 0.46; ring < 0.97; ring += 0.085) {
    c.beginPath();
    c.arc(0, 0, r * ring, 0, Math.PI * 2);
    c.stroke();
  }
  c.fillStyle = '#fffbe6'; // el brillo no gira, como en un disco real
  for (const from of [-2.5, 0.64]) {
    c.beginPath();
    c.arc(0, 0, r * 0.95, from, from + 0.32);
    c.arc(0, 0, r * 0.42, from + 0.32, from, true);
    c.fill();
  }
  c.rotate(calm.matches ? 0 : time * 3.49); // 33 rpm
  circle(0, 0, r * 0.35, '#1b1446');
  circle(0, 0, r * 0.35 - 4, '#ff5a3c');
  c.fillStyle = '#1b1446';
  c.fillRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.05);
  c.fillRect(-r * 0.13, -r * 0.11, r * 0.26, r * 0.03);
  circle(0, 0, r * 0.035, '#1b1446');
  c.restore();
}

function splash(x, y, since, scale) {
  if (since < 0 || since > 1) return;
  for (let i = 0; i < 16; i++) {
    const side = (i / 15 - 0.5) * 2, power = 210 + (i * 73 % 5) * 45;
    circle(x + side * 130 * since * scale, y + (-power * since + 420 * since * since) * scale,
      (4 + i % 4 * 2) * scale * (1 - since), '#fff');
  }
}

function paint() {
  if (!width) return;
  const real = performance.now() / 1000;
  const now = calm.matches ? 0 : real;
  const since = scene.ending ? real - scene.endedAt : 0;
  const glide = calm.matches ? 1 : 1 - Math.exp(-Math.min(0.1, real - painted) * 6);
  height += Math.abs(goal - height) < 0.5 ? goal - height : (goal - height) * glide;
  // En celular las figuras crecen si la escena es alta, y se encogen con el teclado abierto.
  const scale = Math.min(1.25, Math.max(0.65, width / 900, Math.min(0.9, height / 560)));
  const sea = height * SEA_LEVEL;
  const boatX = Math.max(16, width * 0.04) + (width <= 640 ? 64 * scale : 90 + 72 * scale); // en pantallas anchas deja libre el reloj
  const contact = boatX + 150 * scale; // centro del iceberg al momento de chocar
  const speed = Math.max(3, (width - contact - 75 * scale) / scene.duration); // px por segundo
  const time = scene.time();

  const passed = moveBars(real);
  // Con el teclado abierto la escena es baja: olas más chicas, para que se lea el reloj.
  const tallest = Math.min(height * TALLEST, TALLEST_PX) * Math.min(1, Math.max(0.3, (height - 120) / 200));
  const surface = Array.from({ length: bars.length + 1 }, (_, i) => {
    const loud = ROUND.reduce((sum, weight, k) => sum + weight * (bars[i + k - 3] ?? 0), 0);
    const swell = Math.sin(i * step * 0.019 + now * 0.9) * height * 0.018; // vaivén, también sin música
    return sea - swell - loud * tallest;
  });
  const waterAt = x => {
    const p = Math.max(0, Math.min(surface.length - 1.001, x / step)), i = Math.floor(p);
    return surface[i] + (surface[i + 1] - surface[i]) * (p - i);
  };
  const trace = path => { // curva suave que pasa entre los puntos
    path.lineTo(0, surface[0]);
    for (let i = 1; i < surface.length - 1; i++) {
      path.quadraticCurveTo(i * step, surface[i], (i + 0.5) * step, (surface[i] + surface[i + 1]) / 2);
    }
    path.lineTo(width + step, surface.at(-1));
    return path;
  };

  // Dentro del agua se ve la textura, la parte hundida del iceberg y la oscuridad del fondo.
  const underwater = () => {
    const top = Math.min(...surface) - 4;
    const body = trace(new Path2D(`M0 ${full}`));
    body.lineTo(width + step, full);
    c.save();
    c.clip(body);
    c.fillStyle = '#0286a9';
    c.fillRect(0, top, width, full - top);
    tile(backdrop.water, sea - height * 0.42, full - sea + height * 0.42, time * speed * 0.6);
    draw(c, 'iceberg', { ...iceberg, alpha: iceberg.alpha * 0.5 });
    const deep = c.createLinearGradient(0, sea, 0, height * 1.12);
    deep.addColorStop(0, 'rgba(8, 57, 86, 0)');
    deep.addColorStop(1, 'rgba(8, 57, 86, 0.45)');
    c.fillStyle = deep;
    c.fillRect(0, top, width, full - top);
    c.restore();
    // Espuma blanca entre dos líneas de tinta, como en un cartel.
    const crest = trace(new Path2D(`M0 ${surface[0]}`));
    c.lineJoin = 'round';
    for (const [color, thick] of [['#1b1446', 13], ['#ffffff', 5]]) {
      c.strokeStyle = color;
      c.lineWidth = thick;
      c.stroke(crest);
    }
  };

  sky(time * speed);
  record(time);

  const won = scene.ending === 'win';
  const spot = contact + (scene.duration - time) * speed;
  iceX = iceX === null || Math.abs(spot - iceX) < 8 ? spot : iceX + (spot - iceX) * glide;
  const iceberg = {
    x: iceX,
    y: sea + 21 * scale + (won ? since * since * 420 * scale : 0), scale, seconds: now,
    alpha: won ? Math.max(0, 1 - since / 1.4) : 1,
  };
  draw(c, 'iceberg', iceberg);

  // El barco sube y se inclina con el agua que tiene debajo.
  const reach = 34 * scale, bow = waterAt(boatX + reach), stern = waterAt(boatX - reach);
  const level = Math.min((bow + stern) / 2, waterAt(boatX) + 6 * scale); // que una cresta no lo tape
  const ease = 1 - Math.exp(-passed * 22);
  rise += (sea - level - rise) * ease;
  tilt += (Math.atan2(bow - stern, reach * 2) * 0.6 - tilt) * ease;
  const boat = { x: boatX, y: sea - rise - 14 * scale, angle: tilt, scale, seconds: now };
  if (won) boat.y -= Math.abs(Math.sin(Math.min(since, 1.2) / 1.2 * Math.PI * 2)) * 60 * scale;
  if (scene.ending === 'iceberg') {
    boat.angle -= Math.min(1.1, since * 1.2);
    boat.y += since * since * 110 * scale;
    if (since > 1.6) boat.alpha = 0;
  }
  if (scene.ending === 'shark' && since > 0.65) boat.alpha = 0;
  seen = boat.alpha === 0 ? 0 : seen + (1 - seen) * glide;
  boat.alpha = seen;
  draw(c, 'boat', boat);

  if (scene.ending === 'shark' && since < 1.5) {
    const p = since / 1.5; // salta desde el agua, muerde a la mitad y vuelve a caer
    draw(c, 'shark', {
      x: boatX + (p - 0.45) * 170 * scale,
      y: sea + 150 * scale - Math.sin(p * Math.PI) * 205 * scale,
      angle: (p - 0.5) * 1.8, scale: scale * 1.15, seconds: since,
    });
  }
  if (scene.ending) splash(boatX, sea, since - (scene.ending === 'win' ? 0.55 : 0.1), scale);

  underwater(); // al final, para que tape lo que está sumergido
}

(function loop() {
  paint();
  requestAnimationFrame(loop);
})();
