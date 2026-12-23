import { SECONDS_PER_SONG, PUBLIC_URL } from './config.js';
import { pickSongs, loadClip, play, unlock, asleep } from './audio.js';
import { picker, loadCatalog, searchOnly, enable } from './picker.js';
import { BALL, LEVELS, loadArtists, findArtist, chosenArtist, verdict } from './ball.js';
import './volume.js';
import { pointsFor } from './score.js';
import { countUp, stopCount } from './count.js';
import { scene, endWith } from './scene.js';
import { COUNTDOWN } from './host.js';
import { createRoom, joinRoom, cleanCode } from './room.js';
import * as leaderboard from './leaderboard.js';

const $ = id => document.getElementById(id);
const ENDING_MS = 1600;
let game = null;   // partida: { name, artist (o null), songs, clips, results, index, score, streak }
let room = null;   // partida en línea, o null si juega solo
let players = [];  // marcador de la partida en línea
let roomArtist = null; // { id, name } si la partida en línea es de un solo artista
let round = null;  // canción actual: { song, duration, sound }

function show(view) {
  document.body.dataset.screen = view;
  delete document.body.dataset.ending;
  document.querySelectorAll('#panel [data-view]').forEach(el => { el.hidden = el.dataset.view !== view; });
}

function resetScene(duration = SECONDS_PER_SONG) {
  Object.assign(scene, { duration, time: () => 0, ending: null });
}

function menu() {
  room?.leave();
  room = null;
  stopRound();
  game = null;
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
    game.clips[index] = loadClip(song.previewUrl).catch(() => loadClip(song.previewUrl)); // un segundo intento
    game.clips[index].catch(() => {}); // el error se atiende al llegar a la canción
  }
  return game.clips[index];
}

function updateHud(score = game.score) {
  $('hud').hidden = false;
  $('hud-song').textContent = game.artist ? `Ronda ${game.index + 1}: ${LEVELS[game.index]}`
    : `Canción ${game.index + 1} de ${game.songs.length}`;
  $('hud-dots').replaceChildren(...game.songs.map((_, i) => {
    const dot = document.createElement('i');
    dot.className = game.results[i] ?? (i === game.index ? 'now' : '');
    return dot;
  }));
  $('hud-streak').textContent = game.streak > 1 ? `Racha ${game.streak}` : '';
  $('hud-score').textContent = `${score} pts`;
}

function newGame(name, artist = null, songs = []) {
  return { name, artist, songs, clips: [], results: [], index: 0, score: 0, streak: 0, go: -1 };
}

function stopRound() {
  stopCount();
  round?.sound?.stop();
  round = null;
}

async function prepareRound() {
  const current = game, { index } = current;
  const stale = () => game !== current || current.index !== index;
  stopRound();
  $('clock').hidden = true;
  resetScene();
  updateHud();
  delete document.body.dataset.typing;
  searchOnly(game.artist);
  enable(false);
  $('search').value = '';
  $('play').hidden = Boolean(room);
  $('play').disabled = true;
  $('round-note').textContent = 'Cargando canción…';
  show('round');
  try {
    const clip = await clipFor(index);
    if (stale()) return;
    const duration = Math.min(SECONDS_PER_SONG, clip.buffer.duration);
    round = { song: current.songs[index], clip, duration, sound: null };
    resetScene(duration);
    clipFor(index + 1);
    if (room) {
      $('round-note').textContent = 'Esperando a que carguen todos…';
      room.ready(index);
      if (current.go === index) countdown();
      return;
    }
    $('round-note').textContent = '';
    $('play').disabled = false;
    $('play').focus();
  } catch {
    if (!stale()) fail('No se pudo cargar la canción. Revisa tu conexión e intenta otra vez.');
  }
}

async function startRound() {
  const current = round;
  if (!current || current.sound) return;
  $('play').disabled = true; // la canción suena una sola vez, sin pausa
  setTimeout(() => {
    if (round === current && !current.sound && asleep()) $('round-note').textContent = 'Toca la pantalla para activar el sonido.';
  }, 600);
  const sound = await play(current.clip, current.duration, () => { if (round === current) finish('iceberg'); });
  if (round !== current) return sound.stop();
  current.sound = sound;
  scene.time = sound.time;
  $('play').hidden = true;
  $('clock').hidden = false;
  $('round-note').textContent = '';
  enable(true);
  tick(current);
  // En celular no se abre el teclado al empezar, para no tapar la ola.
  if (matchMedia('(pointer: fine)').matches) $('search').focus();
}
$('play').addEventListener('click', startRound);

