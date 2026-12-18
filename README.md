# El Quinto Elemento · Party

Mini "Mario Party" web para el convivio. Cada quien juega desde su teléfono, la TV muestra el tablero y el ranking en tiempo real, y los minijuegos se juegan en la vida real.

## Cómo se juega
1. El admin abre la página → **Crear partida nueva** → elige su PIN de admin → recibe un código de 4 letras.
2. Los demás entran con el código (o escaneando el QR de la TV), escogen su personaje y crean un PIN de 4 números.
3. La TV entra con **Modo TV** y el mismo código.
4. Cada ronda: todos tiran dado → casillas (azul +3, roja −3, shot, verdad, reto) → el admin lanza el minijuego → cada quien reporta su resultado → el admin revisa, corrige y confirma → se reparten monedas.
5. Una estrella cuesta 20 monedas y se puede comprar en cualquier momento. Gana quien tenga más estrellas; si hay empate, gana quien tenga más monedas.
6. Hay tantas rondas como minijuegos registrados.

Si alguien cierra la página o cambia de teléfono, entra con el código, toca su personaje y pone su PIN. Quien llegue tarde se puede unir en cualquier momento y empieza con 10 monedas.

## Estructura
```
index.html, css/style.css
js/app.js               Interfaz: jugador, admin y TV
js/game/motor.js        Lógica del juego (dados, casillas, estrellas, minijuegos)
js/config.js            Reglas y números (monedas, costo de estrella, tablero)
js/contenido/cartas.js  Textos de shots, verdades y retos
js/backend/             Firebase (real) o local (pruebas con ?local)
js/firebase-config.js   Configuración de Firebase
personajes/             Un archivo por personaje + index.js (registro)
minijuegos/             Un archivo por minijuego + index.js (registro)
```

## Agregar un minijuego
1. Copia `minijuegos/_plantilla.js` → `minijuegos/mi-juego.js` y llénalo.
2. En `minijuegos/index.js`: `import miJuego from './mi-juego.js';` y agrégalo a `MINIJUEGOS`.

## Editar un personaje
Edita `personajes/jX.js`: nombre, lema, colores o un sprite 16×16 dibujado a mano, y su habilidad (las opciones están en `personajes/_base.js`).

## Probar sin Firebase
Abre la página con `?local`. Cada pestaña del mismo navegador cuenta como un jugador distinto.
