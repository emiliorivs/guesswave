// Cliente mínimo de MQTT 3.1.1 por WebSocket: publicar, suscribirse y reconectarse solo.
// Se usan tres servicios públicos y gratuitos a la vez; basta con que uno funcione.
// shiftr.io va por el puerto normal (443), porque algunas redes de celular bloquean los otros.
// Su usuario y clave, public/public, son los que publica para que cualquiera lo use.
export const BROKERS = [
  { name: 'shiftr', url: 'wss://public.cloud.shiftr.io', user: 'public', pass: 'public' },
  { name: 'emqx', url: 'wss://broker.emqx.io:8084/mqtt' },
  { name: 'hivemq', url: 'wss://broker.hivemq.com:8884/mqtt' },
];
const CHECK = 5000, STALE = 13000, RETRY = 1500;

const encoder = new TextEncoder(), decoder = new TextDecoder();
// Sin crypto.randomUUID, que falta en iPhones viejos.
export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), n => n.toString(16).padStart(2, '0')).join('');
const text = value => {
  const bytes = encoder.encode(value);
  return [bytes.length >> 8, bytes.length & 255, ...bytes];
};

export function packet(header, body) {
  const size = [];
  let n = body.length;
  do {
    const byte = n % 128;
    n = Math.floor(n / 128);
    size.push(n ? byte | 128 : byte);
  } while (n);
  return new Uint8Array([header, ...size, ...body]);
}
export const publishPacket = (topic, payload, retain = false) =>
  packet(0x30 | (retain ? 1 : 0), [...text(topic), ...encoder.encode(payload)]);

// Junta los trozos que llegan y entrega paquetes completos: { type, topic, payload, body }.
export function reader(onPacket) {
  let buffer = new Uint8Array(0);
  return chunk => {
    const joined = new Uint8Array(buffer.length + chunk.length);
    joined.set(buffer);
    joined.set(chunk, buffer.length);
    buffer = joined;
    for (;;) {
      let size = 0, shift = 1, at = 1, byte;
      do {
        if (at >= buffer.length) return;
        byte = buffer[at++];
        size += (byte & 127) * shift;
        shift *= 128;
      } while (byte & 128);
      if (buffer.length < at + size) return;
      const header = buffer[0], body = buffer.slice(at, at + size);
      buffer = buffer.slice(at + size);
      const type = header >> 4;
      if (type !== 3) { onPacket({ type, body }); continue; }
      const topicEnd = 2 + (body[0] << 8 | body[1]), start = topicEnd + (header & 6 ? 2 : 0);
      onPacket({ type, topic: decoder.decode(body.slice(2, topicEnd)), payload: decoder.decode(body.slice(start)) });
    }
  };
}

class Link {
  up = false;
  status = 'sin respuesta';
  #closed = false;
  #socket = null;
  #heard = 0;
  #retry = null;

  constructor(broker, owner) {
    this.broker = broker;
    this.owner = owner;
    this.#open();
    this.timer = setInterval(() => this.#check(), CHECK);
  }

  #open() {
    if (this.#closed) return;
    clearTimeout(this.#retry);
    this.#heard = Date.now();
    let socket;
    try { socket = new WebSocket(this.broker.url, 'mqtt'); } catch (error) { this.status = error.name; return this.#again(); }
    this.#socket = socket;
    socket.binaryType = 'arraybuffer';
    const read = reader(p => {
      if (p.type === 2) {
        if (p.body[1] !== 0) { this.status = `rechazado ${p.body[1]}`; return socket.close(); }
        // Suscripción a todos los temas, con calidad 0
        socket.send(packet(0x82, [0, 1, ...this.owner.topics.flatMap(t => [...text(t), 0])]));
      } else if (p.type === 9) {
        this.up = true;
        this.status = 'bien';
        this.owner.onUp(this);
      } else if (p.type === 3) this.owner.onPayload(p.topic, p.payload);
    });
    socket.onopen = () => {
      this.status = 'abierto sin respuesta';
      const { user, pass } = this.broker, login = user ? [...text(user), ...text(pass)] : [];
      socket.send(packet(0x10, [...text('MQTT'), 4, user ? 0xc2 : 2, 0, 30, ...text(`gw${randomId()}`), ...login]));
    };
    socket.onmessage = event => { this.#heard = Date.now(); read(new Uint8Array(event.data)); };
    socket.onclose = event => {
      if (this.#socket !== socket) return;
      if (!this.status.startsWith('rechazado')) this.status = `cerrado ${event.code}`;
      this.#again();
    };
    socket.onerror = () => {};
  }

  #again() {
    this.up = false;
    this.#socket = null;
    if (!this.#closed) this.#retry = setTimeout(() => this.#open(), RETRY);
  }

  // Un celular que vuelve de otra app puede tener la conexión muerta sin que avise.
  #check() {
    const socket = this.#socket;
    if (!socket) return;
    if (Date.now() - this.#heard > STALE) {
      this.#socket = null;
      this.up = false;
      socket.close();
      this.#open();
    } else if (this.up) socket.send(packet(0xc0, []));
  }

  send(bytes) { if (this.up && this.#socket?.readyState === 1) this.#socket.send(bytes); }

  close() {
    this.#closed = true;
    clearInterval(this.timer);
    clearTimeout(this.#retry);
    this.up = false;
    this.#socket?.close();
  }
}

export class Relay {
  #retained = new Map();
  #ready;

  constructor(topics, onMessage, brokers = BROKERS) {
    this.topics = topics;
    this.onMessage = onMessage;
    this.ready = new Promise(resolve => { this.#ready = resolve; });
    this.links = brokers.map(broker => new Link(broker, this));
  }

  onUp(link) {
    for (const [topic, payload] of this.#retained) link.send(publishPacket(topic, payload, true));
    this.#ready();
  }

  onPayload(topic, payload) {
    let message;
    try { message = JSON.parse(payload); } catch { return; } // cualquiera puede escribir en un servicio público
    if (message && typeof message === 'object') this.onMessage(topic, message);
  }

  send(topic, message) {
    const bytes = publishPacket(topic, JSON.stringify(message));
    this.links.forEach(link => link.send(bytes));
  }

  // El servicio guarda el último aviso y se lo da a quien llegue después. null lo borra.
  retain(topic, message) {
    const payload = message === null ? '' : JSON.stringify(message);
    if (message === null) this.#retained.delete(topic);
    else this.#retained.set(topic, payload);
    this.links.forEach(link => link.send(publishPacket(topic, payload, true)));
  }

  // Para saber qué falló en el aparato de otra persona.
  get report() { return this.links.map(link => `${link.broker.name}: ${link.status}`).join(' · '); }

  close() { this.links.forEach(link => link.close()); }
}
