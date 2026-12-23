import { ART } from './config.js';

const images = {};
for (const [name, art] of Object.entries(ART)) {
  if (!art) continue;
  images[name] = new Image();
  images[name].src = art.src;
}

// Figuras provisionales, centradas en (0,0). El arte real las reemplaza desde config.js.
const shapes = {
  boat(c) {
    c.fillStyle = '#b5452c';
    poly(c, [[-46, -12], [50, -12], [30, 14], [-34, 14]]);
    c.fillStyle = '#0d2b3a';
    c.fillRect(-3, -66, 4, 54);
    c.fillStyle = '#e7b04b';
    poly(c, [[5, -64], [38, -20], [5, -20]]);
  },
  iceberg(c) {
    c.fillStyle = '#a9d3e0';
    poly(c, [[-50, 40], [-38, -40], [-12, -95], [14, -60], [30, -75], [52, 40]]);
    c.fillStyle = '#d9eef4';
    poly(c, [[-38, -40], [-12, -95], [-4, -30]]);
  },
  shark(c) {
    c.fillStyle = '#56707b';
    poly(c, [[-70, 10], [-10, -26], [4, -52], [18, -24], [66, -14], [34, 2], [62, 18], [0, 28]]);
    c.fillStyle = '#fff';
    poly(c, [[36, 2], [42, -6], [46, 0], [52, -9], [56, -2], [62, -12], [66, -14]]);
    c.fillStyle = '#0d2b3a';
    c.fillRect(30, -16, 5, 5);
  },
};

function poly(c, points) {
  c.beginPath();
  points.forEach(([x, y]) => c.lineTo(x, y));
  c.fill();
}

// seconds = tiempo desde que empezó la animación
export function draw(c, name, { x, y, angle = 0, scale = 1, alpha = 1, seconds = 0 }) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale, scale);
  const art = ART[name], img = images[name];
  if (art && img.complete && img.naturalWidth) {
    const { width, frames = 1, fps = 12, loop = true } = art;
    const step = Math.floor(seconds * fps);
    const frame = loop ? step % frames : Math.min(step, frames - 1);
    const fw = img.naturalWidth / frames, height = width * img.naturalHeight / fw;
    c.drawImage(img, frame * fw, 0, fw, img.naturalHeight, -width / 2, -height / 2, width, height);
  } else shapes[name](c);
  c.restore();
}