function countdown() {
  const current = round;
  $('round-note').textContent = '¡Prepárate!';
  $('clock').hidden = false;
  const step = left => {
    if (round !== current) return;
    if (!left) return startRound();
    $('clock').textContent = left;
    setTimeout(step, 1000, left - 1);
  };
  step(COUNTDOWN);
}

function tick(current) {
  if (round !== current) return;
  const left = `${Math.ceil(current.duration - current.sound.time())} s`;
  if ($('clock').textContent !== left) $('clock').textContent = left; // solo cuando cambia el segundo
  requestAnimationFrame(() => tick(current));
}

picker.onPick = choice => {
  if (round?.sound) finish(choice.id === round.song.id ? 'win' : 'shark');
};

// Al responder, la escena vuelve a su tamaño para ver el final y el buscador se desvanece donde estaba.
function leaveSearch() {
  const bar = $('searchbar'), from = bar.getBoundingClientRect().top;
  delete document.body.dataset.typing;
  document.body.dataset.ending = '';
  const moved = from - bar.getBoundingClientRect().top;
  bar.animate([{ opacity: 1, translate: `0 ${moved}px` }, { opacity: 0, translate: `0 ${moved}px` }], { duration: 300, easing: 'ease-out' });
}

function finish(ending) {
  if (!round) return;
  const { song, sound, duration } = round, current = game, { index } = current;
  const stoppedAt = ending === 'iceberg' ? duration : sound.time();
  round = null;
  sound.stop();
  scene.time = () => stoppedAt;
  endWith(ending);
  enable(false);
  leaveSearch();
  $('clock').hidden = true;
  game.results[game.index] = ending === 'win' ? 'won' : 'lost';

  let points = 0;
  if (ending === 'win') {
    points = pointsFor({ remaining: duration - stoppedAt, duration, streak: game.streak });
    game.score += points;
    game.streak++;
  } else game.streak = 0;
  const before = game.score - points;
  updateHud(before); // el marcador sube junto con el conteo

  $('result-head').textContent = { win: '¡Le atinaste!', iceberg: 'Chocaste con el iceberg', shark: 'Te comió el tiburón' }[ending];
  $('result-song').textContent = `${song.title}, de ${song.artist}`;
  $('result-points').textContent = '+0 puntos';
  $('result-link').href = song.link;
  $('result-cover').hidden = !song.cover;
  if (song.cover) $('result-cover').src = song.cover;
  $('next').hidden = $('result-link').hidden = Boolean(room);
  $('result-room').hidden = !room;
  room?.result({ index, points, ending });
  $('next').textContent = game.index + 1 < game.songs.length ? 'Siguiente canción' : 'Ver resultado';
  setTimeout(() => {
    if (game !== current || current.index !== index) return;
    show('result');
    if (!room) $('next').focus({ preventScroll: true });
    countUp($('result-points'), points, n => {
      $('result-points').textContent = `+${n} puntos`;
      $('hud-score').textContent = `${before + n} pts`;
    });
  }, ENDING_MS);
}

$('next').addEventListener('click', async () => {
  game.index++;
  if (game.index < game.songs.length) return prepareRound();
  if (game.artist) return ballEnd();
  const entry = { name: game.name, score: game.score, at: Date.now() };
  const rows = await leaderboard.add(entry);
  menu();
  board(rows, entry);
});

// Final de "¿Who Knows More Ball?" jugando solo: gana quien acierta más de la mitad.
function ballEnd() {
  const { name, artist, results, songs, score } = game;
  const hits = results.filter(r => r === 'won').length;
  stopRound();
  resetScene();
  players = [];
  renderStandings();
  $('podium-head').textContent = verdict([name], hits > songs.length / 2);
  $('podium-note').textContent = `Acertaste ${hits} de ${songs.length} canciones de ${artist.name} y sumaste ${score} puntos.`;
  $('rematch').textContent = 'Jugar otra vez';
  $('rematch').hidden = false;
  show('podium');
  $('rematch').focus();
}

function board(rows, mine) {
  $('board-head').textContent = 'Leaderboard';
  $('board').tBodies[0].replaceChildren(...rows.map((row, i) => {
    const tr = document.createElement('tr');
    if (mine && row.at === mine.at) tr.className = 'mine';
    tr.append(...[i + 1, row.name, row.score].map(value => {
      const td = document.createElement('td');
      td.textContent = value;
      return td;
    }));
    return tr;
  }));
  $('board').hidden = !rows.length;
  $('board-empty').hidden = rows.length > 0;
  show('board');
  if (!mine) return;
  const total = document.createElement('span');
  total.textContent = mine.score;
  $('board-head').replaceChildren('Terminaste con ', total, ' puntos');
  total.style.minWidth = `${total.offsetWidth}px`; // para que el texto no se mueva al contar
  countUp(total, mine.score, n => { total.textContent = n; });
}

