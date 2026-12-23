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
    fill(c, '#fffaf0', 'M6 -74Q54 -44 52 -12Q28 -4 6 -8z');
    fill(c, '#ffd9c2', 'M6 -74Q26 -40 20 -7Q12 -6 6 -8z');
    fill(c, '#ee5f6e', 'M-8 -58Q-42 -34 -44 -10Q-26 -5 -8 -9z');
    fill(c, INK, 'M2 -78L26 -88L2 -96z');
    fill(c, '#d3ad8c', 'M-58 -6Q0 8 64 -10Q56 28 28 30H-28Q-52 28 -58 -6z');
    fill(c, '#b48a6b', 'M-55 8Q0 20 59 6Q50 28 28 30H-28Q-49 28 -55 8z');
  },
  iceberg(c) {
    fill(c, '#fff', 'M-76 70L-62 -20L-44 -34L-30 -104L-6 -146L14 -108L30 -96L46 -44L64 -26L76 70z');
    fill(c, '#a9d8fa', 'M-6 -146L14 -108L30 -96L46 -44L64 -26L76 70H14L22 -30L-2 -70z');
    fill(c, '#6fb4ec', 'M30 -96L46 -44L64 -26L76 70H46L50 -14L30 -44z');
    fill(c, '#d8eefc', 'M-62 -20L-44 -34L-36 12L-52 70H-76z');
  },
  // Mide unos 290 de ancho. Abre la boca al saltar y la cierra de golpe cuando alcanza al barco.
  shark(c, seconds) {
    const back = '#4c62b4', dark = '#34408a', light = '#7089d6', belly = '#fff1d2', shade = '#f0c7ab';
    const bite = Math.min(1, Math.max(0, (seconds - 0.56) / 0.12));
    const open = 0.2 + 0.5 * Math.min(1, seconds / 0.3) * (1 - bite) - 0.2 * bite;
    const jaw = (x, y) => { // gira un punto de la mandíbula alrededor de la comisura
      const dx = x - 34, dy = y - 14;
      return `${34 + dx * Math.cos(open) - dy * Math.sin(open)} ${14 + dx * Math.sin(open) + dy * Math.cos(open)}`;
    };
    // Cola y aletas del fondo
    fill(c, dark, 'M-100 4Q-122 -30 -158 -62Q-150 -18 -134 8Q-146 28 -148 58Q-116 44 -94 20z');
    fill(c, back, 'M-100 4Q-122 -30 -158 -62Q-142 -22 -118 10L-96 14z');
    fill(c, dark, 'M-38 -40Q-32 -86 -64 -112Q-22 -108 0 -84L-6 -74L8 -76Q20 -62 26 -44z');
    fill(c, back, 'M-38 -40Q-32 -86 -64 -112Q-30 -98 -14 -44z');
    fill(c, dark, 'M-92 -10Q-90 -26 -102 -36Q-80 -34 -70 -20z');
    // Boca por dentro, lengua y mandíbula
    fill(c, '#7a1230', `M26 8L122 -10L${jaw(112, 18)}L${jaw(34, 34)}z`);
    fill(c, '#ee5f6e', `M36 18Q${jaw(66, -6)} ${jaw(94, 14)}L${jaw(60, 28)}z`);
    c.save();
    c.translate(34, 14);
    c.rotate(open);
    c.translate(-34, -14);
    fill(c, '#fff', 'M50 18l7 -17l8 16l7 -15l8 15l7 -14l7 14l6 -11l5 13z');
    fill(c, belly, 'M12 16Q70 20 110 13Q121 20 110 31Q78 58 8 62z');
    fill(c, shade, 'M12 48Q74 46 114 26Q82 58 8 62z');
    c.restore();
    // Cuerpo: lomo, luz de arriba y panza
    fill(c, back, 'M-116 8C-80 -30 -34 -60 30 -60C80 -60 120 -46 136 -24Q141 -12 128 -9Q80 -4 36 14L26 62C-30 64 -82 42 -116 8z');
    fill(c, light, 'M-76 -22C-40 -50 -4 -60 30 -60C80 -60 120 -46 136 -24C104 -42 70 -48 32 -48C-6 -48 -40 -40 -76 -22z');
    fill(c, belly, 'M-108 14C-66 20 -30 16 4 18Q22 20 36 12Q44 30 28 62C-30 66 -80 44 -108 14z');
    fill(c, shade, 'M-98 22C-60 48 -14 54 32 52L28 62C-26 66 -70 50 -98 22z');
    fill(c, belly, 'M36 14Q80 -7 129 -10Q84 -14 58 -8Q40 -4 30 8z');
    fill(c, '#fff', 'M46 9l11 15l5 -22l11 16l4 -20l10 15l4 -18l9 13l4 -16l8 10l4 -12z');
    fill(c, dark, 'M-22 30Q-24 74 -68 98Q-68 60 -56 30Q-38 22 -22 30z');
    fill(c, back, 'M-22 30Q-40 62 -68 98Q-68 60 -56 30Q-38 22 -22 30z');
    // Branquias, cicatriz y nariz
    line(c, dark, 4, 'M8 -22Q-2 -6 6 10M-6 -20Q-16 -5 -8 10M-20 -17Q-29 -4 -22 9');
    line(c, belly, 3, 'M30 -40L46 -24M32 -29L40 -37M38 -23L46 -31');
    fill(c, dark, 'M112 -27q7 -4 10 2q-6 3 -10 -2z');
    // Ojo enojado
    fill(c, INK, 'M58 -31a13 13 0 1 0 26 0a13 13 0 1 0 -26 0z');
    fill(c, '#ffe27a', 'M61 -30a10 10 0 1 0 20 0a10 10 0 1 0 -20 0z');
    fill(c, INK, 'M70 -28a5 5 0 1 0 10 0a5 5 0 1 0 -10 0z');
    fill(c, '#fff', 'M76 -31a2 2 0 1 0 4 0a2 2 0 1 0 -4 0z');
    fill(c, dark, 'M50 -49L92 -33L90 -26L52 -38z');
  },
};

function line(c, color, width, path) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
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
  } else shapes[name](c, seconds);
  c.restore();
}
