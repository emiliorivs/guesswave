# Guesswave

Adivina la canción antes de que el barco choque con el iceberg. La ola es el espectro en vivo de la canción: graves a la izquierda, agudos a la derecha.

- **Aciertas** canción y artista: sumas puntos.
- **Se acaba el tiempo:** chocas con el iceberg.
- **Te equivocas:** te come el tiburón.

**Jugar:** https://emiliorivs.github.io/guesswave/

## Cómo colaborar

No hay que instalar nada: todo se puede hacer desde esta página de GitHub, después de aceptar la invitación al proyecto.

**Subir arte**
1. Entra a la carpeta [`assets`](https://github.com/emiliorivs/guesswave/tree/main/assets).
2. Elige **Add file → Upload files** y arrastra las imágenes.
3. Escribe qué cambiaste y pulsa **Commit changes**.
4. Si la imagen es nueva, actívala en `js/config.js` (abajo dice cómo).

**Cambiar un archivo:** ábrelo, pulsa el lápiz, edita y pulsa **Commit changes**. Para editar varios a la vez, abre https://github.dev/emiliorivs/guesswave.

Cada cambio guardado en `main` se publica solo en el link del juego en uno o dos minutos. Si algo se rompe, el historial guarda todas las versiones anteriores.

**Con Git en tu computadora:** haz `git pull` antes de empezar, para no pisar el trabajo del otro. Para probar sin publicar, corre `python -m http.server 8123` y abre http://localhost:8123. Pruebas: `npm test`.

## Arte y animaciones

Pon las imágenes en `assets/` y actívalas en `ART`, dentro de `js/config.js`:

```js
boat: { src: 'assets/boat.png', width: 110, frames: 8, fps: 12 },
```

- PNG o WebP con fondo transparente. `width` es el ancho en pantalla, en px.
- Para animar, usa una tira horizontal con todos los cuadros del mismo ancho e indica cuántos son en `frames`.
- La imagen se centra en su posición. El barco y el tiburón miran a la derecha.
- El iceberg, el cielo y el agua ya son arte final. Faltan barco (120×125) y tiburón (210×125). Exporta al doble para que se vea nítido.
- El tiburón dura 1.5 s; usa `loop: false`.
- El agua tapa la parte de abajo de las tres figuras, así que dibújalas completas, con su parte sumergida.
- Colores, suaves y poco saturados: cielo `#a497be` a `#efc0ad`, agua `#3a8193`, fondo `#1d4656`, marfil `#faf8f5`, tinta `#2a2544` y un solo acento, barro `#bd6249`. `sky-suave.webp` y `water-suave.webp` son los dibujos originales con menos saturación.

Los movimientos (saltar, hundirse, morder) están en `js/scene.js`.

## Ajustes

- Tiempo por canción, canciones por partida y puntos: `js/config.js`.
- Conteo animado de puntos (duración y número de pops): `COUNT`, en `js/config.js`. El sonido es `pop`, en `js/audio.js`.
- La ola: alto y redondez en `js/scene.js` (`TALLEST`, `ROUND`); sensibilidad en `readSpectrum`, en `js/audio.js`.
- Canciones: edita `tools/songs.txt` y corre `npm run songs`. También rehace `catalog.json`, las opciones del buscador.
- Criterio de la lista: canciones que casi cualquiera reconoce. `clasicos`, `exitos` y `perreo` pasan de mil millones de reproducciones en Spotify (kworb.net); `espanol` y `regional` se eligen a mano. Máximo dos por artista.
- Partidas mezcladas: cada una lleva un clásico, un éxito, una en español, una de perreo y una sorpresa. Se cambia en `MIX`, en `js/config.js`; los grupos son las líneas con `#` de `tools/songs.txt`.
- «¿Who Knows More Ball?»: agrega artistas en `tools/ball.txt` y corre `npm run ball`. Los 5 niveles salen de las reproducciones totales en Spotify, según kworb.net. Las reglas del modo están en `js/ball.js`.

## Límites actuales

- El leaderboard general se guarda solo en cada navegador. Para compartirlo entre jugadores hace falta un servidor o base de datos; se conecta en `js/leaderboard.js`.
- En las partidas en línea, quien crea la partida hace de servidor: si cierra la página, se termina. Los mensajes pasan por tres servicios públicos y gratuitos de MQTT a la vez, shiftr.io, EMQX y HiveMQ (`js/relay.js`), que no garantizan estar siempre disponibles. Son públicos: solo viajan el nombre que escribe cada jugador y sus puntos. Las reglas están en `js/host.js` y la conexión en `js/room.js`. Caben hasta 5 jugadores.
- La respuesta se puede ver con las herramientas del navegador.
- El audio son las muestras de 30 s de la API de búsqueda de iTunes. Revisa sus condiciones de uso antes de lanzar el juego al público.
