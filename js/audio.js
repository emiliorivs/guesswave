import { COUNTRY } from './config.js';

const RATE = 30; // muestras de volumen por segundo
let ctx;
const context = () => (ctx ??= new AudioContext());

export async function pickSongs(count) {
  const res = await fetch('songs.json');
  if (!res.ok) throw new Error('songs.json');
  const all = await res.json();
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  const songs = all.slice(0, count);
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
  source.connect(gain).connect(ac.destination);
  source.onended = onEnd;
  const began = ac.currentTime;
  source.start(began, 0, seconds);
  return {
    time: () => Math.min(seconds, ac.currentTime - began),
    get paused() { return ac.state === 'suspended'; },
    // Suspender el contexto congela también currentTime: reloj, ola e iceberg se detienen juntos.
    pause: () => ac.suspend(),
    resume: () => ac.resume(),
    stop() {
      source.onended = null;
      if (ac.state === 'suspended') { // en pausa no hay nada que desvanecer
        gain.disconnect();
        source.stop();
        return;
      }
      gain.gain.setTargetAtTime(0, ac.currentTime, 0.08);
      source.stop(ac.currentTime + 0.5);
    },
  };
}
