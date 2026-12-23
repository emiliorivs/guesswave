import { ART } from './config.js';

const images = {};
for (const [name, art] of Object.entries(ART)) {
  if (!art) continue;
  images[name] = new Image();
  images[name].src = art.src;
}

const INK = '#1b1446';

// Figuras provisionales, centradas en (0,0). El arte real las reemplaza desde config.js.
const shapes = {
  boat(c) {
    fill(c, INK, 'M-4 -78h6v80h-6z');
    fill(c, '#ffffff', 'M6 -74Q54 -44 52 -12Q28 -4 6 -8z');
    fill(c, '#d3dcf7', 'M6 -74Q26 -40 20 -7Q12 -6 6 -8z');
    fill(c, '#ffc23d', 'M-8 -58Q-42 -34 -44 -10Q-26 -5 -8 -9z');
    fill(c, INK, 'M2 -78L26 -88L2 -96z');
    fill(c, '#ff5a3c', 'M-58 -6Q0 8 64 -10Q56 28 28 30H-28Q-52 28 -58 -6z');
    fill(c, '#c93218', 'M-55 8Q0 20 59 6Q50 28 28 30H-28Q-49 28 -55 8z');
    // Contorno de cartel
    for (const path of ['M6 -74Q54 -44 52 -12Q28 -4 6 -8z', 'M-8 -58Q-42 -34 -44 -10Q-26 -5 -8 -9z', 'M-58 -6Q0 8 64 -10Q56 28 28 30H-28Q-52 28 -58 -6z']) outline(c, path);
  },
  iceberg(c) {
    fill(c, '#fff', 'M-76 70L-62 -20L-44 -34L-30 -104L-6 -146L14 -108L30 -96L46 -44L64 -26L76 70z');
    fill(c, '#a9d8fa', 'M-6 -146L14 -108L30 -96L46 -44L64 -26L76 70H14L22 -30L-2 -70z');
    fill(c, '#6fb4ec', 'M30 -96L46 -44L64 -26L76 70H46L50 -14L30 -44z');
    fill(c, '#d8eefc', 'M-62 -20L-44 -34L-36 12L-52 70H-76z');
  },
  shark(c) {
    const body = '#3f6d9c';
    // El contorno va debajo, para que solo asome por fuera.
    for (const path of ['M-84 14L-122 -26Q-114 10 -120 52L-80 26z', 'M-26 -26Q-20 -62 -44 -76Q8 -66 20 -30z', 'M-96 18C-50 -36 34 -48 92 -20L38 6Q30 14 40 22L-20 34Q-66 34 -96 18z', 'M-90 20Q-30 22 38 14L82 28Q56 48 6 48Q-56 44 -90 20z', 'M-14 30Q-22 58 -46 66Q-46 44 -36 28z']) outline(c, path, 10);
    fill(c, body, 'M-84 14L-122 -26Q-114 10 -120 52L-80 26z');
    fill(c, body, 'M-26 -26Q-20 -62 -44 -76Q8 -66 20 -30z');
    fill(c, '#8c1220', 'M34 4L88 -18L80 30z');
    fill(c, body, 'M-96 18C-50 -36 34 -48 92 -20L38 6Q30 14 40 22L-20 34Q-66 34 -96 18z');
    fill(c, '#fff', 'M-90 20Q-30 22 38 14L82 28Q56 48 6 48Q-56 44 -90 20z');
    fill(c, '#fff', 'M88 -18l-4 13l-8 -8l-5 12l-8 -7l-5 11l-8 -6zM50 18l8 -10l5 14l8 -9l5 13z');
    fill(c, body, 'M-14 30Q-22 58 -46 66Q-46 44 -36 28z');
    fill(c, '#fff', 'M42 -24a7 7 0 1 0 .1 0z');
    fill(c, INK, 'M44 -21a4 4 0 1 0 .1 0z');
  },
};

function outline(c, path, width = 5) {
  c.strokeStyle = INK;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.stroke(new Path2D(path));
}

function fill(c, color, path) {
  c.fillStyle = color;
  c.fill(new Path2D(path));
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
