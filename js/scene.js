import { levelAt } from './audio.js';
import { draw } from './art.js';
import { BACKDROP } from './config.js';

const canvas = document.getElementById('sea');
const c = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const player = document.getElementById('player');
// height: alto de la escena. full: alto de toda la página, porque el agua sigue detrás del panel.
let width = 0, height = 0, full = 0;

const backdrop = {};
for (const [name, src] of Object.entries(BACKDROP)) {
  backdrop[name] = new Image();
  backdrop[name].src = src;
}

const resize = new ResizeObserver(() => {
  const ratio = Math.min(2, devicePixelRatio || 1);
  width = canvas.clientWidth;
  height = player.clientHeight;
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
export const scene = { bands: null, duration: 20, time: () => 0, ending: null, endedAt: 0 };

export function endWith(ending) {
  scene.ending = ending;
  scene.endedAt = performance.now() / 1000;
}

const SEA_LEVEL = 0.74; // igual que el top de #play en style.css
const crest = v => 2 * Math.abs(Math.sin(v / 2)) - 1; // cresta en punta, valle redondo
// De atrás hacia adelante: agudos en crestas, medios, y graves en olas anchas. El barco va en la última.
const LAYERS = [
  { band: 2, size: 0.10, lift: 0.11, freq: 0.085, drift: 1.6, shape: crest, color: '#6fd3d0' },
  { band: 1, size: 0.11, lift: 0.055, freq: 0.036, drift: -1.2, shape: Math.sin, color: '#22a9b9' },
  { band: 0, size: 0.15, lift: 0, freq: 0.019, drift: 0.9, shape: Math.sin, color: '#0286a9' },
];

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
  c.translate(width * 0.64, height * 0.56);
  const light = c.createRadialGradient(0, 0, r * 0.9, 0, 0, r * 1.5);
  light.addColorStop(0, 'rgba(255, 240, 180, 0.55)');
  light.addColorStop(1, 'rgba(255, 240, 180, 0)');
  circle(0, 0, r * 1.5, light);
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
  circle(0, 0, r * 0.35, '#f27d7c');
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
  const scale = Math.min(1.25, Math.max(0.65, width / 900));
  const sea = height * SEA_LEVEL;
  const button = Math.max(16, width * 0.04) + (width <= 640 ? 64 : 84);
  const boatX = button + 72 * scale + 6;
  const contact = boatX + 150 * scale; // centro del iceberg al momento de chocar
  const speed = Math.max(3, (width - contact - 75 * scale) / scene.duration); // px por segundo
  const time = scene.time();

  // Promedia lo que cabe en unos 14 px; si no, en pantallas chicas la línea sale rasposa.
  const near = 7 / speed;
  const loudness = (band, at) => (levelAt(band, at - near) + levelAt(band, at - near / 2) + levelAt(band, at)
    + levelAt(band, at + near / 2) + levelAt(band, at + near)) / 5;

  // La onda se desliza hacia la izquierda; el barco nunca cambia de x.
  const waveY = (layer, x) => {
    const at = time + (x - boatX) / speed;
    const loud = scene.bands && at >= 0 ? loudness(scene.bands[layer.band], at) : 0;
    const swell = 0.16 + 0.84 * loud;
    return sea - height * layer.lift
      + height * layer.size * swell * layer.shape((x + time * speed) * layer.freq + now * layer.drift);
  };
  const wave = layer => {
    const line = new Path2D(), body = new Path2D();
    body.moveTo(0, full);
    for (let x = 0; x <= width + 3; x += 3) {
      const y = waveY(layer, x);
      line.lineTo(x, y);
      body.lineTo(x, y);
    }
    body.lineTo(width + 3, full);
    c.fillStyle = layer.color;
    c.fill(body);
    if (layer.band === 0) underwater(body);
    c.strokeStyle = '#fff7d7';
    c.lineWidth = layer.band === 0 ? 5 : 1.5;
    c.lineJoin = 'round';
    c.stroke(line);
  };

  // Dentro del agua se ve la textura, la parte hundida del iceberg y la oscuridad del fondo.
  const underwater = body => {
    const top = sea - height * 0.16;
    c.save();
    c.clip(body);
    tile(backdrop.water, top, full - top, time * speed * 0.6);
    draw(c, 'iceberg', { ...iceberg, alpha: iceberg.alpha * 0.5 });
    const deep = c.createLinearGradient(0, sea, 0, height * 1.12);
    deep.addColorStop(0, 'rgba(8, 57, 86, 0)');
    deep.addColorStop(1, 'rgba(8, 57, 86, 0.74)');
    c.fillStyle = deep;
    c.fillRect(0, top, width, full - top);
    c.restore();
  };

  sky(time * speed);
  record(time);
  wave(LAYERS[0]);
  wave(LAYERS[1]);

  const won = scene.ending === 'win';
  const iceberg = {
    x: contact + (scene.duration - time) * speed,
    y: sea + 21 * scale + (won ? since * since * 420 * scale : 0), scale, seconds: now,
    alpha: won ? Math.max(0, 1 - since / 1.4) : 1,
  };
  draw(c, 'iceberg', iceberg);

  const front = LAYERS[2], reach = 34 * scale;
  const bow = waveY(front, boatX + reach), stern = waveY(front, boatX - reach);
  const boat = {
    x: boatX, y: (bow + stern) / 2 - 14 * scale,
    angle: Math.atan2(bow - stern, reach * 2) * 0.6, scale, seconds: now,
  };
  if (won) boat.y -= Math.abs(Math.sin(Math.min(since, 1.2) / 1.2 * Math.PI * 2)) * 60 * scale;
  if (scene.ending === 'iceberg') {
    boat.angle -= Math.min(1.1, since * 1.2);
    boat.y += since * since * 110 * scale;
    if (since > 1.6) boat.alpha = 0;
  }
  if (scene.ending === 'shark' && since > 0.65) boat.alpha = 0;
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

  // La ola del frente tapa lo que está sumergido.
  wave(front);
}

(function loop() {
  paint();
  requestAnimationFrame(loop);
})();
