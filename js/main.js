import { LEVELS, SONGS_PER_GAME } from './config.js';
import { pickSongs, loadClip, play } from './audio.js';
import { isCorrect } from './match.js';
import { pointsFor } from './score.js';
import { scene, endWith } from './scene.js';
import * as leaderboard from './leaderboard.js';

const $ = id => document.getElementById(id);
const ENDING_MS = 1600;
let game = null;   // partida: { name, level, songs, clips, index, score, streak }
let round = null;  // canción actual: { song, duration, sound }

const show = view => document.querySelectorAll('[data-view]').forEach(el => { el.hidden = el.dataset.view !== view; });

for (const [id, level] of Object.entries(LEVELS)) {
  const label = document.createElement('label'), input = document.createElement('input');
  Object.assign(input, { type: 'radio', name: 'level', value: id, checked: !$('levels').children.length });
  label.append(input, `${level.label} (${level.seconds} s)`);
  $('levels').append(label);
}

function resetScene(duration = 30, bands = null) {
  Object.assign(scene, { bands, duration, time: () => 0, ending: null });
}

function menu() {
  game = round = null;
  resetScene();
  $('hud').hidden = $('play').hidden = $('clock').hidden = true;
  show('menu');
}

function fail(message) {
  menu();
  $('error-text').textContent = message;
  show('error');
}

function clipFor(index) {
  const song = game.songs[index];
  if (!song) return null;
  if (!game.clips[index]) {
    game.clips[index] = loadClip(song.previewUrl);
    game.clips[index].catch(() => {}); // el error se atiende al llegar a la canción
  }
  return game.clips[index];
}

function updateHud() {
  $('hud').hidden = false;
  $('hud-song').textContent = `Canción ${game.index + 1} de ${game.songs.length}`;
  $('hud-streak').textContent = game.streak > 1 ? `Racha ${game.streak}` : '';
  $('hud-score').textContent = `${game.score} pts`;
}

async function prepareRound() {
  const current = game;
  resetScene(current.level.seconds);
  updateHud();
  $('guess').reset();
  setGuessing(false);
  $('round-note').textContent = 'Cargando canción…';
  show('round');
  try {
    const clip = await clipFor(current.index);
    if (game !== current) return;
    const duration = Math.min(current.level.seconds, clip.buffer.duration);
    round = { song: current.songs[current.index], clip, duration, sound: null };
    resetScene(duration, clip.bands);
    $('round-note').textContent = 'Dale play cuando estés listo.';
    $('play').hidden = false;
    $('play').disabled = false;
    $('play').focus();
    clipFor(current.index + 1);
  } catch {
    if (game === current) fail('No se pudo cargar la canción. Revisa tu conexión e intenta otra vez.');
  }
}

function setGuessing(on) {
  $('guess').querySelectorAll('input, button').forEach(el => { el.disabled = !on; });
}

$('play').addEventListener('click', async () => {
  $('play').disabled = true;
  const current = round;
  current.sound = await play(current.clip, current.duration, () => finish('iceberg'));
  scene.time = current.sound.time;
  $('play').hidden = true;
  $('clock').hidden = false;
  $('round-note').textContent = '';
  setGuessing(true);
  $('guess-title').focus();
  tick(current);
});

function tick(current) {
  if (round !== current) return;
  $('clock').textContent = `${Math.ceil(current.duration - current.sound.time())} s`;
  requestAnimationFrame(() => tick(current));
}

$('guess').addEventListener('submit', event => {
  event.preventDefault();
  if (!round?.sound) return;
  finish(isCorrect(round.song, $('guess-title').value, $('guess-artist').value) ? 'win' : 'shark');
});

function finish(ending) {
  if (!round) return;
  const { song, sound, duration } = round;
  const stoppedAt = ending === 'iceberg' ? duration : sound.time();
  round = null;
  sound.stop();
  scene.time = () => stoppedAt;
  endWith(ending);
  setGuessing(false);
  $('clock').hidden = true;

  let points = 0;
  if (ending === 'win') {
    points = pointsFor({ remaining: duration - stoppedAt, duration, streak: game.streak, multiplier: game.level.multiplier });
    game.score += points;
    game.streak++;
  } else game.streak = 0;
  updateHud();

  $('result-head').textContent = { win: '¡Le atinaste!', iceberg: 'Chocaste con el iceberg', shark: 'Te comió el tiburón' }[ending];
  $('result-song').textContent = `${song.title}, de ${song.artist}`;
  $('result-points').textContent = `+${points} puntos`;
  $('result-link').href = song.link;
  $('next').textContent = game.index + 1 < game.songs.length ? 'Siguiente canción' : 'Ver resultado';
  setTimeout(() => { show('result'); $('next').focus(); }, ENDING_MS);
}

$('next').addEventListener('click', async () => {
  game.index++;
  if (game.index < game.songs.length) return prepareRound();
  const entry = { name: game.name, level: game.level.label, score: game.score, at: Date.now() };
  const rows = await leaderboard.add(entry);
  menu();
  board(rows, entry);
});

function board(rows, mine) {
  $('board-head').textContent = mine ? `Terminaste con ${mine.score} puntos` : 'Leaderboard';
  $('board').tBodies[0].replaceChildren(...rows.map((row, i) => {
    const tr = document.createElement('tr');
    if (mine && row.at === mine.at) tr.className = 'mine';
    tr.append(...[i + 1, row.name, row.level, row.score].map(value => {
      const td = document.createElement('td');
      td.textContent = value;
      return td;
    }));
    return tr;
  }));
  $('board').hidden = !rows.length;
  $('board-empty').hidden = rows.length > 0;
  show('board');
}

$('start').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('name').value.trim();
  if (!name) return;
  const level = LEVELS[new FormData(event.target).get('level')];
  const button = event.submitter;
  if (button) button.disabled = true;
  try {
    const songs = await pickSongs(SONGS_PER_GAME);
    game = { name, level, songs, clips: [], index: 0, score: 0, streak: 0 };
    prepareRound();
  } catch {
    fail('No se pudo cargar la lista de canciones. Intenta otra vez.');
  } finally {
    if (button) button.disabled = false;
  }
});
$('show-board').addEventListener('click', async () => board(await leaderboard.getTop()));
$('again').addEventListener('click', menu);
$('retry').addEventListener('click', menu);
menu();
