// Une a los jugadores de una partida. Quien la crea hace de servidor (host.js) y los mensajes
// viajan por relay.js. Como un mensaje se puede perder, los avisos importantes se repiten.
import { Host } from './host.js';
import { Relay, randomId } from './relay.js';

const ROOT = 'guesswave/2/';
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // sin vocales, para no formar palabras
const CODE_LENGTH = 5;
const BEAT = 2500, SILENCE = 60000; // un minuto, por si alguien cambia de app un momento
const CONNECT = 20000, FIND = 6000, AWAY = 90000, OLD = 3 * 60 * 60 * 1000;

export const cleanCode = text => text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(CODE_LENGTH)), n => LETTERS[n % LETTERS.length]).join('');
const topicsOf = code => ({ toHost: `${ROOT}${code}/host`, toAll: `${ROOT}${code}/all`, room: `${ROOT}${code}/room` });

const connected = relay => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(Object.assign(new Error('network'), { detail: relay.report })), CONNECT);
  relay.ready.then(() => { clearTimeout(timer); resolve(); });
});

// Repite tick, y avisa si el navegador estuvo dormido para no culpar a los demás del silencio.
function heartbeat(tick, onWake) {
  let last = Date.now();
  const timer = setInterval(() => {
    const now = Date.now();
    if (now - last > BEAT * 4) onWake(now);
    last = now;
    tick(now);
  }, BEAT);
  return () => clearInterval(timer);
}

// onMessage recibe: players, round, go, end y closed.
export async function createRoom(name, onMessage, artist = null) {
  const code = newCode(), topics = topicsOf(code);
  const guests = new Map(); // id → última vez que se supo de él
  let seq = 0, stages = [], players = null;
  const relay = new Relay([topics.toHost], (topic, message) => receive(message));
  const tell = message => relay.send(topics.toAll, message);

  const host = new Host(message => {
    const numbered = { ...message, seq: ++seq };
    if (message.type === 'players') players = numbered;
    else if (message.type === 'go') stages.push(numbered);
    else stages = [numbered]; // round y end empiezan una etapa nueva
    tell(numbered);
    queueMicrotask(() => onMessage(message));
  });
  host.artist = artist;

  function receive({ type, from, ...data }) {
    if (typeof from !== 'string' || from.length > 40 || from === 'host') return;
    if (type === 'hello') {
      if (!guests.has(from)) {
        const refused = host.add(from, data.name);
        if (refused) return tell({ type: 'refused', to: from, reason: refused });
      }
      guests.set(from, Date.now());
      return tell({ type: 'welcome', to: from, players });
    }
    if (!guests.has(from)) return;
    guests.set(from, Date.now());
    if (type === 'bye') drop(from);
    for (const report of type === 'state' && Array.isArray(data.reports) ? data.reports.slice(0, 2) : []) {
      if (report?.type === 'ready') host.ready(from, report.index);
      else if (report?.type === 'result') host.result(from, report);
    }
  }
  function drop(id) { if (guests.delete(id)) host.remove(id); }

  try { await connected(relay); } catch (error) { relay.close(); throw error; }
  relay.retain(topics.room, { open: Date.now() });
  const stop = heartbeat(now => {
    for (const [id, seen] of guests) if (now - seen > SILENCE) drop(id);
    tell({ type: 'beat', stages, players });
  }, now => { for (const id of guests.keys()) guests.set(id, now); });

  host.add('host', name);
  return {
    code, me: 'host', isHost: true,
    start: songIds => host.start(songIds),
    ready: index => host.ready('host', index),
    result: data => host.result('host', data),
    leave() {
      stop();
      host.close();
      tell({ type: 'closed' });
      relay.retain(topics.room, null);
      relay.close();
    },
  };
}

// onWaiting avisa que la partida existe pero quien la creó no contesta todavía.
export async function joinRoom(code, name, onMessage, onWaiting = () => {}) {
  const me = randomId(), topics = topicsOf(code);
  let seen = Date.now(), newest = 0, exists = false, answer = null, over = false, stop = () => {};
  let reports = []; // lo último que hizo este jugador; se repite por si se perdió
  const done = new Set(); // etapas ya entregadas

  const relay = new Relay([topics.toAll, topics.room], (topic, message) => {
    if (topic === topics.room) {
      if (Date.now() - message.open < OLD) exists = true;
      return;
    }
    if (over || (message.to && message.to !== me)) return;
    seen = Date.now();
    exists = true;
    if (message.type === 'welcome' || message.type === 'refused') return answer?.(message);
    if (answer) return; // todavía no entra
    if (message.type === 'closed') return finish();
    if (message.type === 'beat') {
      if (Array.isArray(message.stages)) message.stages.forEach(deliver);
      if (message.players) deliver(message.players);
    } else deliver(message);
  });
  const say = message => relay.send(topics.toHost, { ...message, from: me });

  // Cada mensaje llega varias veces (dos servicios y las repeticiones): solo cuenta la primera.
  function deliver(message) {
    if (!Number.isInteger(message?.seq)) return;
    if (message.type === 'players') {
      if (message.seq <= newest) return;
    } else if (done.has(message.seq)) return;
    else done.add(message.seq);
    newest = Math.max(newest, message.seq);
    if (message.type === 'round') reports = [];
    onMessage(message);
  }
  function finish() {
    if (over) return;
    leave(false);
    onMessage({ type: 'closed' });
  }
  function leave(polite = true) {
    over = true;
    stop();
    if (polite) say({ type: 'bye' });
    relay.close();
  }

  let welcome;
  try {
    await connected(relay);
    welcome = await new Promise((resolve, reject) => {
      const began = Date.now();
      const knock = () => {
        const waited = Date.now() - began;
        if (!exists && waited > FIND) return end(reject, new Error('missing'));
        if (waited > AWAY) return end(reject, new Error('away'));
        if (exists && waited > FIND) onWaiting();
        say({ type: 'hello', name });
      };
      const timer = setInterval(knock, 1500);
      const end = (settle, value) => { clearInterval(timer); answer = null; settle(value); };
      answer = message => (message.type === 'welcome' ? end(resolve, message) : end(reject, new Error(message.reason)));
      knock();
    });
  } catch (error) {
    leave();
    throw error;
  }

  stop = heartbeat(now => {
    if (now - seen > SILENCE) return finish();
    say({ type: 'state', reports });
  }, now => { seen = now; });
  queueMicrotask(() => deliver(welcome.players));
  const report = message => {
    reports = [...reports, message].slice(-2);
    say({ type: 'state', reports });
  };
  return {
    code, me, isHost: false,
    ready: index => report({ type: 'ready', index }),
    result: data => report({ type: 'result', ...data }),
    leave,
  };
}
