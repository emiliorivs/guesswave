// Reglas de una partida en línea. Corre solo en el navegador de quien la crea.
// No sabe nada de la red: recibe avisos de los jugadores y emite mensajes para todos.
import { SCORE, SECONDS_PER_SONG } from './config.js';

export const MAX_PLAYERS = 5; // contando a quien crea la partida
export const COUNTDOWN = 3;
const TOP = SCORE.base + SCORE.speed + SCORE.streakMax;
const WAIT = {
  load: 25, // a quien tarda más en cargar ya no se le espera
  play: COUNTDOWN + SECONDS_PER_SONG + 6,
  rest: 6, // pausa para ver el marcador
};

export class Host {
  #players = new Map();
  #timer = null;
  #songIds = [];
  #index = -1;
  artist = null; // { id, name } en "¿Who Knows More Ball?"
  state = 'lobby'; // lobby, loading, playing, resting, over

  constructor(emit, { set = (f, s) => setTimeout(f, s * 1000), clear = timer => clearTimeout(timer) } = {}) {
    this.emit = emit;
    this.set = set;
    this.clear = clear;
  }

  get players() {
    return [...this.#players.values()].map(p => ({ ...p })).sort((a, b) => b.score - a.score);
  }

  // Devuelve null si entró, o el motivo por el que no.
  add(id, name) {
    if (this.state !== 'lobby' && this.state !== 'over') return 'playing';
    if (this.#players.size >= MAX_PLAYERS) return 'full';
    const clean = String(name ?? '').trim().slice(0, 16) || 'Jugador';
    this.#players.set(id, { id, name: clean, score: 0, points: 0, ready: false, ending: null });
    this.#share();
    return null;
  }

  remove(id) {
    if (!this.#players.delete(id)) return;
    this.#share();
    this.#advance();
  }

  start(songIds) {
    if (this.state !== 'lobby' && this.state !== 'over') return;
    this.#songIds = songIds;
    this.#index = -1;
    for (const p of this.#players.values()) p.score = 0;
    this.#next();
  }

  ready(id, index) {
    const p = this.#players.get(id);
    if (!p || this.state !== 'loading' || index !== this.#index) return;
    p.ready = true;
    this.#advance();
  }

  result(id, { index, points, ending } = {}) {
    const p = this.#players.get(id);
    if (!p || this.state !== 'playing' || index !== this.#index || p.ending) return;
    p.ending = ['win', 'shark'].includes(ending) ? ending : 'iceberg';
    p.points = p.ending === 'win' ? Math.max(0, Math.min(TOP, Math.round(Number(points)) || 0)) : 0;
    p.score += p.points;
    this.#share();
    this.#advance();
  }

  close() { this.clear(this.#timer); }

  #share() { this.emit({ type: 'players', players: this.players, artist: this.artist }); }

  #wait(seconds, then) {
    this.clear(this.#timer);
    this.#timer = this.set(then, seconds);
  }

  // Pasa a la siguiente etapa cuando ya no falta nadie.
  #advance() {
    const all = [...this.#players.values()];
    if (this.state === 'loading' && all.every(p => p.ready)) this.#go();
    else if (this.state === 'playing' && all.every(p => p.ending)) this.#rest();
  }

  #next() {
    this.#index++;
    if (this.#index >= this.#songIds.length) {
      this.state = 'over';
      this.emit({ type: 'end', players: this.players });
      return;
    }
    this.state = 'loading';
    for (const p of this.#players.values()) Object.assign(p, { ready: false, ending: null, points: 0 });
    this.#wait(WAIT.load, () => this.#go());
    this.emit({ type: 'round', index: this.#index, songIds: this.#songIds, artist: this.artist, players: this.players });
  }

  #go() {
    this.state = 'playing';
    this.#wait(WAIT.play, () => this.#rest());
    this.emit({ type: 'go', index: this.#index });
  }

  #rest() {
    this.state = 'resting';
    for (const p of this.#players.values()) p.ending ??= 'iceberg';
    this.#wait(WAIT.rest, () => this.#next());
    this.#share();
  }
}
