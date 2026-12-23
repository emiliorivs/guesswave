import { COUNTRY } from './config.js';

const RATE = 30; // muestras de volumen por segundo
let ctx, master, volume = 1;
function context() {
  if (!ctx) {
    // En iPhone, sin esto el juego se calla cuando el teléfono está en modo silencio.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* sin soporte */ }
    ctx = new AudioContext();
    // Una llamada o cambiar de app apagan el audio: se enciende al volver o al tocar la pantalla.
    for (const type of ['touchend', 'click', 'keydown']) document.addEventListener(type, wake, true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  }
  return ctx;
}

function wake() { if (ctx.state !== 'running') ctx.resume().catch(() => {}); }
export const asleep = () => ctx?.state !== 'running';

export function setVolume(value) {
  volume = value;
  master?.gain.setTargetAtTime(value, ctx.currentTime, 0.02);
}

// Pop del conteo. pitch va de 0 (grave) a 1 (agudo); el último suena más fuerte.
export function pop(pitch, last = false) {
  const ac = context(), now = ac.currentTime, length = last ? 0.16 : 0.06;
  const osc = ac.createOscillator(), gain = ac.createGain();
  const hz = 350 * 2 ** (pitch * 1.25);
  osc.frequency.setValueAtTime(hz, now);
  osc.frequency.exponentialRampToValueAtTime(hz * 2.2, now + length);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(last ? 0.6 : 0.35, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
  osc.connect(gain).connect(master);
  osc.start(now);
  osc.stop(now + length);
}

// Los navegadores solo dejan sonar audio después de un clic: se llama dentro de uno.
export const unlock = () => { context(); wake(); };

// Sin ids elige al azar; con ids carga esas, en ese orden.
export async function pickSongs(count, ids) {
  const res = await fetch('songs.json');
  if (!res.ok) throw new Error('songs.json');
  const all = await res.json();
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  const songs = ids ? ids.map(id => all.find(s => s.id === id)) : all.slice(0, count);
  if (songs.includes(undefined)) throw new Error('songs.json'); // versiones distintas del juego
  // Las URLs de Apple pueden caducar: se piden frescas y las guardadas quedan de respaldo.
  try {
    const live = await fetch(`https://itunes.apple.com/lookup?id=${songs.map(s => s.id).join()}&country=${COUNTRY}`);
    const { results } = await live.json();
    for (const song of songs) {
      const hit = results.find(r => r.trackId === song.id);
      if (hit?.previewUrl) song.previewUrl = hit.previewUrl;
      song.cover = hit?.artworkUrl100?.replace('100x100', '400x400');
    }
  } catch { /* se usan las guardadas */ }
  return songs;
}

export async function loadClip(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`audio ${res.status}`);
  const buffer = await context().decodeAudioData(await res.arrayBuffer());
  return { buffer, bands: analyse(buffer) };
}

// Separa graves, medios y agudos y mide el volumen de cada banda en el tiempo.
function analyse(buffer) {
  const data = buffer.getChannelData(0);
  const hop = Math.floor(buffer.sampleRate / RATE);
  const coef = hz => 1 - Math.exp(-2 * Math.PI * hz / buffer.sampleRate);
  const cLow = coef(200), cMid = coef(2000);
  const bands = [[], [], []];
  let low = 0, mid = 0, sums = [0, 0, 0];
  for (let i = 0; i < data.length; i++) {
    low += cLow * (data[i] - low);
    mid += cMid * (data[i] - mid);
    sums[0] += low * low;
    sums[1] += (mid - low) ** 2;
    sums[2] += (data[i] - mid) ** 2;
    if ((i + 1) % hop === 0) {
      sums.forEach((sum, b) => bands[b].push(Math.sqrt(sum / hop)));
      sums = [0, 0, 0];
    }
  }
  return bands.map(band => {
    const peak = [...band].sort((a, b) => a - b)[Math.floor(band.length * 0.95)] || 1;
    return band.map((_, i) => {
      const near = band.slice(Math.max(0, i - 2), i + 3);
      return Math.min(1, near.reduce((a, b) => a + b, 0) / near.length / peak);
    });
  });
}

export function levelAt(band, seconds) {
  const p = Math.max(0, seconds * RATE), i = Math.floor(p);
  const a = band[i] ?? 0, b = band[i + 1] ?? a;
  return a + (b - a) * (p - i);
}

export async function play(clip, seconds, onEnd) {
  const ac = context();
  await ac.resume();
  const source = ac.createBufferSource(), gain = ac.createGain();
  source.buffer = clip.buffer;
  source.connect(gain).connect(master);
  source.onended = onEnd;
  const began = ac.currentTime;
  source.start(began, 0, seconds);
  return {
    time: () => Math.min(seconds, ac.currentTime - began),
    stop() {
      source.onended = null;
      gain.gain.setTargetAtTime(0, ac.currentTime, 0.08);
      source.stop(ac.currentTime + 0.5);
    },
  };
}
