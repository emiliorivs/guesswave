import { ART } from './config.js';

const images = {};
for (const [name, art] of Object.entries(ART)) {
  if (!art) continue;
  images[name] = new Image();
  images[name].src = art.src;
  // Un SVG se vuelve a calcular cada vez que se dibuja: se guarda una copia en píxeles.
  if (art.src.endsWith('.svg')) images[name].addEventListener('load', event => {
    const img = event.target, copy = document.createElement('canvas');
    copy.width = art.width * 2.5; // el tamaño más grande que llega a tener en pantalla
    copy.height = copy.width * img.naturalHeight / img.naturalWidth;
    copy.getContext('2d').drawImage(img, 0, 0, copy.width, copy.height);
    images[name] = copy;
  });
}

const INK = '#1b1446';

// Figuras provisionales, centradas en (0,0). El arte real las reemplaza desde config.js.
const shapes = {
  boat(c) {
    fill(c, INK, 'M-4 -78h6v80h-6z');
    fill(c, '#fffaf0', 'M6 -74Q54 -44 52 -12Q28 -4 6 -8z');
    fill(c, '#ffd9c2', 'M6 -74Q26 -40 20 -7Q12 -6 6 -8z');
    fill(c, '#ee5f6e', 'M-8 -58Q-42 -34 -44 -10Q-26 -5 -8 -9z');
    fill(c, INK, 'M2 -78L26 -88L2 -96z');
    fill(c, '#ffd9c2', 'M-58 -6Q0 8 64 -10Q56 28 28 30H-28Q-52 28 -58 -6z');
    fill(c, '#ee9c86', 'M-55 8Q0 20 59 6Q50 28 28 30H-28Q-49 28 -55 8z');
  },
  iceberg(c) {
    fill(c, '#fff', 'M-76 70L-62 -20L-44 -34L-30 -104L-6 -146L14 -108L30 -96L46 -44L64 -26L76 70z');
    fill(c, '#a9d8fa', 'M-6 -146L14 -108L30 -96L46 -44L64 -26L76 70H14L22 -30L-2 -70z');
    fill(c, '#6fb4ec', 'M30 -96L46 -44L64 -26L76 70H46L50 -14L30 -44z');
    fill(c, '#d8eefc', 'M-62 -20L-44 -34L-36 12L-52 70H-76z');
  },
  // Mide unos 215 de ancho. Cierra la boca de golpe cuando alcanza al barco.
  shark(c, seconds) {
    const body = '#3f6d9c', dark = '#2f5580', light = '#5b8ab8';
    const bite = Math.round(Math.min(1, Math.max(0, (seconds - 0.56) / 0.12)) * 12) / 12; // en pasos, para reusar los trazos
    // Cola y aleta de arriba, con su sombra
    fill(c, body, 'M-84 14L-122 -26Q-114 10 -120 52L-80 26z');
    fill(c, dark, 'M-84 20L-114 12Q-114 30 -120 52L-80 26z');
    fill(c, body, 'M-26 -26Q-20 -62 -44 -76Q8 -66 20 -30z');
    fill(c, dark, 'M-2 -28Q-6 -58 -44 -76Q8 -66 20 -30z');
    // Boca y mandíbula
    fill(c, '#a52a3c', `M30 4L88 -18L${82 + bite * 2} ${28 - bite * 18}L40 24z`);
    c.save();
    c.translate(34, 14);
    c.rotate(-0.36 * bite);
    c.translate(-34, -14);
    fill(c, '#fff', 'M50 20q4 -9 8 2zM63 24q4 -9 8 2z');
    c.restore();
    // Cuerpo, luz en el lomo y panza
    fill(c, body, 'M-96 18C-50 -36 34 -48 92 -20L38 6Q30 14 40 22L-20 34Q-66 34 -96 18z');
    fill(c, light, 'M-70 -4C-26 -38 42 -44 92 -20C44 -34 -16 -28 -70 -4z');
    fill(c, '#fff', `M-90 20Q-30 22 34 14L38 14L${82 + bite * 2} ${28 - bite * 18}Q${56 + bite * 8} ${48 - bite * 4} 6 48Q-56 44 -90 20z`);
    fill(c, '#d5e3ee', 'M-90 20Q-50 40 28 45Q18 48 6 48Q-56 44 -90 20z');
    fill(c, '#fff', 'M86 -17q-3 11 -9 3.5zM75 -12q-3 11 -9 4zM64 -7q-3 10 -9 4zM53 -2q-3 9 -8 3.5z');
    fill(c, body, 'M-14 30Q-22 58 -46 66Q-46 44 -36 28z');
    fill(c, dark, 'M-14 30Q-22 58 -46 66Q-32 48 -27 29z');
    // Branquias, nariz y ojo
    line(c, dark, 3, 'M10 -14Q3 -4 8 7M0 -13Q-7 -3 -2 8M-10 -11Q-17 -2 -12 8');
    fill(c, dark, 'M76 -24q5 -2 7 2q-5 2 -7 -2z');
    fill(c, '#fff', 'M42 -28a10 10 0 1 0 .1 0z');
    fill(c, INK, 'M45 -24a6 6 0 1 0 .1 0z');
    fill(c, '#fff', 'M47.5 -22a2.2 2.2 0 1 0 .1 0z');
  },
};

const paths = new Map();
function cached(path) {
  if (!paths.has(path)) paths.set(path, new Path2D(path));
  return paths.get(path);
}

function line(c, color, width, path) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.stroke(cached(path));
}

function fill(c, color, path) {
  c.fillStyle = color;
  c.fill(cached(path));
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
  const wide = img?.naturalWidth || (img instanceof HTMLCanvasElement && img.width), high = img?.naturalHeight || img?.height;
  if (art && wide) {
    const { width, frames = 1, fps = 12, loop = true } = art;
    const step = Math.floor(seconds * fps);
    const frame = loop ? step % frames : Math.min(step, frames - 1);
    const fw = wide / frames, height = width * high / fw;
    c.drawImage(img, frame * fw, 0, fw, high, -width / 2, -height / 2, width, height);
  } else shapes[name](c, seconds);
  c.restore();
}
