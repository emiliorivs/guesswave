// Conecta los navegadores entre sí (WebRTC). El servicio gratuito de PeerJS solo los presenta:
// los mensajes del juego van directo entre jugadores, y quien crea la partida hace de servidor.
import { Host } from './host.js';

const PREFIX = 'guesswave-1-';
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // sin vocales, para no formar palabras
const CODE_LENGTH = 5;
const PING = 3000, SILENCE = 20000, CONNECT = 15000;

export const cleanCode = text => text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(CODE_LENGTH)), n => LETTERS[n % LETTERS.length]).join('');

let library;
const loadLibrary = () => (library ??= new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = 'vendor/peerjs.min.js';
  script.onload = resolve;
  script.onerror = () => { library = null; script.remove(); reject(new Error('network')); };
  document.head.append(script);
}));

const opened = peer => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('network')), CONNECT);
  peer.once('open', () => { clearTimeout(timer); resolve(); });
  peer.once('error', error => { clearTimeout(timer); reject(error); });
});

// onMessage recibe: players, round, go, end y closed.
export async function createRoom(name, onMessage) {
  await loadLibrary();
  let peer, code;
  for (let tries = 0; ; tries++) {
    code = newCode();
    peer = new window.Peer(PREFIX + code);
    try { await opened(peer); break; } catch (error) {
      peer.destroy();
      if (error.type !== 'unavailable-id' || tries > 3) throw new Error('network');
    }
  }

  const guests = new Map(); // id → { conn, seen }
  const send = (conn, message) => { if (conn.open) conn.send(message); };
  const host = new Host(message => {
    for (const { conn } of guests.values()) send(conn, message);
    queueMicrotask(() => onMessage(message));
  });
  const drop = id => {
    const guest = guests.get(id);
    if (!guest) return;
    guests.delete(id);
    guest.conn.close();
    host.remove(id);
  };

  peer.on('connection', conn => {
    const id = conn.connectionId;
    conn.on('data', message => {
      const guest = guests.get(id);
      if (guest) guest.seen = Date.now();
      if (message?.type === 'hello' && !guest) {
        guests.set(id, { conn, seen: Date.now() });
        send(conn, { type: 'welcome', id });
        const refused = host.add(id, message.name);
        if (!refused) return;
        guests.delete(id);
        send(conn, { type: 'refused', reason: refused });
        setTimeout(() => conn.close(), 1000);
      } else if (guest && message?.type === 'ready') host.ready(id, message.index);
      else if (guest && message?.type === 'result') host.result(id, message);
    });
    conn.on('close', () => drop(id));
    conn.on('error', () => drop(id));
  });
  // Si se corta el servicio que presenta, la partida sigue; se reconecta para que entren más.
  peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000); });
  peer.on('error', () => {});
  const beat = setInterval(() => {
    for (const [id, { conn, seen }] of guests) {
      if (Date.now() - seen > SILENCE) drop(id);
      else send(conn, { type: 'ping' });
    }
  }, PING);

  host.add('host', name);
  return {
    code, me: 'host', isHost: true,
    start: songIds => host.start(songIds),
    ready: index => host.ready('host', index),
    result: data => host.result('host', data),
    leave() { clearInterval(beat); host.close(); peer.destroy(); },
  };
}

export async function joinRoom(code, name, onMessage) {
  await loadLibrary();
  const peer = new window.Peer();
  try {
    await opened(peer);
    const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
    let me, beat, seen = Date.now(), over = false;
    const send = message => { if (conn.open) conn.send(message); };
    const finish = () => {
      if (over) return;
      over = true;
      clearInterval(beat);
      peer.destroy();
      onMessage({ type: 'closed' });
    };
    const early = [];
    let joined = false;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('network')), CONNECT);
      const no = reason => { clearTimeout(timer); reject(new Error(reason)); };
      peer.on('error', error => no(error.type === 'peer-unavailable' ? 'missing' : 'network'));
      conn.on('open', () => send({ type: 'hello', name }));
      conn.on('close', () => (joined ? finish() : no('network')));
      conn.on('data', message => {
        seen = Date.now();
        if (message?.type === 'welcome') me = message.id;
        else if (message?.type === 'refused') no(message.reason);
        else if (message?.type === 'ping') send({ type: 'pong' });
        else if (joined) onMessage(message);
        else { // el primer aviso con jugadores confirma que entramos
          early.push(message);
          clearTimeout(timer);
          resolve();
        }
      });
    });
    joined = true;
    beat = setInterval(() => { if (Date.now() - seen > SILENCE) finish(); }, PING);
    queueMicrotask(() => early.forEach(onMessage));
    return {
      code, me, isHost: false,
      ready: index => send({ type: 'ready', index }),
      result: data => send({ type: 'result', ...data }),
      leave() { over = true; clearInterval(beat); peer.destroy(); },
    };
  } catch (error) {
    peer.destroy();
    throw ['missing', 'playing', 'full'].includes(error.message) ? error : new Error('network');
  }
}
