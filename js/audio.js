import { COUNTRY, SONGS_PER_GAME } from './config.js';
import { choose, chooseByLevel, recentIds, remember } from './repertoire.js';

let ctx, master, analyser, volume = 1;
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
    // Se mide antes del volumen: con el juego en silencio las barras se siguen moviendo.
    analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0.6;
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

// Sin ids elige las que toquen; con ids carga esas, en ese orden. Con artista solo usa sus canciones.
export async function pickSongs({ ids, artist } = {}) {
  let all = artist?.songs;
  if (!all) {
    const res = await fetch('songs.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('songs.json');
    all = await res.json();
  }
  const recent = recentIds(artist?.id);
  const found = ids ? ids.map(id => all.find(s => s.id === id))
    : artist ? chooseByLevel(all, recent) : choose(all, SONGS_PER_GAME, recent);
  if (found.includes(undefined)) throw new Error('songs.json'); // versiones distintas del juego
  remember(found.map(s => s.id), all.length, artist?.id);
  const songs = found.map(song => ({ ...song }));
  // Las URLs de Apple pueden caducar: se piden frescas y las guardadas quedan de respaldo.
  try {
    const live = await fetch(`https://itunes.apple.com/lookup?id=${songs.map(s => s.id).join()}&country=${COUNTRY}`);
    const { results } = await live.json();
    for (const song of songs) {
      const hit = results.find(r => r.trackId === song.id);
      if (hit?.previewUrl) song.previewUrl = hit.previewUrl;
      song.cover = hit?.artworkUrl100?.replace('100x100', '400x400') ?? song.cover;
    }
  } catch { /* se usan las guardadas */ }
  return songs;
}

export async function loadClip(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`audio ${res.status}`);
  return { buffer: await context().decodeAudioData(await res.arrayBuffer()) };
}

// Llena bars (de 0 a 1) con lo que suena ahora mismo: graves a la izquierda, agudos a la derecha.
const LOWEST = 45, HIGHEST = 11000, FLOOR = -72, CEILING = -22; // Hz y decibeles
let bins = null;
export function readSpectrum(bars) {
  if (!analyser || ctx.state !== 'running') return bars.fill(0);
  bins ??= new Float32Array(analyser.frequencyBinCount);
  analyser.getFloatFrequencyData(bins);
  const raw = new Float32Array(bars.length);
  const perHz = analyser.fftSize / ctx.sampleRate, last = bins.length - 2;
  const at = i => Math.min(last, LOWEST * (HIGHEST / LOWEST) ** (i / bars.length) * perHz);
  for (let i = 0; i < bars.length; i++) {
    const from = at(i), to = at(i + 1);
    let level = -Infinity;
    for (let b = Math.ceil(from); b < to; b++) level = Math.max(level, bins[b]);
    if (level === -Infinity) { // barra más angosta que una muestra: se calcula entre dos
      const mid = (from + to) / 2, b = Math.floor(mid);
      level = bins[b] + (bins[b + 1] - bins[b]) * (mid - b);
    }
    // Los agudos siempre traen menos energía: se compensan para que también se muevan.
    level += 20 * (i / bars.length);
    const v = Math.min(1, Math.max(0, (level - FLOOR) / (CEILING - FLOOR)));
    raw[i] = Number.isFinite(v) ? v : 0;
  }
  // Solo destaca lo que suena más fuerte que sus vecinos: picos claros sobre una línea baja.
  const near = Math.max(4, Math.round(bars.length / 7));
  const peaks = raw.map((v, i) => {
    const around = raw.subarray(Math.max(0, i - near), i + near + 1);
    const mean = around.reduce((a, b) => a + b, 0) / around.length;
    return Math.min(1, Math.max(0, v - 0.78 * mean) / 0.36) ** 1.9;
  });
  // Cada pico levanta un poco a los de al lado, para que parezca una ola y no un peine.
  for (let i = 0; i < bars.length; i++) {
    bars[i] = Math.max(peaks[i], 0.55 * Math.max(peaks[i - 1] ?? 0, peaks[i + 1] ?? 0), 0.22 * Math.max(peaks[i - 2] ?? 0, peaks[i + 2] ?? 0));
  }
  return bars;
}

export async function play(clip, seconds, onEnd) {
  const ac = context();
  await ac.resume();
  const source = ac.createBufferSource(), gain = ac.createGain();
  source.buffer = clip.buffer;
  source.connect(gain).connect(master);
  gain.connect(analyser);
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
