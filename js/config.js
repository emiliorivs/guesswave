// Todo lo que se ajusta sin tocar la lógica del juego.
export const SECONDS_PER_SONG = 20; // las muestras duran 30 como máximo
export const SONGS_PER_GAME = 5;
// Grupos de tools/songs.txt que lleva cada partida, una canción por lugar. null = sorpresa, de cualquier grupo.
// El orden en que suenan se sortea.
export const MIX = ['clasicos', 'exitos', 'espanol', 'perreo', null];
export const SCORE = { base: 100, speed: 100, streakStep: 25, streakMax: 100 };
// Conteo de puntos: duración y cuántos números (y pops) muestra como máximo.
export const COUNT = { ms: 1500, maxSteps: 24 };
export const COUNTRY = 'MX';
export const PUBLIC_URL = 'https://emiliorivs.github.io/guesswave/'; // para las invitaciones

// ARTE. Con null se dibuja una figura provisional.
// Para usar arte real: { src:'assets/boat.png', width:110, frames:1, fps:12 }
//   width  = ancho en pantalla, en px (el alto sale de la proporción de la imagen)
//   frames = cuadros en una tira horizontal, todos del mismo ancho
//   loop   = false para que la animación se detenga en el último cuadro
export const ART = {
  boat: null,
  iceberg: { src: 'assets/iceberg.svg', width: 210 },
  shark: null,
};
// Fondos: se repiten en espejo hacia los lados mientras el barco avanza.
export const BACKDROP = { sky: 'assets/sky-suave.webp', water: 'assets/water-suave.webp' };
