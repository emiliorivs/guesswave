import { levelAt } from './audio.js';
import { draw } from './art.js';

const canvas = document.getElementById('sea');
const c = canvas.getContext('2d');
let width = 0, height = 0;

new ResizeObserver(() => {
  const ratio = devicePixelRatio || 1;
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
}).observe(canvas);

// Lo que la escena necesita saber; main.js lo actualiza.
// ending: null | 'win' | 'iceberg' | 'shark'
export const scene = { bands: null, duration: 30, time: () => 0, ending: null, endedAt: 0 };

export function endWith(ending) {
  scene.ending = ending;
  scene.endedAt = performance.now() / 1000;
}

const triangle = v => 2 / Math.PI * Math.asin(Math.sin(v));
const LAYERS = [ // graves: olas anchas; medios: olas medias; agudos: picos
  { size: 0.17, freq: 0.021, drift: 1.1, shape: Math.sin, color: '#0b6e83', line: 3 },
  { size: 0.12, freq: 0.042, drift: -1.5, shape: Math.sin, color: '#4d9fb0', line: 2 },
  { size: 0.09, freq: 0.095, drift: 2.2, shape: triangle, color: '#93c4cf', line: 1.5 },
];

function frame() {
  requestAnimationFrame(frame);
  if (!width) return;
  c.clearRect(0, 0, width, height);

  const now = performance.now() / 1000;
  const since = scene.ending ? now - scene.endedAt : 0;
  const scale = Math.min(1, Math.max(0.6, width / 800));
  const sea = height * 0.62;
  const boatX = Math.max(60 * scale, width * 0.16);
  const contact = boatX + 95 * scale; // centro del iceberg al momento de chocar
  const speed = Math.max(12, (width - contact - 45 * scale) / scene.duration); // px por segundo
  const time = scene.time();

  // La onda se desliza hacia la izquierda; el barco nunca cambia de x.
  const waveY = (layer, x) => {
    const at = time + (x - boatX) / speed;
    const loud = scene.bands && at >= 0 ? levelAt(scene.bands[LAYERS.indexOf(layer)], at) : 0;
    const swell = 0.12 + 0.88 * loud;
    return sea + height * layer.size * swell * layer.shape((x + time * speed) * layer.freq + now * layer.drift);
  };

  for (const layer of [...LAYERS].reverse()) {
    c.beginPath();
    for (let x = 0; x <= width; x += 3) c.lineTo(x, waveY(layer, x));
    c.strokeStyle = layer.color;
    c.lineWidth = layer.line;
    c.lineJoin = 'round';
    c.stroke();
  }

  const won = scene.ending === 'win';
  draw(c, 'iceberg', {
    x: contact + (scene.duration - time) * speed,
    y: sea - 10 * scale + (won ? since * 90 : 0),
    alpha: won ? 1 - since : 1, scale, seconds: now,
  });

  const main = LAYERS[0], reach = 30 * scale;
  const front = waveY(main, boatX + reach), back = waveY(main, boatX - reach);
  const boat = {
    x: boatX, y: (front + back) / 2 - 12 * scale,
    angle: Math.atan2(front - back, reach * 2) * 0.7, scale, seconds: now,
  };
  if (won) boat.y -= Math.abs(Math.sin(Math.min(since, 1.2) / 1.2 * Math.PI * 2)) * 50 * scale;
  if (scene.ending === 'iceberg') {
    boat.angle -= Math.min(1.1, since * 1.2);
    boat.y += since * since * 60;
    boat.alpha = 1 - Math.max(0, since - 0.7) / 0.8;
  }
  if (scene.ending === 'shark') boat.alpha = since < 0.6 ? 1 : 0;
  draw(c, 'boat', boat);

  if (scene.ending === 'shark' && since < 1.5) {
    const p = since / 1.5; // salta desde el agua, muerde a la mitad y vuelve a caer
    draw(c, 'shark', {
      x: boatX + (p - 0.45) * 160 * scale,
      y: sea + 130 * scale - Math.sin(p * Math.PI) * 165 * scale,
      angle: (p - 0.5) * 1.8, scale: scale * 1.25, seconds: since,
    });
  }
}
requestAnimationFrame(frame);
