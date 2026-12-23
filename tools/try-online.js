// Juega una partida entre dos jugadores por los servicios reales: node tools/try-online.js
import { createRoom, joinRoom } from '../js/room.js';
import { BROKERS } from '../js/relay.js';

// Con un nombre (shiftr, emqx, hivemq) prueba solo ese servicio.
const only = process.argv[2];
if (only) BROKERS.splice(0, BROKERS.length, ...BROKERS.filter(b => b.name === only));

const bot = points => {
  const me = { log: [], room: null };
  me.receive = m => {
    me.log.push(m.type);
    if (m.type === 'round') setTimeout(() => me.room.ready(m.index), 50);
    if (m.type === 'go') setTimeout(() => me.room.result({ index: m.index, points, ending: 'win' }), 50);
    if (m.type === 'end') me.done?.(m.players.map(p => `${p.name} ${p.score}`));
  };
  me.end = new Promise(resolve => { me.done = resolve; });
  return me;
};
const began = Date.now(), at = () => `${((Date.now() - began) / 1000).toFixed(1)} s`;
const ana = bot(100), beto = bot(200);
ana.room = await createRoom('Ana', ana.receive);
console.log(at(), 'creada', ana.room.code);
beto.room = await joinRoom(ana.room.code, 'Beto', beto.receive);
console.log(at(), 'entró Beto');
ana.room.start([1, 2]);
console.log(at(), await Promise.all([ana.end, beto.end]));
console.log('avisos a Beto:', beto.log.filter(t => t !== 'players').join(' '));
ana.room.leave();
await new Promise(r => setTimeout(r, 1500));
console.log(at(), 'aviso de cierre:', beto.log.at(-1));
await joinRoom('ZZZZZ', 'Caro', () => {}).catch(e => console.log(at(), 'código falso:', e.message));
await joinRoom(ana.room.code, 'Caro', () => {}).catch(e => console.log(at(), 'partida cerrada:', e.message));
process.exit();