// ---- Partida en línea ----

function renderStandings() {
  const status = p => ({ win: `+${p.points}`, shark: 'tiburón', iceberg: 'iceberg' })[p.ending] ?? '';
  for (const list of document.querySelectorAll('.standings')) {
    list.replaceChildren(...players.map(p => {
      const li = document.createElement('li');
      if (p.id === room?.me) li.className = 'mine';
      li.append(...[p.id === room?.me ? `${p.name} (tú)` : p.name, game ? status(p) : '', game ? `${p.score} pts` : ''].map(text => {
        const span = document.createElement('span');
        span.textContent = text;
        return span;
      }));
      return li;
    }));
  }
}

function updateLobby() {
  $('lobby-mode').hidden = !roomArtist;
  $('lobby-mode').textContent = roomArtist ? `${BALL} Canciones de ${roomArtist.name}.` : '';
  $('begin').hidden = !room.isHost;
  $('begin').disabled = players.length < 2;
  $('lobby-note').textContent = !room.isHost ? 'Ya estás dentro. Empieza cuando quien creó la partida quiera.'
    : players.length < 2 ? 'Manda la invitación y espera a que entre alguien.' : 'Ya pueden empezar.';
}

const onMessage = {
  players(message) {
    const before = players;
    players = message.players;
    roomArtist = message.artist ?? null;
    renderStandings();
    if (!game) return updateLobby();
    const news = players.find(p => p.id !== room.me && p.ending && !before.find(b => b.id === p.id)?.ending);
    if (news && round?.sound) $('round-note').textContent = `${news.name} ya respondió.`;
    $('result-note').textContent = players.every(p => p.ending)
      ? (game.index + 1 < game.songs.length ? 'Ya viene la siguiente canción…' : 'Contando los puntos…')
      : 'Esperando a que respondan los demás…';
  },
  async round(message) {
    if (message.index === 0) {
      game = newGame(players.find(p => p.id === room.me)?.name);
      game.loading = message.artist
        ? findArtist(message.artist.id).then(async artist => [await pickSongs({ ids: message.songIds, artist }), artist])
        : Promise.all([pickSongs({ ids: message.songIds }), loadCatalog()]);
    }
    const current = game;
    players = message.players;
    renderStandings();
    try {
      const [songs, artist] = await current.loading;
      Object.assign(current, { songs, artist: artist ?? null });
    } catch {
      if (game === current) fail('No se pudieron cargar las canciones. Recarga la página e intenta otra vez.');
      return;
    }
    if (game !== current) return;
    current.index = message.index;
    await prepareRound();
  },
  go(message) {
    if (!game) return;
    game.go = message.index;
    if (round && !round.sound && game.index === message.index) countdown();
  },
  end(message) {
    stopRound();
    players = message.players;
    renderStandings();
    const best = players[0].score, winners = players.filter(p => p.score === best);
    const won = winners.some(p => p.id === room.me);
    $('podium-head').textContent = roomArtist ? verdict(winners.map(p => p.name), best > 0)
      : winners.length > 1 ? 'Empate' : won ? '¡Ganaste!' : `Ganó ${winners[0].name}`;
    $('podium-note').textContent = room.isHost ? '' : 'Si quien creó la partida pide revancha, empieza sola.';
    $('rematch').textContent = 'Revancha';
    $('rematch').hidden = !room.isHost;
    resetScene();
    show('podium');
    const mine = players.find(p => p.id === room.me);
    if (mine && !roomArtist) leaderboard.add({ name: mine.name, score: mine.score, at: Date.now() });
  },
  closed() { fail('Se perdió la conexión con la partida. Pide otro código e intenta de nuevo.'); },
};

async function enterRoom(open) {
  let mine = null;
  const early = [];
  const receive = message => {
    if (!mine) early.push(message);
    else if (room === mine) onMessage[message?.type]?.(message);
  };
  show('lobby');
  $('lobby-code').textContent = '…';
  $('lobby-note').textContent = 'Conectando…';
  $('begin').hidden = $('share').hidden = true;
  players = [];
  roomArtist = null;
  $('lobby-mode').hidden = true;
  renderStandings();
  const ticket = (enterRoom.ticket = Symbol('entrada')); // si sale mientras conecta, se descarta
  try {
    const opened = await open(receive, text => { if (enterRoom.ticket === ticket) $('lobby-note').textContent = text; });
    if (enterRoom.ticket !== ticket) return opened.leave();
    room = mine = opened;
    $('lobby-code').textContent = room.code;
    $('share').hidden = false;
    updateLobby();
    early.forEach(receive);
  } catch (error) {
    if (enterRoom.ticket !== ticket) return;
    fail({
      missing: 'No hay ninguna partida con ese código. Revísalo o pide otro.',
      playing: 'Esa partida ya empezó. Entra cuando termine.',
      full: 'Esa partida ya está llena.',
      away: 'Quien creó la partida no contesta. Pídele que abra el juego y vuelve a intentar.',
    }[error.message] ?? 'No se pudo conectar. Recarga la página, o cambia entre wifi y datos, e intenta otra vez.');
    if (!['missing', 'playing', 'full', 'away'].includes(error.message)) {
      const detail = document.createElement('small');
      detail.textContent = `Detalle: ${error.detail ?? `${error.name}: ${error.message}`}`;
      $('error-text').append(detail);
    }
  }
}

