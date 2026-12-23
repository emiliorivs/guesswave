# Guesswave

Adivina la canción antes de que el barco choque con el iceberg. La ola es el audio real de la canción.

- **Aciertas** canción y artista: sumas puntos.
- **Se acaba el tiempo:** chocas con el iceberg.
- **Te equivocas:** te come el tiburón.

## Correrlo

```
python -m http.server 8123
```

Abre http://localhost:8123. No hay nada que compilar. Pruebas: `npm test`.

## Arte y animaciones

Pon las imágenes en `assets/` y actívalas en `ART`, dentro de `js/config.js`:

```js
boat: { src: 'assets/boat.png', width: 110, frames: 8, fps: 12 },
```

- PNG o WebP con fondo transparente. `width` es el ancho en pantalla, en px.
- Para animar, usa una tira horizontal con todos los cuadros del mismo ancho e indica cuántos son en `frames`.
- La imagen se centra en su posición. El barco y el tiburón miran a la derecha.
- Tamaños de las figuras provisionales: barco 120×125, iceberg 150×215, tiburón 210×125. Exporta al doble para que se vea nítido.
- El tiburón dura 1.5 s; usa `loop: false`.
- La ola del frente tapa la parte de abajo de las tres figuras, así que dibújalas completas, con su parte sumergida.
- Colores de la escena: cielo `#ff9dbd`, mar `#5aa7f5` `#2f63dd` `#1b2f9e`, vinilo `#e5322d`, amarillo `#ffd400`.

Los movimientos (saltar, hundirse, morder) están en `js/scene.js`.

## Ajustes

- Tiempos, niveles, canciones por partida y puntos: `js/config.js`.
- Canciones: edita `tools/songs.txt` y corre `npm run songs`.

## Límites actuales

- El leaderboard se guarda solo en cada navegador. Para compartirlo entre jugadores hace falta un servidor o base de datos; se conecta en `js/leaderboard.js`.
- La respuesta se puede ver con las herramientas del navegador.
- El audio son las muestras de 30 s de la API de búsqueda de iTunes. Revisa sus condiciones de uso antes de lanzar el juego al público.
