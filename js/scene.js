import { readSpectrum } from './audio.js';
import { draw } from './art.js';
import { BACKDROP } from './config.js';

const canvas = document.getElementById('sea');
const c = canvas.getContext('2d', { alpha: false });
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

// Píxeles del lienzo por cada px de la página. Baja solo si el teléfono no alcanza a dibujar a tiempo.
const SHARPNESS = [2, 1.5, 1.25];
let sharpness = 0, ratio = 1;

function fit() {
  ratio = Math.min(SHARPNESS[sharpness], devicePixelRatio || 1);
  const turned = width !== canvas.clientWidth;
  width = canvas.clientWidth;
  goal = player.clientHeight;
  if (turned || calm.matches) height = goal;
  full = canvas.clientHeight;
  const w = Math.round(width * ratio), h = Math.round(full * ratio);
  if (canvas.width === w && canvas.height === h) return; // cambiar el tamaño borra el lienzo y cuesta
  canvas.width = w;
  canvas.height = h;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  paint();
}
const resize = new ResizeObserver(fit);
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
const TALLEST_PX = 260; // tope en px
const TALLEST_WIDE = 0.36; // tope respecto al ancho: en celular las olas quedan más bajas; en escritorio no influye
let step = 13; // px entre puntos: más juntos en pantallas chicas, para que quepan varias olas
let bars = new Float32Array(0), target = new Float32Array(0), painted = 0, tilt = 0, rise = 0;
let iceX = null, seen = 1; // iceberg y barco también vuelven poco a poco al cambiar de canción

function moveBars(now) {
  step = Math.min(13, Math.max(6.5, width / 60));
  const count = Math.ceil(width / step);
  if (bars.length !== count) { bars = new Float32Array(count); target = new Float32Array(count); }
  const passed = Math.min(0.1, now - painted);
  painted = now;
  if (scene.ending) target.fill(0); // al terminar se calma, para que la ola no tape el final
  else readSpectrum(target);
  for (let i = 0; i < count; i++) {
    bars[i] += (target[i] - bars[i]) * (1 - Math.exp(-passed * (target[i] > bars[i] ? 30 : 9))); // sube rápido, baja suave
  }
  return passed;
}

// Lo que no cambia entre cuadros se dibuja una vez en una hoja aparte y luego solo se copia.
// Mientras el mar se desliza se estira la hoja anterior; se rehace al llegar a su lugar.
const sheets = {};
function sheet(name, w, h, ready, paintSheet) {
  const id = [w, h, ratio].map(n => n.toFixed(2)).join();
  let old = sheets[name];
  if (old && old.ready === ready && (old.id === id || height !== goal)) return old.canvas;
  old ??= sheets[name] = { canvas: document.createElement('canvas') };
  Object.assign(old, { id, ready });
  old.canvas.width = Math.ceil(w * ratio);
  old.canvas.height = Math.ceil(h * ratio);
  const s = old.canvas.getContext('2d');
  s.scale(old.canvas.width / w, old.canvas.height / h);
  paintSheet(s);
  return old.canvas;
}

function circle(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

// Cubre una franja con la imagen y la repite en espejo para que no se vea la unión.
// base pinta lo que va detrás de la imagen.
function tile(name, y, h, offset, base) {
  const img = backdrop[name], ready = img.naturalWidth > 0;
  const shape = ready ? img.naturalWidth / img.naturalHeight : 4;
  const w = Math.max(width, h * shape), tall = w / shape;
  const strip = sheet(name, w, h, ready, s => {
    base(s, w, h);
    if (ready) s.drawImage(img, 0, h - tall, w, tall);
  });
  for (let i = Math.floor(offset / w); i * w - offset < width; i++) {
    c.save();
    c.translate(i * w - offset, y);
    if (i % 2) { c.translate(w, 0); c.scale(-1, 1); }
    c.drawImage(strip, 0, 0, w + 1, h);
    c.restore();
  }
}

function sky(travel) {
  tile('sky', 0, height * SEA_LEVEL, travel * 0.12, (s, w, h) => {
    const glow = s.createLinearGradient(0, 0, 0, h);
    glow.addColorStop(0, '#a18ace');
    glow.addColorStop(1, '#ffb598');
    s.fillStyle = glow;
    s.fillRect(0, 0, w, h);
  });
  c.fillStyle = '#ffb598'; // detrás de la ola, donde el agua baja de su nivel
  c.fillRect(0, height * SEA_LEVEL, width, height * 0.03);
}

// El sol es un vinilo: gira con la canción y se detiene al terminar.
function record(time) {
  const r = Math.min(height * 0.42, width * 0.3), half = r * 1.5;
  const disc = sheet('record', half * 2, half * 2, true, s => {
    s.translate(half, half);
    const light = s.createRadialGradient(0, 0, r * 0.9, 0, 0, half);
    light.addColorStop(0, 'rgba(255, 240, 180, 0.55)');
    light.addColorStop(1, 'rgba(255, 240, 180, 0)');
    circle(s, 0, 0, half, light);
    circle(s, 0, 0, r, '#fff0b8');
    s.strokeStyle = '#ffd88f';
    s.lineWidth = Math.max(1, r * 0.012);
    for (let ring = 0.46; ring < 0.97; ring += 0.085) {
      s.beginPath();
      s.arc(0, 0, r * ring, 0, Math.PI * 2);
      s.stroke();
    }
    s.fillStyle = '#fffbe6'; // el brillo no gira, como en un disco real
    for (const from of [-2.5, 0.64]) {
      s.beginPath();
      s.arc(0, 0, r * 0.95, from, from + 0.32);
      s.arc(0, 0, r * 0.42, from + 0.32, from, true);
      s.fill();
    }
  });
  c.save();
  c.translate(width * 0.64, height * SEA_LEVEL - r * 0.45);
  c.drawImage(disc, -half, -half, half * 2, half * 2);
  c.rotate(calm.matches ? 0 : time * 3.49); // 33 rpm
  circle(c, 0, 0, r * 0.35, '#f27d7c');
  c.fillStyle = '#1b1446';
  c.fillRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.05);
  c.fillRect(-r * 0.13, -r * 0.11, r * 0.26, r * 0.03);
  circle(c, 0, 0, r * 0.035, '#1b1446');
  c.restore();
}