async function beginMatch(button) {
  unlock();
  button.disabled = true;
  let songs;
  try {
    songs = await pickSongs({ artist: roomArtist && await findArtist(roomArtist.id) });
  } catch {
    $('lobby-note').textContent = $('podium-note').textContent = 'No se pudo cargar la lista de canciones. Intenta otra vez.';
  } finally { button.disabled = false; }
  if (songs) room?.start(songs.map(s => s.id));
}
$('begin').addEventListener('click', event => beginMatch(event.target));
$('rematch').addEventListener('click', event => (room ? beginMatch(event.target) : playSolo(game.name, game.artist, event.target)));

const canShare = Boolean(navigator.share) && matchMedia('(pointer: coarse)').matches;
$('share').textContent = canShare ? 'Compartir invitación' : 'Copiar invitación';
$('share').addEventListener('click', async () => {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const url = `${local ? PUBLIC_URL : location.origin + location.pathname}?sala=${room.code}`;
  try {
    if (canShare) return await navigator.share({ title: 'Guesswave', text: `Juega Guesswave conmigo. Código: ${room.code}`, url });
    await navigator.clipboard.writeText(url);
    $('lobby-note').textContent = 'Invitación copiada. Pégala en el chat de tu amigo.';
  } catch (error) {
    if (error.name !== 'AbortError') $('lobby-note').textContent = `Manda este link: ${url}`;
  }
});
document.querySelectorAll('.leave').forEach(b => b.addEventListener('click', () => { enterRoom.ticket = null; menu(); }));
addEventListener('pagehide', () => room?.leave());

// ---- Inicio ----

function join() {
  const code = cleanCode($('code').value);
  $('code').value = code;
  const name = $('name').value.trim();
  if (!name) { $('name').value = ''; return $('name').reportValidity(); }
  unlock();
  enterRoom((receive, note) => joinRoom(code, name, receive, () =>
    note('La partida existe. Esperando a que quien la creó regrese al juego…')));
}
$('join').addEventListener('submit', event => { event.preventDefault(); join(); });

$('start').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('name').value.trim(), button = event.submitter, mode = button?.value;
  if (!name) return;
  if (mode === 'join') return join();
  if (mode === 'ball') return show('ball');
  unlock();
  if (mode === 'create') return enterRoom(receive => createRoom(name, receive));
  playSolo(name, null, button);
});

async function playSolo(name, artist, button) {
  unlock();
  if (button) button.disabled = true;
  try {
    const [songs] = await Promise.all([pickSongs({ artist }), artist || loadCatalog()]);
    game = newGame(name, artist, songs);
    prepareRound();
  } catch {
    fail('No se pudo cargar la lista de canciones. Intenta otra vez.');
  } finally {
    if (button) button.disabled = false;
  }
}

$('ball').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('name').value.trim(), button = event.submitter;
  unlock();
  try { await loadArtists(); } catch { return fail('No se pudo cargar la lista de artistas. Intenta otra vez.'); }
  const artist = chosenArtist();
  if (!artist) return;
  if (button?.value === 'create') return enterRoom(receive => createRoom(name, receive, { id: artist.id, name: artist.name }));
  playSolo(name, artist, button);
});
$('ball-back').addEventListener('click', menu);
$('show-board').addEventListener('click', async () => board(await leaderboard.getTop()));

// Quien abre el link de invitación solo pone su nombre y entra.
const invited = cleanCode(new URLSearchParams(location.search).get('sala') ?? '');
if (invited) {
  $('code').value = invited;
  const button = document.createElement('button');
  button.value = 'join';
  button.textContent = `Unirme a la partida ${invited}`;
  $('modes').prepend(button);
  history.replaceState(null, '', location.pathname);
}
loadArtists().catch(() => {});
loadCatalog().catch(() => {}); // se adelanta; si falla, se reintenta al zarpar
$('again').addEventListener('click', menu);
$('retry').addEventListener('click', menu);
menu();