function splash(x, y, since, scale) {
  if (since < 0 || since > 1) return;
  for (let i = 0; i < 16; i++) {
    const side = (i / 15 - 0.5) * 2, power = 210 + (i * 73 % 5) * 45;
    circle(c, x + side * 130 * since * scale, y + (-power * since + 420 * since * since) * scale,
      (4 + i % 4 * 2) * scale * (1 - since), '#fff');
  }
}

// El reloj del audio avanza a saltos en algunos teléfonos: se sigue con el de la pantalla y se corrige poco a poco.
let shown = 0;
function songTime(passed) {
  const heard = scene.time();
  shown += passed;
  if (!heard || scene.ending || Math.abs(heard - shown) > 0.2) shown = heard;
  else shown = Math.min(scene.duration, shown + (heard - shown) * 0.1);
  return shown;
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
  const contact = boatX + 212 * scale; // centro del iceberg al momento de chocar
  const start = Math.max(width + 45 * scale, contact + 200 * scale); // al empezar solo asoma por la orilla
  const speed = (start - contact) / scene.duration; // px por segundo

  const passed = moveBars(real);
  const time = songTime(passed);
  const tallest = Math.min(height * TALLEST, TALLEST_PX, width * TALLEST_WIDE);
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
    for (let i = 1; i < surface.length - 1; i++) {
      path.quadraticCurveTo(i * step, surface[i], (i + 0.5) * step, (surface[i] + surface[i + 1]) / 2);
    }
    path.lineTo(width + step, surface.at(-1));
    return path;
  };

  // Dentro del agua se ve la textura, la parte hundida del iceberg y la oscuridad del fondo.
  const underwater = () => {
    const line = trace(new Path2D(`M0 ${surface[0]}`));
    const top = sea - height * 0.45;
    const fill = region => {
      c.save();
      c.clip(region);
      tile('water', top, full - top, time * speed * 0.6, (s, w, h) => {
        s.fillStyle = '#0286a9';
        s.fillRect(0, 0, w, h);
      });
      draw(c, 'iceberg', { ...iceberg, alpha: iceberg.alpha * 0.5 });
      c.restore();
    };
    // Recortar con la curva es lo más caro: solo se usa en la franja de las olas; abajo basta un rectángulo.
    const low = Math.ceil((Math.max(...surface) + 4) * ratio) / ratio;
    const crest = new Path2D(line);
    crest.lineTo(width + step, low);
    crest.lineTo(0, low);
    fill(crest);
    const below = new Path2D();
    below.rect(0, low, width, full - low);
    fill(below);
    const deep = c.createLinearGradient(0, sea, 0, height * 1.12);
    deep.addColorStop(0, 'rgba(8, 57, 86, 0)');
    deep.addColorStop(1, 'rgba(8, 57, 86, 0.74)');
    c.fillStyle = deep;
    c.fillRect(0, sea, width, full - sea);
    c.strokeStyle = '#fff7d7';
    c.lineWidth = 5;
    c.lineJoin = 'round';
    c.stroke(line);
  };

  sky(time * speed);
  record(time);

  const won = scene.ending === 'win';
  const spot = contact + (scene.duration - time) * speed;
  iceX = iceX === null || Math.abs(spot - iceX) < 8 ? spot : iceX + (spot - iceX) * glide;
  const iceberg = {
    x: iceX,
    y: sea + 25 * scale + (won ? since * since * 420 * scale : 0), scale, seconds: now,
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
      x: boatX + ((p - 0.45) * 170 - (width > 640 ? 45 : 20)) * scale, // la boca cae sobre el barco
      y: sea - rise + 150 * scale - Math.sin(p * Math.PI) * 205 * scale,
      angle: (p - 0.5) * 1.8, scale: scale * 1.35, seconds: since,
    });
  }
  if (scene.ending) splash(boatX, sea, since - (scene.ending === 'win' ? 0.55 : 0.1), scale);

  underwater(); // al final, para que tape lo que está sumergido
}

// Mide cuánto tarda cada cuadro. Si el teléfono va lento baja la nitidez; si eso no ayuda
// (por ejemplo, en modo de ahorro de batería) la regresa y ya no la toca.
const SLOW = 21, SAMPLE = 45; // ms por cuadro y cuadros por medición
let last = 0, spent = 0, frames = -90, before = 0; // el arranque no cuenta
function pace(now) {
  const took = now - last;
  last = now;
  if (took > 200) { spent = 0; frames = Math.min(0, frames); return; } // la página estaba en segundo plano
  spent += took;
  if (++frames <= 0) spent = 0;
  if (frames < SAMPLE) return;
  const average = spent / frames;
  spent = frames = 0;
  if (before && average > before * 0.9) {
    sharpness--;
    before = Infinity;
    fit();
  } else if (average > SLOW && before !== Infinity && sharpness < SHARPNESS.length - 1 && devicePixelRatio > SHARPNESS[sharpness + 1]) {
    before = average;
    sharpness++;
    fit();
  } else if (before !== Infinity) before = 0;
}

(function loop(now = 0) {
  paint();
  pace(now);
  requestAnimationFrame(loop);
})();
